import unittest

from backend.nlp.pipeline import AnalysisPipeline

ARTICLE = (
    "Apple announced new policies in New York on Monday. "
    "The companies developed products and did not change prices. "
    "Apple never closed its offices."
)


class LinguisticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pipeline = AnalysisPipeline()
        cls.result = cls.pipeline.analyze(ARTICLE, custom_stopwords=["apple", "never"])

    def test_morphology_distinguishes_base_stem_and_inflection(self):
        rows = {row["text"]: row for row in self.result["morphology"]}
        self.assertEqual(rows["policies"]["lemma"], "policy")
        self.assertEqual(rows["policies"]["stem"], "polici")
        self.assertEqual(rows["policies"]["features"]["Number"], "Plur")
        self.assertEqual(rows["announced"]["lemma"], "announce")
        self.assertEqual(rows["announced"]["features"]["Tense"], "Past")

    def test_tokenization_preserves_offsets_and_counts(self):
        tokens = self.result["tokenization"]
        self.assertEqual(tokens["counts"]["sentences"], 3)
        self.assertEqual(tokens["counts"]["tokens"], tokens["counts"]["words"] + 3)
        self.assertLess(tokens["counts"]["unique"], tokens["counts"]["words"])
        for item in tokens["tokens"] + tokens["sentences"]:
            self.assertEqual(ARTICLE[item["start"]:item["end"]], item["text"])

    def test_pos_tagging_has_universal_and_fine_tags(self):
        pos = self.result["pos"]
        self.assertEqual(pos["distribution"]["PUNCT"], 3)
        self.assertTrue(any(row["tag"] == "VBD" and row["pos"] == "VERB" for row in pos["rows"]))

    def test_stopwords_only_change_filtered_branch(self):
        stops = self.result["stopwords"]
        self.assertEqual(stops["removed"]["apple"], 2)
        self.assertIn("not", stops["remaining"])
        self.assertIn("never", stops["remaining"])
        self.assertNotIn("apple", {word["text"] for word in self.result["keywords"]})
        self.assertTrue(any(row["text"] == "Apple" for row in self.result["morphology"]))

    def test_chunking_includes_all_phrase_types(self):
        phrases = self.result["chunks"]
        self.assertTrue(any(row["text"] == "new policies" and row["type"] == "Noun phrase" for row in phrases))
        self.assertTrue(any(row["text"] == "announced new policies" and row["type"] == "Verb phrase" for row in phrases))
        self.assertTrue(any(row["text"] == "in New York" and row["type"] == "Prepositional phrase" for row in phrases))
        self.assertTrue(any("developed" in row["text"] for row in phrases if row["type"] == "Verb phrase"))
        for row in phrases:
            self.assertEqual(ARTICLE[row["start"]:row["end"]], row["text"])

    def test_ner_groups_mentions_and_preserves_source(self):
        entities = self.result["entities"]
        self.assertTrue(any(row["text"] == "New York" and row["type"] == "GPE" for row in entities["rows"]))
        self.assertTrue(any(row["text"] == "Apple" and row["type"] == "ORG" and row["count"] == 2 for row in entities["rows"]))
        self.assertEqual(entities["count"], sum(entities["distribution"].values()))
        for span in entities["spans"]:
            self.assertEqual(ARTICLE[span["start"]:span["end"]], span["text"])

    def test_insights_are_grounded_in_article(self):
        result = self.result
        self.assertLessEqual(len(result["summary"]["short"]), len(result["summary"]["detailed"]))
        self.assertTrue(all(sentence in ARTICLE for sentence in result["summary"]["detailed"]))
        self.assertEqual(result["information"]["where"], "New York")
        self.assertIn(result["information"]["what"], ARTICLE)
        self.assertGreaterEqual(result["sentiment"]["compound"], -1)
        self.assertLessEqual(result["sentiment"]["compound"], 1)
        health = self.pipeline.analyze("Doctors treated patients and provided vaccines at the hospital.")
        self.assertEqual(health["category"], "Health")
        self.assertEqual(health["information"]["where"], "Not identified in the article")
