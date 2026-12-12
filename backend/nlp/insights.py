"""Extractive analysis and transparent lexical classification."""

from collections import Counter
from math import ceil, log, sqrt

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

from .linguistics import is_word

TOPICS = {
    "Politics": "government parliament senator election vote ballot voter president congress legislation minister diplomacy",
    "Business and Economy": "market stock inflation economy business company shares revenue investor trade export profit bank",
    "Technology": "technology software computer chip semiconductor digital cybersecurity smartphone internet ai robotics",
    "Education": "school student teacher education classroom curriculum university scholarship literacy college",
    "Health": "health hospital vaccine doctor disease patient medical clinic treatment cancer medicine",
    "Environment": "climate emission carbon renewable forest conservation pollution wildlife solar wind biodiversity flood",
    "Sports": "match tournament championship coach team football basketball athlete win league score medal",
    "Entertainment": "film cinema actor music concert album festival theater movie television show award",
}
TOPICS = {topic: set(terms.split()) for topic, terms in TOPICS.items()}
MISSING = "Not identified in the article"
VADER = SentimentIntensityAnalyzer()


def keyword_terms(tokens):
    return [token.lemma_.casefold() or token.text.casefold() for token in tokens if token.is_alpha]


def keywords(tokens):
    frequency = Counter(keyword_terms(tokens))
    maximum = max(frequency.values(), default=1)
    ranked = sorted(frequency.items(), key=lambda pair: (-pair[1], pair[0]))
    return [
        {"text": word, "frequency": count, "score": round(count / maximum, 3)}
        for word, count in ranked[:30]
    ]


def summarize(doc, kept):
    kept_ids = {token.i for token in kept}
    sentences = [sentence for sentence in doc.sents if any(is_word(token) for token in sentence)]
    terms = [Counter(keyword_terms(token for token in sentence if token.i in kept_ids)) for sentence in sentences]
    document_frequency = Counter(word for sentence in terms for word in sentence)
    scores = []
    for index, frequency in enumerate(terms):
        score = sum(
            (1 + log(count)) * (1 + log((1 + len(sentences)) / (1 + document_frequency[word])))
            for word, count in frequency.items()
        ) / sqrt(max(1, sum(frequency.values())))
        scores.append(score)
    ranking = sorted(range(len(sentences)), key=lambda index: (-scores[index], index))
    return {
        size: [sentences[index].text.strip() for index in sorted(ranking[:max(1, ceil(len(sentences) * ratio))])]
        for size, ratio in (("short", .16), ("medium", .34), ("detailed", .60))
    }


def categorize(doc):
    vocabulary = {token.lemma_.casefold() for token in doc if token.is_alpha}
    scores = {topic: len(terms & vocabulary) for topic, terms in TOPICS.items()}
    high = max(scores.values())
    winners = [topic for topic, score in scores.items() if score == high]
    return winners[0] if high and len(winners) == 1 else "Uncategorized"


def sentiment(doc):
    scores = [(VADER.polarity_scores(sentence.text), len(sentence)) for sentence in doc.sents]
    weight = sum(length for _, length in scores) or 1
    average = {
        key: round(sum(result[key] * length for result, length in scores) / weight, 4)
        for key in ("pos", "neu", "neg", "compound")
    }
    compound = average["compound"]
    label = "Positive" if compound >= .05 else "Negative" if compound <= -.05 else "Neutral"
    return {"label": label, **average}


def information(doc):
    def mentions(entities, labels):
        return ", ".join(dict.fromkeys(entity.text for entity in entities if entity.label_ in labels)) or MISSING

    event, subject = None, None
    for sentence in doc.sents:
        if sentence.root.pos_ != "VERB":
            continue
        subject = next(
            (child for child in sentence.root.children if child.dep_ in {"nsubj", "nsubjpass", "csubj"}),
            None,
        )
        if subject is not None:
            event = sentence
            break
    context = event.ents if event is not None else ()
    who = mentions(context, {"PERSON", "NORP", "ORG"})
    if who == MISSING and subject is not None and subject.pos_ in {"NOUN", "PROPN"}:
        who = doc[subject.left_edge.i:subject.right_edge.i + 1].text
    location = [
        entity for entity in context
        if entity.root.dep_ == "pobj" and entity.root.head.lower_ in
        {"in", "at", "near", "across", "from", "throughout", "around", "within"}
    ]
    return {
        "who": who,
        "what": event.text.strip() if event is not None else MISSING,
        "when": mentions(context, {"DATE", "TIME"}),
        "where": mentions(location, {"GPE", "LOC", "FAC"}),
        "organizations": mentions(doc.ents, {"ORG"}),
    }
