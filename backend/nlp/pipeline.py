import spacy

from . import insights, linguistics


class AnalysisPipeline:
    def __init__(self):
        self.model = spacy.load("en_core_web_sm")
        self.matcher = linguistics.phrase_matcher(self.model.vocab)

    def analyze(self, text, custom_stopwords=()):
        doc = self.model(text)
        tokenization = linguistics.tokenize(doc)
        stops, kept = linguistics.stopwords(doc, custom_stopwords)
        entities = linguistics.named_entities(doc)
        ranked = insights.keywords(kept)
        return {
            "tokenization": tokenization,
            "morphology": linguistics.morphology(doc),
            "pos": linguistics.pos_tags(doc),
            "stopwords": stops,
            "chunks": linguistics.chunks(doc, self.matcher),
            "entities": entities,
            "summary": insights.summarize(doc, kept),
            "keywords": ranked[:10],
            "cloud": ranked,
            "category": insights.categorize(doc),
            "sentiment": insights.sentiment(doc),
            "information": insights.information(doc),
        }
