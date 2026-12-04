# Registre public des fiches POLY

`assets/poly-knowledge.json` est un index de repérage public. Il rassemble des descriptions de pages, des identités du catalogue anatomique, des maillons/relations/parcours du réseau métabolique et deux fiches distinctes pour le modèle de lumière et ses observations sources. Il ne contient pas les maillages, les séries privées, les correspondances ou les sessions de travail des visiteurs.

## Construire et vérifier

```text
python tools/build-knowledge.py --register-pages
python tools/test-knowledge.py
python tools/build-knowledge.py --check
```

Après la première attribution des IDs, `python tools/build-knowledge.py` suffit. `--register-pages` ajoute seulement les nouvelles pages au mapping persistant `assets/poly-knowledge-page-ids.json` ; il ne remplace jamais une attribution existante. `--check` n’écrit rien. Les tests ne demandent ni accès réseau ni historique Git.

Les pages actives sont les HTML racine (hors `accueil-v*`), les HTML de `simulateur/web`, et les entrées COGITATE et membrane. Les copies historiques dans `bibliotheque/`, les archives et les anciens accueils restent exclus. Une nouvelle page active doit recevoir un ID avant la génération.

## Contrat `poly.knowledge.v1`

```json
{
  "schema": "poly.knowledge.v1",
  "version": "valeur de VERSION.json",
  "revision": "sha256:empreinte des enregistrements",
  "records": [{
    "id": "identifiant stable",
    "kind": "page|structure|relation|model|observation|route",
    "title": "titre",
    "summary": "description courte",
    "context": "contexte de lecture ou préparation source",
    "limits": "limites explicites",
    "sources": [{"title": "intitulé", "url": "https://…"}],
    "path": "chemin relatif à la racine du site, avec paramètres éventuels",
    "sourcePath": "fichier public d’origine relatif à la racine",
    "related": ["autres identifiants du registre"],
    "keywords": ["termes de recherche"]
  }]
}
```

`context` et `limits` sont des chaînes de texte, jamais du HTML. Les listes sont toujours présentes. `related` désigne des rapprochements de navigation ou les membres d’un graphe documentaire : ce champ ne déclare pas de causalité biologique. Un maillon métabolique utilise `kind: structure` au sens d’objet à repérer dans le graphe ; ce n’est pas nécessairement une structure anatomique géométrique.

`version` identifie la version logicielle déclarée. `revision` est le SHA-256 du tableau `records` trié par ID, sérialisé en JSON UTF-8 avec clés triées, sans espaces (`ensure_ascii=False`, séparateurs `,` et `:`). Elle identifie les descriptions du registre et leurs références. Elle ne constitue pas une empreinte de toutes les données scientifiques externes ni une validation de leurs résultats.

## Identités et liens profonds

| Objet | ID stable | Destination |
| --- | --- | --- |
| Page | Valeur explicite `page:…` du mapping persistant | Chemin actuel de la page |
| Structure anatomique | `anatomy:node:<node>` | `simulateur/web/body-light.html?structure=<ID encodé>` |
| Maillon métabolique | `metabolic:node:<id source>` | `simulateur/web/metabolic-network-lab.html?node=<id source encodé>` |
| Relation métabolique | `metabolic:edge:<id source>` | `simulateur/web/metabolic-network-lab.html?edge=<id source encodé>` |
| Parcours métabolique | `metabolic:route:<id source>` | `simulateur/web/metabolic-network-lab.html?route=<id source encodé>` |
| Modèle lumière | `model:lumiere` | `simulateur/web/experience-lumiere.html` |
| Observation lumière | `observation:lumiere` | `simulateur/web/observations-lumiere.html` |

Exemple : `anatomy:node:3` ouvre `simulateur/web/body-light.html?structure=anatomy%3Anode%3A3`. L’ID vient du champ `node`, jamais de la position du résultat dans une liste. Les 918 nœuds de la source actuelle sont des entiers sûrs, non négatifs et uniques. La génération refuse une ambiguïté ; elle n’invente pas d’ID de remplacement. Une autre référence anatomique nécessiterait une migration explicite des identités.

`assets/poly-knowledge-anatomy-ids.json` conserve aussi, pour chaque nœud, son ID et le SHA-256 du tableau JSON UTF-8 compact `[name, path]`. Le générateur refuse un renommage, un déplacement de chemin ou une réaffectation des numéros de nœuds, même si les numéros restent uniques. Ces changements demandent une revue du mapping et, si nécessaire, une migration explicite ; ils ne sont jamais approuvés automatiquement par `--register-pages`.

Les IDs pages sont attribués une fois, initialement à partir du chemin, puis conservés dans le mapping. Un changement de titre ne change aucun ID. En cas de déplacement d’une page, déplacer sa clé dans le mapping en conservant la même valeur et maintenir une redirection de l’ancien chemin.

La page de fiche publique reçoit `?id=<ID encodé>`. Elle résout l’ID dans ce registre ; elle ne doit pas interpréter une valeur d’ID comme un chemin arbitraire.

## Sources et portée

- **Pages** : titre et description existants (méta-description ou paragraphe visible), source = page publique elle-même. Il s’agit d’une description de l’interface, pas d’une citation d’article scientifique.
- **Anatomie** : métadonnées publiques `simulateur/models/body-display.json.gz`, référence HRA united male v1.10 / Visible Human. Seules les identités et la provenance sont indexées. Le lecteur léger montre des volumes englobants ; ni recalage individuel ni validation biomécanique ne sont revendiqués.
- **Réseau métabolique** : `simulateur/web/metabolic-network-data.json`. Les références DOI/URL, les contextes et les statuts restent ceux du registre source. Les préparations ne sont pas fusionnées. Les parcours restent documentaires, sans propagation physiologique calculée.
- **Lumière** : fichiers publics `experience-lumiere.json` et `observations-lumiere.json`, lus séparément. Le modèle présente des différences conditionnelles précalculées ; les observations ont leurs unités, fréquence, agrégation et limites. Le lien vers le DOI source ne transforme pas le calcul du modèle en observation.

Les limites générales ajoutées par le générateur sont des indications de lecture, pas une revue nouvelle de la littérature. Les dates, licences et unités non présentes dans les sources ne sont pas déduites. Le générateur n’accède à aucune donnée privée et ne contacte aucun service externe.
