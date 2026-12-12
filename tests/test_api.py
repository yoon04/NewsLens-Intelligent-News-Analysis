import csv
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.app import create_app
from backend.articles import extract_html, public_target

HTML = b"""
<html><head><title>River restoration update</title></head><body>
<nav>Navigation link</nav><article><h1>River restoration update</h1>
<p>The city of Seaford restored three kilometers of river habitat on Friday. Local volunteers
planted native trees to reduce erosion and create nesting areas for migratory birds.</p>
<p>City officials said engineers would monitor the river throughout the winter. The council
expects to publish the first measurements in the spring, after the rainy season ends.</p>
</article><footer>Subscribe for unrelated offers</footer></body></html>
"""


class ArticleTests(unittest.TestCase):
    def test_extracts_article_and_removes_boilerplate(self):
        title, article = extract_html(HTML)
        self.assertIn("River restoration", title)
        self.assertIn("native trees", article)
        self.assertNotIn("Navigation link", article)
        self.assertNotIn("unrelated offers", article)

    def test_unsupported_private_target_is_rejected(self):
        with self.assertRaises(ValueError):
            public_target("http://127.0.0.1")


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.app = create_app({"TESTING": True, "DATABASE": str(Path(cls.temp.name) / "test.sqlite3")})

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_analysis_history_isolation_and_downloads(self):
        browser = self.app.test_client()
        sample = browser.get("/api/samples").get_json()[0]
        response = browser.post("/api/analyses", json={"title": sample["title"], "text": sample["text"]})
        self.assertEqual(response.status_code, 201)
        result = response.get_json()
        self.assertEqual(result["text"], sample["text"])
        self.assertEqual(result["category"], "Environment")
        path = "/api/analyses/" + result["id"]
        self.assertEqual(browser.get(path).get_json(), result)
        self.assertEqual(browser.get("/api/analyses").get_json()[0]["id"], result["id"])
        outsider = self.app.test_client()
        self.assertEqual(outsider.get(path).status_code, 404)
        self.assertEqual(outsider.delete(path).status_code, 404)

        exported = browser.get(path + "/export/json")
        self.assertEqual(exported.get_json(), result)
        data = browser.get(path + "/export/csv").data.decode("utf-8-sig")
        modules = {row["module"] for row in csv.DictReader(io.StringIO(data))}
        self.assertTrue({"morphology", "token", "pos", "stopwords", "chunk", "entity"} <= modules)
        pdf = browser.get(path + "/export/pdf?summary=short")
        self.assertEqual(pdf.mimetype, "application/pdf")
        self.assertTrue(pdf.data.startswith(b"%PDF"))
        self.assertEqual(browser.get(path + "/export/pdf?summary=invalid").status_code, 400)
        self.assertEqual(browser.delete(path).status_code, 204)
        self.assertEqual(browser.get(path).status_code, 404)
        self.assertEqual(browser.get("/api/analyses").get_json(), [])

    def test_url_analysis_uses_extracted_body_and_title(self):
        browser = self.app.test_client()
        with patch("backend.articles.fetch_html", return_value=HTML):
            response = browser.post("/api/analyses", json={"url": "https://example.org/story"})
        self.assertEqual(response.status_code, 201)
        result = response.get_json()
        self.assertIn("River restoration", result["title"])
        self.assertIn("native trees", result["text"])
        self.assertNotIn("Navigation link", result["text"])
        self.assertEqual(result["source"], "https://example.org/story")

    def test_invalid_requests_return_actionable_errors(self):
        browser = self.app.test_client()
        self.assertEqual(browser.post("/api/analyses", json=[]).status_code, 400)
        self.assertEqual(browser.post("/api/analyses", json={"text": "Too short"}).status_code, 422)
        self.assertEqual(browser.post("/api/analyses", json={"url": "ftp://example.com"}).status_code, 422)
        response = browser.post("/api/analyses", json={"text": "News", "stopwords": ["two words"]})
        self.assertEqual(response.status_code, 400)
        self.assertIn("single-word", response.get_json()["error"])
