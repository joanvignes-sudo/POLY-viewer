"""Check shared wayfinding without changing the checkout or requiring Git history.

Run with: python tools/test-journey.py
The regeneration check operates on a temporary copy of the active HTML pages.
"""
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = "assets/poly-journey-pages.json"
NAV = {
    "comprendre": "comprendre.html",
    "corps": "simulateur/web/anatomy.html",
    "experimenter": "simulateur/web/studio.html",
    "preuves": "simulateur/web/recherche.html",
    "parcours": "simulateur/web/travaux.html",
    "contribuer": "contribuer.html",
}


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.tags = Counter()
        self.ids = set()
        self.links = []
        self.styles = []
        self.global_links = []
        self.in_global_nav = False
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags[tag] += 1
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "nav" and "poly-global-nav" in attrs.get("class", "").split():
            self.in_global_nav = True
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])
            if self.in_global_nav:
                self.global_links.append(attrs)
        if tag == "link" and attrs.get("rel") == "stylesheet":
            self.styles.append(attrs["href"])

    def handle_endtag(self, tag):
        if tag == "nav":
            self.in_global_nav = False


def block(source, name):
    match = re.search(
        rf"<!-- {name}:start -->(.*?)<!-- {name}:end -->", source, re.S
    )
    return match.group(1) if match else ""


class JourneyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((ROOT / MANIFEST_PATH).read_text(encoding="utf-8"))
        cls.sources = {
            item["path"]: (ROOT / item["path"]).read_text(encoding="utf-8")
            for item in cls.manifest
        }

    def test_manifest_covers_active_pages_and_excludes_archives(self):
        active = list(ROOT.glob("*.html"))
        active += list((ROOT / "simulateur/web").glob("*.html"))
        active += [ROOT / "simulateur/cogitate/index.html",
                   ROOT / "simulateur/membrane/web/index.html"]
        expected = {
            p.relative_to(ROOT).as_posix() for p in active
            if not p.name.startswith("accueil-v")
        }
        paths = [item["path"] for item in self.manifest]
        self.assertEqual(len(paths), len(set(paths)))
        self.assertEqual(set(paths), expected)

    def test_every_document_has_one_banner_and_style_in_head(self):
        for path, source in self.sources.items():
            with self.subTest(page=path):
                for name in ("poly-journey", "poly-journey-assets"):
                    self.assertEqual(source.count(f"<!-- {name}:start -->"), 1)
                    self.assertEqual(source.count(f"<!-- {name}:end -->"), 1)
                doc = Document(source)
                for tag in ("html", "head", "body"):
                    self.assertEqual(doc.tags[tag], 1, tag)
                self.assertLess(source.index("<!-- poly-journey-assets:start -->"),
                                source.index("</head>"))
                self.assertGreater(source.index("<!-- poly-journey:start -->"),
                                   source.index("<body"))
                styles = Document(block(source, "poly-journey-assets")).styles
                self.assertEqual(len(styles), 1)
                target = (ROOT / path).parent / unquote(urlsplit(styles[0]).path)
                self.assertEqual(target.resolve(), (ROOT / "assets/poly-journey.css").resolve())
                self.assertTrue(target.is_file())

    def test_global_destinations_and_current_category(self):
        expected_targets = {(ROOT / p).resolve() for p in NAV.values()}
        for item in self.manifest:
            path = item["path"]
            with self.subTest(page=path):
                links = Document(self.sources[path]).global_links
                self.assertEqual(len(links), len(NAV))
                targets = [(ROOT / path).parent / urlsplit(a["href"]).path for a in links]
                self.assertEqual({p.resolve() for p in targets}, expected_targets)
                current = [(a, p.resolve()) for a, p in zip(links, targets)
                           if "aria-current" in a]
                if item["section"] is None:
                    self.assertEqual(current, [])
                else:
                    self.assertEqual(len(current), 1)
                    self.assertEqual(current[0][1], (ROOT / NAV[item["section"]]).resolve())
                    expected_state = "page" if path == NAV[item["section"]] else "true"
                    self.assertEqual(current[0][0]["aria-current"], expected_state)

    def test_added_links_and_fragments_resolve(self):
        for path, source in self.sources.items():
            additions = block(source, "poly-journey") + block(source, "poly-start")
            if path in {"comprendre.html", "connaissances.html", "fiche.html", "contribuer.html", "feuille-de-route.html"}:
                additions = source
            for href in Document(additions).links:
                with self.subTest(page=path, link=href):
                    url = urlsplit(href)
                    if url.scheme or url.netloc:
                        continue
                    target = (ROOT / path).parent / unquote(url.path) if url.path else ROOT / path
                    self.assertTrue(target.is_file(), str(target))
                    if url.fragment and target.suffix == ".html":
                        ids = Document(target.read_text(encoding="utf-8")).ids
                        self.assertIn(unquote(url.fragment), ids)

    def test_embedded_readers_can_hide_the_shared_banner(self):
        css = (ROOT / "assets/poly-journey.css").read_text(encoding="utf-8")
        self.assertRegex(css, r"html\[data-poly-embedded\] \.poly-wayfinding")
        for path, source in self.sources.items():
            with self.subTest(page=path):
                assets = block(source, "poly-journey-assets")
                self.assertIn("window.self!==window.top", assets)
                self.assertIn("setAttribute('data-poly-embedded','true')", assets)

    def test_regeneration_is_idempotent_in_an_isolated_copy(self):
        paths = list(self.sources) + [MANIFEST_PATH, "tools/build-journey.py"]
        with tempfile.TemporaryDirectory(prefix="poly-journey-test-") as name:
            checkout = Path(name)
            before = {}
            for path in paths:
                target = checkout / path
                target.parent.mkdir(parents=True, exist_ok=True)
                before[path] = (ROOT / path).read_bytes()
                target.write_bytes(before[path])
            result = subprocess.run(
                [sys.executable, str(checkout / "tools/build-journey.py")],
                capture_output=True, text=True, timeout=30,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            changed = [p for p in paths if (checkout / p).read_bytes() != before[p]]
            self.assertEqual(changed, [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
