# NewsLens · Intelligent News Analysis System

NewsLens analyzes English-language news from pasted text, a public article URL, or a UTF-8 TXT file. It uses a trained spaCy pipeline and deterministic NLP algorithms to generate a dashboard, six detailed analysis views, and downloadable reports.

## Installation

Use Python 3.11–3.13 and Node.js 22 or newer. On Windows, run these commands from the repository root.

```powershell
python -m venv .venv
& .venv/Scripts/python.exe -m pip install -r requirements.txt
& .venv/Scripts/python.exe -m spacy download en_core_web_sm
npm.cmd --prefix frontend ci
```

On macOS or Linux, use the following commands.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m spacy download en_core_web_sm
npm --prefix frontend ci
```

The English model is a one-time download. Models and sentiment lexicons run locally. URL extraction requires an outbound internet connection.

## Run locally

Build the frontend, then start Flask from the repository root.

```powershell
npm.cmd --prefix frontend run build
& .venv/Scripts/python.exe -m flask --app backend.app:create_app run
```

Open http://127.0.0.1:5000. Paste an article, enter a public article URL, or upload a TXT file, then choose **Analyze Article**. You can change summary length, inspect six linguistic tabs, filter entity highlights, and download PDF, CSV, or JSON. History saves automatically in SQLite and is associated with a cookie in the current browser.

For live frontend development, run the Flask command above with `--debug`. In a second terminal, use `npm.cmd --prefix frontend run dev` and open the Vite URL. Vite proxies `/api` to Flask on port 5000. On macOS and Linux, substitute `npm` for `npm.cmd` and `.venv/bin/python` for `.venv/Scripts/python.exe`.

## Project structure

```text
backend/
  app.py              Flask API and same-origin frontend serving
  articles.py         Public URL fetching and main-body extraction
  nlp/
    pipeline.py       Shared spaCy document and result orchestration
    linguistics.py    Six core NLP modules
    insights.py       Summary, keywords, category, sentiment, article facts
  reports.py          CSV and PDF export
  samples.json        Three fictional news articles
  schema.sql          SQLite tables and history index
frontend/
  src/                React views, chart components, and styles
tests/                NLP module and REST API tests
requirements.txt      Python dependencies
```

## Processing and interpretation

| Feature | Method |
| --- | --- |
| Tokenization | spaCy sentence segmentation and tokenization. Tokens include punctuation and exclude whitespace. The word count includes lexical and numeric tokens. Unique words are case-insensitive. |
| Morphological analysis | spaCy gives the lemma, used as the base-form estimate, plus contextual features such as number and tense. Snowball stemming produces a separate suffix-based stem. A stem can be a nonword. |
| POS tagging | spaCy supplies universal POS categories and fine-grained English tags. |
| Stopwords | spaCy’s English stop list plus custom terms. Negation terms are preserved. The filter feeds keyword and summary ranking. |
| Chunking | spaCy dependency noun chunks and bounded POS patterns for verb and prepositional phrases. Phrase spans may overlap. |
| NER | The English model identifies people, organizations, locations, dates, times, money, percentages, events, products, NORP, and other OntoNotes categories. Entity mentions are grouped case-insensitively by text and type. |
| Keywords | Top 10 filtered, alphabetic lemmas by term frequency. Importance is frequency divided by the largest candidate count. The cloud includes up to 30 terms. |
| Summary | Sentence-level TF-IDF with length normalization. Selected sentences appear in original order. Short, medium, and detailed select about 16%, 34%, and 60% of sentences, rounded up. |
| Topic | Rule-based count of distinct category vocabulary in the article. A tie or zero matches yields Uncategorized. |
| Sentiment | Sentence-level VADER averages weighted by sentence length. Compound thresholds of +0.05 and −0.05 mark positive and negative tone. |
| Information extraction | Uses the first verbal sentence with a grammatical subject as the event candidate. It looks for participants, dates, and explicitly situated places in that sentence. Organizations are collected from the whole article. |

Only the filtered branch removes stopwords. Original text feeds sentence segmentation, syntax, morphology, NER, and sentiment. Character offsets are zero-based Unicode code-point offsets with an exclusive end. The analysis accepts up to 50,000 characters.

## REST API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/samples` | Return the fictional sample dataset. |
| POST | `/api/analyses` | Analyze and save an article. Send JSON with either `text` or `url`, an optional `title`, and an optional `stopwords` array. TXT uploads are decoded in the browser and submitted as text. |
| GET | `/api/analyses` | List the current browser’s analyses. |
| GET | `/api/analyses/{id}` | Fetch the full saved result. |
| DELETE | `/api/analyses/{id}` | Delete a saved result. |
| GET | `/api/analyses/{id}/export/{format}` | Download `csv`, `json`, or `pdf`. PDF accepts `?summary=short`, `medium`, or `detailed`. |

Reuse the history cookie returned by POST for later requests. The SQLite database is initialized from `backend/schema.sql`. It stores article text and analysis results until the record is deleted or the database is removed.

## Testing

```powershell
& .venv/Scripts/python.exe -m unittest discover -s tests -v
npm.cmd --prefix frontend run build
```

Tests cover every core NLP module, extraction from representative HTML, input validation, article storage, cookie isolation, and exports. For a UI smoke test, submit an article, select a summary length, open the Detailed NLP tabs, select an entity category, download each export, and reopen and delete the record from History. To verify TXT input, save a sample article as UTF-8 text and upload it. For live URL input, use a publicly accessible English article served as HTML.

## Deployment

Install dependencies and the spaCy model on the deployment host, then run `npm --prefix frontend ci` and `npm --prefix frontend run build`. Flask serves the compiled frontend and REST API from the same origin.

Set `NEWSLENS_DATABASE` to an absolute database path on a writable, persistent local volume. Set `NEWSLENS_SECURE_COOKIE=1` when serving behind HTTPS. Run Waitress from the repository root.

```shell
waitress-serve --host=127.0.0.1 --port=8080 --call backend.app:create_app
```

Use the virtual environment’s Waitress executable. Terminate TLS at a reverse proxy and forward requests to port 8080. Keep the SQLite database on the same host as the application and use SQLite-aware backups. A multi-instance deployment requires migrating the storage layer to a shared database such as PostgreSQL. Apply request-rate limits at the reverse proxy for public deployments.

See the [spaCy English model documentation](https://spacy.io/models/en) and [Flask Waitress deployment guide](https://flask.palletsprojects.com/en/stable/deploying/waitress/).

## Limitations

- English is the supported analysis language. The model can misclassify novel names, rare events, or unusual writing. Entity and category counts describe detected mentions and may miss implied references.
- The analysis relies on signals in the submitted article. Extractive summaries and event details can omit context. Vocabulary rules can struggle with mixed topics and produce no calibrated confidence score.
- VADER can miss sarcasm, quotations, and mixed sentiment. Its scores describe linguistic tone. Factual accuracy and political bias require separate evaluation.
- Paywalls, bot protection, JavaScript-only pages, nonstandard ports, and oversized pages can prevent URL extraction. Paste or upload the article as a fallback.
- History is scoped to the browser cookie for up to a year after the most recent analysis. Export important results before clearing browser data. CSV and JSON preserve the full Unicode text. PDF uses a standard Latin-oriented font.
