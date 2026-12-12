"""Linguistic analysis over a single, unfiltered spaCy document."""

from collections import Counter

from nltk.stem import SnowballStemmer
from spacy.lang.en.stop_words import STOP_WORDS
from spacy.matcher import Matcher

STEMMER = SnowballStemmer("english")
NEGATIONS = {"no", "not", "never", "nor", "neither", "none", "nothing", "nobody", "n't", "n’t"}


def is_word(token):
    return not token.is_space and not token.is_punct and any(char.isalnum() for char in token.text)


def span_data(span):
    return {"text": span.text, "start": span.start_char, "end": span.end_char}


def tokenize(doc):
    tokens = [token for token in doc if not token.is_space]
    words = [token for token in tokens if is_word(token)]
    sentences = [span_data(sentence) for sentence in doc.sents if sentence.text.strip()]
    return {
        "sentences": sentences,
        "tokens": [
            {"text": token.text, "pos": token.pos_, "start": token.idx,
             "end": token.idx + len(token.text), "word": is_word(token)}
            for token in tokens
        ],
        "counts": {
            "tokens": len(tokens), "words": len(words), "sentences": len(sentences),
            "unique": len({token.text.casefold() for token in words}),
        },
    }


def morphology(doc):
    return [
        {"text": token.text, "lemma": token.lemma_, "stem": STEMMER.stem(token.text),
         "pos": token.pos_, "features": token.morph.to_dict()}
        for token in doc if is_word(token)
    ]


def pos_tags(doc):
    rows = [
        {"text": token.text, "pos": token.pos_, "tag": token.tag_}
        for token in doc if not token.is_space
    ]
    return {"rows": rows, "distribution": dict(Counter(row["pos"] for row in rows))}


def stopwords(doc, custom):
    stop = STOP_WORDS | {word.strip().casefold() for word in custom}
    kept, removed = [], []
    for token in doc:
        if not is_word(token) and token.text.casefold() not in NEGATIONS:
            continue
        word = token.text.casefold()
        destination = removed if word in stop and word not in NEGATIONS else kept
        destination.append(token)
    total = len(removed) + len(kept)
    return {
        "filtered": " ".join(token.text for token in kept),
        "removed": dict(Counter(token.text.casefold() for token in removed)),
        "remaining": dict(Counter(token.text.casefold() for token in kept)),
        "count": len(removed), "percentage": round(100 * len(removed) / max(total, 1), 1),
    }, kept


def phrase_matcher(vocab):
    matcher = Matcher(vocab)
    noun_end = [
        {"POS": {"IN": ["DET", "PRON", "NUM"]}, "OP": "?"},
        {"POS": {"IN": ["ADJ", "NUM", "NOUN", "PROPN"]}, "OP": "{0,6}"},
        {"POS": {"IN": ["NOUN", "PROPN"]}},
    ]
    matcher.add("Verb phrase", [[
        {"POS": "AUX", "OP": "{0,3}"},
        {"POS": "ADV", "OP": "{0,3}"},
        {"POS": "VERB"},
        {"POS": {"IN": ["PART", "ADV"]}, "OP": "{0,3}"},
        *noun_end,
    ], [
        {"POS": "AUX", "OP": "{0,3}"},
        {"POS": "ADV", "OP": "{0,3}"},
        {"POS": "VERB"},
        {"POS": {"IN": ["PART", "ADV"]}, "OP": "{0,3}"},
    ]], greedy="LONGEST")
    matcher.add("Prepositional phrase", [[{"POS": "ADP"}, *noun_end]], greedy="LONGEST")
    return matcher


def chunks(doc, matcher):
    phrases = [{**span_data(span), "type": "Noun phrase"} for span in doc.noun_chunks]
    for sentence in doc.sents:
        for match, start, end in matcher(sentence):
            phrase = sentence[start:end]
            phrases.append({**span_data(phrase), "type": doc.vocab.strings[match]})
    return sorted(phrases, key=lambda item: (item["start"], item["end"], item["type"]))


def named_entities(doc):
    spans = [{**span_data(entity), "type": entity.label_} for entity in doc.ents]
    groups = {}
    for entity in spans:
        key = (entity["text"].casefold(), entity["type"])
        row = groups.setdefault(key, {"text": entity["text"], "type": entity["type"], "count": 0})
        row["count"] += 1
    return {
        "spans": spans,
        "rows": sorted(groups.values(), key=lambda row: -row["count"]),
        "distribution": dict(Counter(entity["type"] for entity in spans)),
        "count": len(spans),
    }
