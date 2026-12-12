"""Fetch a public article over HTTP and extract its main content."""

import ipaddress
import socket
from time import monotonic
from urllib.parse import urljoin, urlsplit, urlunsplit

import certifi
import trafilatura
import urllib3
from bs4 import BeautifulSoup

LIMIT = 2_000_000


def public_target(url):
    parts = urlsplit(url)
    port = 443 if parts.scheme == "https" else 80
    if (parts.scheme not in {"http", "https"} or not parts.hostname or
            parts.username is not None or parts.password is not None or
            parts.port not in {None, port}):
        raise ValueError("Enter a public HTTP or HTTPS article URL with a standard port.")
    host = parts.hostname.encode("idna").decode("ascii")
    addresses = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    for address in addresses:
        ip = ipaddress.ip_address(address[4][0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved:
            raise ValueError("Only publicly accessible article URLs are supported.")
    host_header = f"[{host}]" if ":" in host else host
    path = urlunsplit(("", "", parts.path or "/", parts.query, ""))
    return parts.scheme, host, host_header, addresses[0][4][0], port, path


def fetch_html(url):
    deadline = monotonic() + 18
    for _ in range(5):
        scheme, host, host_header, ip, port, path = public_target(url)
        remaining = deadline - monotonic()
        if remaining <= 0:
            break
        # Connect to the resolved public IP. TLS still verifies the article hostname.
        if scheme == "https":
            pool = urllib3.HTTPSConnectionPool(
                ip, port, server_hostname=host, assert_hostname=host,
                cert_reqs="CERT_REQUIRED", ca_certs=certifi.where(),
            )
        else:
            pool = urllib3.HTTPConnectionPool(ip, port)
        response = None
        try:
            response = pool.urlopen(
                "GET", path, redirect=False, retries=False, preload_content=False,
                timeout=urllib3.Timeout(total=min(6, remaining)),
                headers={"Host": host_header, "User-Agent": "NewsLens/1.0",
                         "Accept": "text/html, application/xhtml+xml", "Accept-Encoding": "identity"},
            )
            if response.status in {301, 302, 303, 307, 308} and response.headers.get("Location"):
                url = urljoin(url, response.headers["Location"])
                continue
            if response.status != 200:
                raise ValueError(f"The publisher returned HTTP {response.status}. Try pasting the article text.")
            content_type = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
            if content_type not in {"text/html", "application/xhtml+xml"}:
                raise ValueError("The URL did not return an HTML news article.")
            if response.headers.get("Content-Encoding", "identity").lower() != "identity":
                raise ValueError("The publisher returned an unsupported response. Try pasting the article text.")
            data = bytearray()
            for chunk in response.stream(16_384, decode_content=False):
                data.extend(chunk)
                if len(data) > LIMIT or monotonic() > deadline:
                    raise ValueError("The publisher response took too long or exceeded the download limit.")
            return bytes(data)
        finally:
            if response is not None:
                response.close()
            pool.close()
    raise ValueError("The article could not be reached within the redirect and time limits.")


def extract_html(html):
    result = trafilatura.bare_extraction(
        html, favor_precision=True, include_comments=False, include_tables=False, with_metadata=True,
    )
    readable = result and result.text and len(result.text.split()) >= 10
    if readable and result.title:
        return result.title.strip(), result.text.strip()

    soup = BeautifulSoup(html, "html.parser")
    if readable:
        title = soup.select_one("article h1, main h1") or soup.find("h1") or soup.title
        return title.get_text(" ", strip=True) if title else "", result.text.strip()

    for unwanted in soup.select("nav, aside, footer, header, script, style, [role='navigation']"):
        unwanted.decompose()
    article = soup.select_one("article")
    if article:
        title = article.find("h1") or soup.title
        text = "\n\n".join(paragraph.get_text(" ", strip=True) for paragraph in article.find_all("p"))
        if len(text.split()) >= 10:
            return title.get_text(" ", strip=True) if title else "", text.strip()
    raise ValueError("No readable article body was found. Paste the article text or upload a TXT file.")


def extract_url(url):
    try:
        return extract_html(fetch_html(url))
    except (OSError, urllib3.exceptions.HTTPError, UnicodeError) as error:
        raise ValueError("The article could not be accessed. Check the URL or paste the article text.") from error
