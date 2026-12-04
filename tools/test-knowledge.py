"""Public registry contract tests. No network, Git baseline or writes required."""
import copy
import importlib.util
from pathlib import Path
import unittest
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_knowledge", ROOT / "tools/build-knowledge.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class KnowledgeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = builder.load_json(builder.OUTPUT)
        cls.records = cls.data["records"]
        cls.by_id = {r["id"]: r for r in cls.records}
        cls.mapping = builder.load_json(builder.PAGE_IDS)
        cls.graph = builder.load_json(builder.GRAPH)
        cls.anatomy = builder.load_json(builder.BODY)

    def test_schema_revision_and_unique_ids(self):
        self.assertEqual(self.data["schema"], "poly.knowledge.v1")
        self.assertEqual(self.data["version"], builder.load_json("VERSION.json")["version"])
        self.assertEqual(len(self.records), len(self.by_id))
        self.assertEqual(self.data["revision"], builder.revision(self.records))
        self.assertEqual([r["id"] for r in self.records], sorted(self.by_id))
        fields = {"id", "kind", "title", "summary", "context", "limits", "sources", "path", "sourcePath", "related", "keywords"}
        for r in self.records:
            with self.subTest(id=r["id"]):
                self.assertEqual(set(r), fields)
                self.assertIn(r["kind"], {"page", "structure", "relation", "model", "observation", "route"})
                for field in ("id", "title", "summary", "context", "limits", "path", "sourcePath"):
                    self.assertIsInstance(r[field], str)
                    self.assertTrue(r[field].strip(), field)
                self.assertTrue(r["sources"])
                self.assertEqual(len(r["related"]), len(set(r["related"])))
                self.assertTrue(all(id in self.by_id for id in r["related"]))

    def test_active_pages_have_persisted_id_assignments(self):
        active = set(builder.active_pages())
        page_records = [r for r in self.records if r["kind"] == "page"]
        self.assertEqual({r["path"] for r in page_records}, active)
        self.assertEqual(len(set(self.mapping.values())), len(self.mapping))
        for r in page_records:
            self.assertEqual(r["id"], self.mapping[r["path"]])
            self.assertRegex(r["id"], r"^page:[a-z0-9][a-z0-9-]*$")
            self.assertEqual(r["sourcePath"], r["path"])

    def test_paths_and_provenance_exist_with_safe_sources(self):
        for r in self.records:
            with self.subTest(id=r["id"]):
                target = urlsplit(r["path"])
                self.assertFalse(target.scheme or target.netloc)
                self.assertFalse(target.path.startswith("/"))
                path = (ROOT / unquote(target.path)).resolve()
                self.assertTrue(path.is_relative_to(ROOT.resolve()))
                self.assertTrue(path.is_file())
                self.assertTrue((ROOT / r["sourcePath"]).is_file())
                for source in r["sources"]:
                    self.assertEqual(set(source), {"title", "url"})
                    self.assertTrue(source["title"].strip())
                    url = urlsplit(source["url"])
                    self.assertEqual(url.scheme, "https")
                    self.assertTrue(url.netloc)
                    self.assertFalse(url.username or url.password)
                    if source["url"].startswith(builder.ORIGIN):
                        local = unquote(url.path[len(urlsplit(builder.ORIGIN).path):])
                        self.assertTrue((ROOT / local).is_file(), local)

    def test_graph_coverage_source_identity_and_deep_links(self):
        for key, prefix, query in (("nodes", "node", "node"), ("edges", "edge", "edge"), ("routes", "route", "route")):
            source_ids = {item["id"] for item in self.graph[key]}
            records = [r for r in self.records if r["id"].startswith("metabolic:" + prefix + ":")]
            self.assertEqual({r["id"].split(":", 2)[2] for r in records}, source_ids)
            for r in records:
                self.assertEqual(r["sourcePath"], builder.GRAPH)
                params = parse_qs(urlsplit(r["path"]).query)
                self.assertEqual(params, {query: [r["id"].split(":", 2)[2]]})
                self.assertIn("sans recalage anatomique", r["limits"])
        sources = {s.get("url") or "https://doi.org/" + s["doi"] for s in self.graph["sources"].values()}
        for r in self.records:
            if r["id"].startswith("metabolic:"):
                self.assertTrue(all(s["url"] in sources or s["url"] == builder.ORIGIN + builder.GRAPH for s in r["sources"]))
        for edge in self.graph["edges"]:
            r = self.by_id["metabolic:edge:" + edge["id"]]
            self.assertTrue(r["limits"].startswith(builder.STATUS[edge["status"]]))
            self.assertIn("metabolic:node:" + edge["from"], r["related"])
            self.assertIn("metabolic:node:" + edge["to"], r["related"])

    def test_anatomy_ids_survive_reordering_and_reject_ambiguity(self):
        records = [r for r in self.records if r["id"].startswith("anatomy:")]
        self.assertEqual(len(records), len(self.anatomy["structures"]))
        expected = {"anatomy:node:" + str(s["node"]) for s in self.anatomy["structures"]}
        self.assertEqual({r["id"] for r in records}, expected)
        for r in records:
            self.assertEqual(parse_qs(urlsplit(r["path"]).query), {"structure": [r["id"]]})
            self.assertEqual(r["sourcePath"], builder.BODY)
            self.assertIn("volume englobant", r["summary"])
        reordered = copy.deepcopy(self.anatomy)
        reordered["structures"].reverse()
        rebuilt = sorted(builder.anatomy_records(self.mapping, reordered), key=lambda r: r["id"])
        self.assertEqual(sorted(records, key=lambda r: r["id"]), rebuilt)
        for invalid in (None, -1, 9007199254740992, self.anatomy["structures"][1]["node"]):
            bad = copy.deepcopy(self.anatomy)
            bad["structures"][0]["node"] = invalid
            with self.assertRaises(ValueError):
                builder.anatomy_records(self.mapping, bad)
        renamed = copy.deepcopy(self.anatomy)
        renamed["structures"][0]["name"] = "different_identity"
        with self.assertRaisesRegex(ValueError, "identity changed"):
            builder.anatomy_records(self.mapping, renamed)
        swapped = copy.deepcopy(self.anatomy)
        first, second = swapped["structures"][:2]
        first["node"], second["node"] = second["node"], first["node"]
        with self.assertRaisesRegex(ValueError, "identity changed"):
            builder.anatomy_records(self.mapping, swapped)

    def test_light_model_and_observation_are_distinct(self):
        model, observation = self.by_id["model:lumiere"], self.by_id["observation:lumiere"]
        self.assertEqual(model["kind"], "model")
        self.assertEqual(observation["kind"], "observation")
        self.assertEqual(model["sourcePath"], builder.LIGHT_MODEL)
        self.assertEqual(observation["sourcePath"], builder.LIGHT_OBSERVATION)
        self.assertIn("Aucune validation expérimentale", model["limits"])
        self.assertIn("aucune prédiction de modèle", observation["limits"])
        self.assertIn(model["id"], observation["related"])
        self.assertIn(observation["id"], model["related"])

    def test_generation_is_deterministic_and_saved_output_is_current(self):
        first = builder.build()
        second = builder.build()
        self.assertEqual(first, second)
        self.assertEqual(first, self.data)
        self.assertEqual((ROOT / builder.OUTPUT).read_text(encoding="utf-8"), builder.serialize(first))


if __name__ == "__main__":
    unittest.main(verbosity=2)
