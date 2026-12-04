"""Build a public discovery registry from existing, explicitly scoped sources.

No measurements, meshes, private observations or runtime sessions are copied.
Run --register-pages once to assign IDs to newly added active pages. Existing
assignments are never recomputed from their titles or overwritten.
"""
import argparse
import gzip
import hashlib
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlencode, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://joanvignes-sudo.github.io/POLY-viewer/"
OUTPUT = "assets/poly-knowledge.json"
PAGE_IDS = "assets/poly-knowledge-page-ids.json"
ANATOMY_IDS = "assets/poly-knowledge-anatomy-ids.json"
BODY = "simulateur/models/body-display.json.gz"
GRAPH = "simulateur/web/metabolic-network-data.json"
LIGHT_MODEL = "simulateur/web/experience-lumiere.json"
LIGHT_OBSERVATION = "simulateur/web/observations-lumiere.json"
NETWORK_PAGE = "simulateur/web/metabolic-network-lab.html"
BODY_PAGE = "simulateur/web/body-light.html"
LOCAL_PAGES = {"body-region-lab", "reference-region-lab", "skeleton-region-lab"}
CONTEXTS = {
    "documentary": "Repères documentaires ; contextes expérimentaux à qualifier",
    "astrocyte_culture": "Culture astrocytaire",
    "neuronal_culture": "Culture neuronale",
    "mouse_tissue": "Tissu ou cerveau de souris",
    "mouse_synaptic": "Synapses hippocampiques de souris",
    "human_blood_region": "Observations humaines sang–région cérébrale",
    "rat_astrocyte_separate": "Culture séparée d’astrocytes de rat",
    "rat_neuron_separate": "Culture séparée de neurones de rat",
}
COMPARTMENTS = {
    "vascular": "Vaisseaux / apports", "astrocyte": "Astrocyte",
    "extracellular": "Milieu extracellulaire", "neuron": "Neurone",
    "phenomenon": "Phénomène ou lecture documentaire",
}
STATUS = {
    "documented": "Relation rapportée dans le contexte cité ; pas une validation par POLY.",
    "hypothesis": "Hypothèse : la continuité de la relation reste à mettre à l’épreuve.",
    "unknown": "Relation non qualifiée : les informations disponibles ne suffisent pas à la conclure.",
}
NETWORK_LIMITS = (
    "Carte documentaire à positions abstraites, sans recalage anatomique ni horloge biologique commune. "
    "La lecture animée ne simule pas une propagation physiologique. Les séries de recherche locales "
    "et les données réservées ne sont pas publiées dans ce registre."
)


def load_json(path):
    raw = (ROOT / path).read_bytes()
    return json.loads(gzip.decompress(raw) if path.endswith(".gz") else raw)


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def revision(records):
    return "sha256:" + hashlib.sha256(canonical(records)).hexdigest()


def clean(text):
    return " ".join(text.split())


def unique(values):
    return list(dict.fromkeys(v for v in values if v))


def public_source(path, title):
    return {"title": title, "url": urljoin(ORIGIN, path)}


class PageText(HTMLParser):
    """Only visible descriptive text; exclude scripts and shared navigation."""
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.paragraphs = []
        self.current = []
        self.description = ""
        self.links = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("name") == "description":
            self.description = attrs.get("content", "")
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])
        if tag == "p":
            self.current = []
        if tag not in {"meta", "link", "img", "input", "br", "hr", "source", "wbr"}:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag == "p" and self.current:
            self.paragraphs.append(clean("".join(self.current)))
        if tag in self.stack:
            self.stack = self.stack[:len(self.stack) - 1 - self.stack[::-1].index(tag)]

    def handle_data(self, data):
        if "p" in self.stack and not any(t in self.stack for t in ("nav", "header", "footer", "script", "style")):
            self.current.append(data)


def active_pages():
    paths = list(ROOT.glob("*.html")) + list((ROOT / "simulateur/web").glob("*.html"))
    paths += [ROOT / "simulateur/cogitate/index.html", ROOT / "simulateur/membrane/web/index.html"]
    return sorted(p.relative_to(ROOT).as_posix() for p in paths if not p.name.startswith("accueil-v"))


