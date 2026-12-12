import csv
from io import BytesIO, StringIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import CondPageBreak, Paragraph, SimpleDocTemplate, Table, TableStyle

COCOA = colors.HexColor("#613627")
INK = colors.HexColor("#302119")
CREAM = colors.HexColor("#f5eadd")


def csv_report(result):
    output = StringIO(newline="")
    writer = csv.writer(output)

    def row(*values):
        writer.writerow([
            "'" + value if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")) else value
            for value in values
        ])

    row("module", "text", "category", "lemma", "stem", "features", "start", "end", "count")
    for sentence in result["tokenization"]["sentences"]:
        row("sentence", sentence["text"], "", "", "", "", sentence["start"], sentence["end"], "")
    for token in result["tokenization"]["tokens"]:
        row("token", token["text"], token["pos"], "", "", "", token["start"], token["end"], "")
    for token in result["morphology"]:
        features = " | ".join(f"{key}={value}" for key, value in token["features"].items())
        row("morphology", token["text"], token["pos"], token["lemma"], token["stem"], features, "", "", "")
    for token in result["pos"]["rows"]:
        row("pos", token["text"], token["pos"], "", "", token["tag"], "", "", "")
    for category in ("removed", "remaining"):
        for word, count in result["stopwords"][category].items():
            row("stopwords", word, category, "", "", "", "", "", count)
    for phrase in result["chunks"]:
        row("chunk", phrase["text"], phrase["type"], "", "", "", phrase["start"], phrase["end"], "")
    for entity in result["entities"]["spans"]:
        row("entity", entity["text"], entity["type"], "", "", "", entity["start"], entity["end"], 1)
    for entity in result["entities"]["rows"]:
        row("entity totals", entity["text"], entity["type"], "", "", "", "", "", entity["count"])
    return output.getvalue().encode("utf-8-sig")


def pdf_report(result, size):
    output = BytesIO()
    styles = getSampleStyleSheet()
    for name in ("Title", "Heading2", "BodyText"):
        styles[name].textColor = INK
        styles[name].splitLongWords = True
    styles["Title"].alignment = TA_CENTER
    styles["Title"].spaceAfter = 16
    styles["Heading2"].textColor = COCOA
    document = SimpleDocTemplate(
        output, title=result["title"], author="NewsLens", leftMargin=48, rightMargin=48,
        topMargin=48, bottomMargin=53,
    )

    def paragraph(value, style="BodyText"):
        return Paragraph(escape(str(value)), styles[style])

    story = [paragraph("NewsLens  /  Article analysis", "Heading2"), paragraph(result["title"], "Title")]

    def section(name, lines):
        story.append(CondPageBreak(46))
        story.append(paragraph(name, "Heading2"))
        story.extend(paragraph(line) for line in lines)

    def table(name, headings, rows, widths):
        story.append(CondPageBreak(76))
        story.append(paragraph(name, "Heading2"))
        if not rows:
            story.append(paragraph("No results."))
            return
        cells = [[paragraph(cell) for cell in record] for record in [headings, *rows]]
        grid = Table(cells, colWidths=widths, repeatRows=1, splitInRow=1, hAlign="LEFT")
        grid.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), CREAM),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LINEBELOW", (0, 0), (-1, 0), .65, COCOA),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(grid)

    counts = result["tokenization"]["counts"]
    sentiment = result["sentiment"]
    section("Overview", [
        f"{result['category']}  |  Analyzed {result['created_at'][:10]} (UTC)",
        f"{counts['words']} words / {counts['sentences']} sentences / {counts['tokens']} tokens / "
        f"{counts['unique']} unique words / {result['entities']['count']} entity mentions",
        f"Sentiment: {sentiment['label']} (compound {sentiment['compound']:+.3f}). "
        f"Positive {sentiment['pos']:.1%}, neutral {sentiment['neu']:.1%}, negative {sentiment['neg']:.1%}.",
    ])
    section(f"{size.title()} extractive summary", result["summary"][size])
    section("Article information", [
        f"{name}: {result['information'][key]}" for key, name in [
            ("who", "Who"), ("what", "What"), ("when", "When"), ("where", "Where"),
            ("organizations", "Organizations"),
        ]
    ])
    table("Keywords", ["Keyword", "Frequency", "Importance"], [
        [word["text"], word["frequency"], word["score"]] for word in result["keywords"]
    ], [260, 110, 110])
    table("Named entities", ["Entity", "Category", "Mentions"], [
        [entity["text"], entity["type"], entity["count"]] for entity in result["entities"]["rows"]
    ], [260, 110, 110])
    table("Part-of-speech distribution", ["Tag", "Tokens"], list(result["pos"]["distribution"].items()), [260, 110])
    stops = result["stopwords"]
    section("Stopwords", [f"{stops['count']} terms removed ({stops['percentage']}%)."])
    section("Methodology", [
        "English linguistic analysis uses spaCy, Snowball stemming and grammatical phrase rules. "
        "Sentence ranking uses article-level TF-IDF. Categorization uses topic vocabulary rules. "
        "Sentiment uses VADER and measures tone.",
    ])

    def footer(canvas, doc):
        canvas.setFillColor(INK)
        canvas.setFont("Helvetica", 9)
        canvas.drawString(48, 31, "NewsLens  /  Analysis report")
        canvas.drawRightString(doc.pagesize[0] - 48, 31, str(doc.page))

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()
