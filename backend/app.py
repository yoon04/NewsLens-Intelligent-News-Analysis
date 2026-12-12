import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from threading import Lock
from uuid import uuid4

from flask import Flask, abort, jsonify, request, send_file
from werkzeug.exceptions import HTTPException

from .articles import extract_url
from .nlp.pipeline import AnalysisPipeline
from .reports import csv_report, pdf_report

HERE = Path(__file__).resolve().parent
DIST = HERE.parent / "frontend" / "dist"
MAX_TEXT = 50_000
COOKIE = "newslens_history"


def create_app(config=None):
    app = Flask(__name__, static_folder=str(DIST / "assets"), static_url_path="/assets")
    app.config.from_mapping(
        DATABASE=os.environ.get("NEWSLENS_DATABASE", str(Path(app.instance_path) / "analyses.sqlite3")),
        MAX_CONTENT_LENGTH=650_000,
        SESSION_COOKIE_SECURE=os.environ.get("NEWSLENS_SECURE_COOKIE") == "1",
    )
    if config:
        app.config.update(config)
    Path(app.config["DATABASE"]).resolve().parent.mkdir(parents=True, exist_ok=True)

    def database():
        connection = sqlite3.connect(app.config["DATABASE"])
        connection.row_factory = sqlite3.Row
        return connection

    connection = database()
    try:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.executescript((HERE / "schema.sql").read_text(encoding="utf-8"))
    finally:
        connection.close()

    pipeline = None
    lock = Lock()

    def owner():
        return request.cookies.get(COOKIE, "")

    def record(identifier):
        connection = database()
        try:
            row = connection.execute(
                "SELECT result FROM analyses WHERE id = ? AND owner = ?", (identifier, owner()),
            ).fetchone()
        finally:
            connection.close()
        if row is None:
            abort(404, "This analysis could not be found.")
        return json.loads(row["result"])

    @app.errorhandler(HTTPException)
    def http_error(error):
        if request.path.startswith("/api/"):
            return jsonify(error=error.description), error.code
        return error

    @app.after_request
    def cache_policy(response):
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/samples")
    def samples():
        return jsonify(json.loads((HERE / "samples.json").read_text(encoding="utf-8")))

    @app.post("/api/analyses")
    def analyze():
        nonlocal pipeline
        payload = request.get_json()
        if not isinstance(payload, dict):
            abort(400, "Send an article object.")
        title, text, url = (payload.get(key, "") for key in ("title", "text", "url"))
        custom = payload.get("stopwords", [])
        if not all(isinstance(value, str) for value in (title, text, url)):
            abort(400, "Title, text and URL must be strings.")
        if not isinstance(custom, list) or len(custom) > 100 or any(
            not isinstance(word, str) or len(word) > 50 or not word.strip() or len(word.split()) != 1
            for word in custom
        ):
            abort(400, "Provide up to 100 single-word stopwords, at most 50 characters each.")
        title, text, url = title.strip(), text.strip(), url.strip()
        if len(title) > 180:
            abort(400, "Use an article title of at most 180 characters.")
        if bool(url) == bool(text):
            abort(400, "Provide either article text or an article URL.")
        if len(url) > 2048:
            abort(400, "Use an article URL of at most 2,048 characters.")
        if url:
            try:
                extracted_title, text = extract_url(url)
            except ValueError as error:
                abort(422, str(error))
            title = title or extracted_title[:180]
        if len(text) > MAX_TEXT or sum(any(char.isalpha() for char in word) for word in text.split()) < 5:
            abort(422, "Use article text with at least 5 words and at most 50,000 characters.")
        try:
            with lock:
                if pipeline is None:
                    pipeline = AnalysisPipeline()
                result = pipeline.analyze(text, custom)
        except OSError:
            app.logger.exception("English NLP pipeline could not load")
            abort(503, "The English NLP model is unavailable. See the installation instructions.")
        identifier = uuid4().hex
        created_at = datetime.now(timezone.utc).isoformat(timespec="microseconds")
        browser = owner() or secrets.token_urlsafe(32)
        title = title or "Untitled article"
        result.update(id=identifier, title=title, text=text, source=url, created_at=created_at,
                      custom_stopwords=custom)
        connection = database()
        try:
            with connection:
                connection.execute(
                    "INSERT INTO analyses VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (identifier, browser, title, result["category"], created_at, url,
                     result["tokenization"]["counts"]["words"], json.dumps(result, ensure_ascii=False)),
                )
        finally:
            connection.close()
        response = jsonify(result)
        response.set_cookie(COOKIE, browser, max_age=60 * 60 * 24 * 365, httponly=True,
                            samesite="Strict", secure=app.config["SESSION_COOKIE_SECURE"])
        return response, 201

    @app.get("/api/analyses")
    def history():
        connection = database()
        try:
            rows = connection.execute(
                "SELECT id, title, category, created_at, source, words FROM analyses "
                "WHERE owner = ? ORDER BY created_at DESC, id DESC", (owner(),),
            ).fetchall()
        finally:
            connection.close()
        return jsonify([dict(row) for row in rows])

    @app.get("/api/analyses/<identifier>")
    def detail(identifier):
        return jsonify(record(identifier))

    @app.delete("/api/analyses/<identifier>")
    def delete(identifier):
        connection = database()
        try:
            with connection:
                deleted = connection.execute(
                    "DELETE FROM analyses WHERE id = ? AND owner = ?", (identifier, owner()),
                ).rowcount
        finally:
            connection.close()
        if not deleted:
            abort(404, "This analysis could not be found.")
        return "", 204

    @app.get("/api/analyses/<identifier>/export/<kind>")
    def export(identifier, kind):
        result = record(identifier)
        if kind == "json":
            content, mime = json.dumps(result, ensure_ascii=False, indent=2).encode(), "application/json"
        elif kind == "csv":
            content, mime = csv_report(result), "text/csv"
        elif kind == "pdf":
            size = request.args.get("summary", "medium")
            if size not in result["summary"]:
                abort(400, "Choose a short, medium or detailed summary.")
            content, mime = pdf_report(result, size), "application/pdf"
        else:
            abort(404, "Unknown report format.")
        return send_file(BytesIO(content), mimetype=mime, as_attachment=True,
                         download_name=f"newslens-{identifier[:8]}.{kind}")

    @app.get("/")
    @app.get("/about")
    @app.get("/history")
    @app.get("/analysis/<identifier>")
    @app.get("/analysis/<identifier>/linguistics")
    def frontend(identifier=None):
        index = DIST / "index.html"
        if not index.exists():
            return "Build the frontend with npm run build, or use the Vite development server.", 503
        return send_file(index)

    return app