def register_pages():
    path = ROOT / PAGE_IDS
    mapping = load_json(PAGE_IDS) if path.exists() else {}
    for page in active_pages():
        if page in mapping:
            continue
        slug = re.sub(r"[^a-z0-9-]+", "-", page.removesuffix(".html").lower()).strip("-")
        candidate = "page:" + slug
        if candidate in mapping.values():
            raise ValueError(f"ID collision for {page}; assign an explicit distinct ID in {PAGE_IDS}")
        mapping[page] = candidate
    path.write_text(json.dumps(dict(sorted(mapping.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def record(id, kind, title, summary, context, limits, sources, path, sourcePath, related=(), keywords=()):
    return dict(id=id, kind=kind, title=clean(title), summary=clean(summary),
                context=clean(context), limits=clean(limits), sources=sources, path=path,
                sourcePath=sourcePath, related=unique(related), keywords=unique(keywords))


def page_records(mapping):
    manifest = {p["path"]: p for p in load_json("assets/poly-journey-pages.json")}
    result = []
    for path in active_pages():
        if path not in mapping:
            raise ValueError(f"Missing stable page ID for {path}; run --register-pages")
        source = (ROOT / path).read_text(encoding="utf-8")
        source = re.sub(r"<!-- (poly-journey|poly-start):start -->.*?<!-- \1:end -->", "", source, flags=re.S)
        parser = PageText(source)
        title_match = re.search(r"<title>(.*?)</title>", source, re.S)
        if not title_match:
            raise ValueError(f"Missing title: {path}")
        title = unescape(title_match.group(1))
        summary = parser.description or next((p for p in parser.paragraphs if len(p) >= 55), "Page publique de POLY ; consulter le contenu et ses sources dans le lecteur.")
        if len(summary) > 400:
            summary = summary[:397].rsplit(" ", 1)[0] + "…"
        category = manifest.get(path, {}).get("section") or "accueil"
        related = []
        for href in parser.links:
            target = urlsplit(urljoin(ORIGIN + path, href))
            if target.netloc == urlsplit(ORIGIN).netloc and target.path.startswith(urlsplit(ORIGIN).path):
                relative = target.path[len(urlsplit(ORIGIN).path):]
                if relative in mapping and mapping[relative] != mapping[path]:
                    related.append(mapping[relative])
        limits = "Fiche de repérage de l’interface : son résumé ne constitue pas un résultat scientifique. Consulter dans la page les sources originales et les limites propres aux observations ou modèles présentés."
        if Path(path).stem in LOCAL_PAGES:
            limits = "Atelier local : des blocs de travail nécessaires ne sont pas distribués sur le site public. " + limits
        result.append(record(mapping[path], "page", title, summary,
            "Page publique du projet POLY. Catégorie de navigation : " + category + ".",
            limits, [public_source(path, "Page de présentation POLY — " + title)], path, path,
            related, ["page", category, Path(path).stem]))
    return result


def anatomy_records(mapping, metadata=None):
    meta = metadata if metadata is not None else load_json(BODY)
    structures = meta["structures"]
    nodes = [s.get("node") for s in structures]
    if any(type(n) is not int or n < 0 or n > 9007199254740991 for n in nodes) or len(set(nodes)) != len(nodes):
        raise ValueError("Anatomy source nodes must be unique nonnegative safe integers; explicit ID migration required")
    identities = load_json(ANATOMY_IDS)
    if identities["reference"] != meta["reference"]:
        raise ValueError("Anatomy reference changed; review and migrate stable IDs explicitly")
    result = []
    for s in structures:
        id = "anatomy:node:" + str(s["node"])
        identity = hashlib.sha256(canonical([s["name"], s["path"]])).hexdigest()
        if identities["nodes"].get(str(s["node"])) != {"id": id, "identity_sha256": identity}:
            raise ValueError(f"Anatomy identity changed or was added for node {s['node']}; explicit ID migration required")
        title = s["name"].removeprefix("VH_M_").replace("_", " ")
        context = meta["reference"] + ". Chemin source : " + " / ".join(s["path"]) + "."
        result.append(record(id, "structure", title,
            "Structure nommée dans le catalogue anatomique ; le lecteur léger représente son volume englobant.",
            context,
            "Référence anatomique de visualisation, sans recalage individuel ni validation biomécanique. Les points et rectangles donnent des repères d’étendue, pas des formes détaillées, des insertions vérifiées ou une activité mesurée. Une anatomie absente n’est pas reconstruite.",
            [public_source(BODY, "Métadonnées publiques — " + meta["reference"])],
            BODY_PAGE + "?" + urlencode({"structure": id}), BODY,
            [mapping[BODY_PAGE]], ["anatomie", "structure", "HRA", s["name"], *s["path"]]))
    return result


def graph_records(mapping):
    graph = load_json(GRAPH)
    result = []
    nodes = {n["id"]: n for n in graph["nodes"]}
    edges = {e["id"]: e for e in graph["edges"]}
    routes = graph["routes"]
    parent = mapping[NETWORK_PAGE]

    def sources(ids):
        output = []
        for id in unique(ids):
            item = graph["sources"][id]
            url = item.get("url") or ("https://doi.org/" + item["doi"] if item.get("doi") else None)
            if not url:
                raise ValueError("Missing public source URL: " + id)
            output.append({"title": item["title"], "url": url})
        return output or [public_source(GRAPH, "Registre documentaire du réseau métabolique")]

    for n in nodes.values():
        linked = [e for e in edges.values() if n["id"] in (e["from"], e["to"])]
        context = "Maillon du réseau documentaire ; compartiment conceptuel : " + COMPARTMENTS.get(n["compartment"], n["compartment"]) + "."
        limits = NETWORK_LIMITS
        if n["id"] == "hcar1":
            limits = "Localisation de HCAR1 à préciser : son rangement graphique ne démontre pas sa localisation cellulaire dans cette chaîne. " + limits
        result.append(record("metabolic:node:" + n["id"], "structure", n["title"], n["detail"], context, limits,
            sources(n.get("source_ids", [])), NETWORK_PAGE + "?" + urlencode({"node": n["id"]}), GRAPH,
            [parent, *("metabolic:edge:" + e["id"] for e in linked)], ["métabolisme", "maillon", n["id"], n["compartment"]]))
    for e in edges.values():
        related = [parent, "metabolic:node:" + e["from"], "metabolic:node:" + e["to"]]
        related += ["metabolic:route:" + r["id"] for r in routes if e["id"] in r["edges"]]
        result.append(record("metabolic:edge:" + e["id"], "relation", e["label"], e["detail"],
            CONTEXTS[e["context"]] + ". De « " + nodes[e["from"]]["title"] + " » vers « " + nodes[e["to"]]["title"] + " ».",
            STATUS[e["status"]] + " " + NETWORK_LIMITS, sources(e["source_ids"]),
            NETWORK_PAGE + "?" + urlencode({"edge": e["id"]}), GRAPH, related,
            ["métabolisme", "relation", e["id"], e["kind"], e["status"]]))
    for r in routes:
        members = [edges[id] for id in r["edges"]]
        contexts = unique(CONTEXTS[e["context"]] for e in members)
        result.append(record("metabolic:route:" + r["id"], "route", r["title"],
            "Parcours documentaire de " + str(len(members)) + " relations. Suivre les liens et examiner séparément leurs preuves et leurs inconnues.",
            "Contextes rencontrés, conservés distincts : " + " ; ".join(contexts) + ".",
            "Un parcours de lecture n’établit pas à lui seul une chaîne causale continue. " + NETWORK_LIMITS,
            sources(sid for e in members for sid in e["source_ids"]),
            NETWORK_PAGE + "?" + urlencode({"route": r["id"]}), GRAPH,
            [parent, *("metabolic:edge:" + e["id"] for e in members)], ["métabolisme", "parcours", r["id"]]))
    return result


def light_records(mapping):
    model = load_json(LIGHT_MODEL)
    observation = load_json(LIGHT_OBSERVATION)
    if model["experimental_validation"] or model["avatar_coupled"] or observation["model_prediction"]:
        raise ValueError("Light source scope changed; review the registry descriptions before building")
    source = {"title": "Données sources lumière / pupille — Zenodo", "url": "https://doi.org/" + observation["source_doi"]}
    return [
        record("model:lumiere", "model", "Lumière : comparer des scénarios calculés",
            str(len(model["scenarios"])) + " variantes précalculées d’un modèle statistique exploratoire ; la sortie est une différence conditionnelle de diamètre pupillaire en millimètres.",
            f"Modèle à {model['model_rate_Hz']} Hz ; sujet source {model['source_subject']}, session {model['source_session']}. L’entrée représente des lux nominaux.",
            "Aucune validation expérimentale revendiquée, aucun couplage à la physiologie de l’avatar. La différence calculée n’est pas un diamètre observé. Baseline individuelle, généralisation spectrale, causalité mécanistique et portée géométrique/de session restent ouvertes. Un décalage d’un pas de 0,05 s est possible dans la convention d’événement.",
            [public_source(LIGHT_MODEL, "Catalogue public des scénarios du modèle lumière"), source],
            "simulateur/web/experience-lumiere.html", LIGHT_MODEL,
            [mapping["simulateur/web/experience-lumiere.html"], "observation:lumiere"], ["lumière", "pupille", "modèle", "simulation", "lux"]),
        record("observation:lumiere", "observation", "Lumière : diamètres pupillaires observés",
            "Lecture de mesures pupillaires en millimètres et des événements du protocole ; les intervalles sans mesure restent visibles.",
            f"Sujet {observation['subject']}, session {observation['session']}. Source à {observation['sample_rate_Hz']:g} Hz ; affichage agrégé par fenêtres de {observation['bin_width_s']:g} s. Horloge : secondes de l’enregistrement, zéro au premier échantillon.",
            "Moyenne binoculaire stricte ; minimum, maximum et moyenne des seules valeurs finies dans chaque fenêtre. Aucune interpolation affichée, aucun filtre de regard appliqué, aucune prédiction de modèle. Ce dossier ne démontre pas la généralisation à une autre personne ou à un autre protocole.",
            [source, public_source(LIGHT_OBSERVATION, "Métadonnées et observations publiques utilisées par le lecteur")],
            "simulateur/web/observations-lumiere.html", LIGHT_OBSERVATION,
            [mapping["simulateur/web/observations-lumiere.html"], "model:lumiere"], ["lumière", "pupille", "mesure", "observation", "mm"]),
    ]


def build():
    mapping = load_json(PAGE_IDS)
    records = page_records(mapping) + anatomy_records(mapping) + graph_records(mapping) + light_records(mapping)
    records.sort(key=lambda r: r["id"])
    ids = {r["id"] for r in records}
    if len(ids) != len(records):
        raise ValueError("Duplicate stable registry ID")
    for r in records:
        for id in r["related"]:
            if id not in ids:
                raise ValueError(f"Missing related record {id} in {r['id']}")
    return {"schema": "poly.knowledge.v1", "version": load_json("VERSION.json")["version"],
            "revision": revision(records), "records": records}


def serialize(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--register-pages", action="store_true", help="Append stable IDs for newly added active pages")
    parser.add_argument("--check", action="store_true", help="Fail if the saved registry is stale; write nothing")
    args = parser.parse_args()
    if args.check and args.register_pages:
        parser.error("--check cannot register page IDs")
    if args.register_pages:
        register_pages()
    data = build()
    rendered = serialize(data)
    if args.check:
        if not (ROOT / OUTPUT).exists() or (ROOT / OUTPUT).read_text(encoding="utf-8") != rendered:
            raise SystemExit("Registry is stale; run python tools/build-knowledge.py")
    else:
        (ROOT / OUTPUT).write_text(rendered, encoding="utf-8", newline="\n")
    print(f"Public knowledge registry: {len(data['records'])} records, {data['revision']}")
