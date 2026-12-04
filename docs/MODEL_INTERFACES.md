# Préparer les interfaces des modèles

Ce document décrit le contrat à renseigner avant un futur couplage de moteurs.
Il n’annonce pas de moteur multi-échelle opérationnel et ne remplace pas les
contrats scientifiques déjà présents dans les modules.

## Séparer les objets

- Une **structure** situe un élément dans un référentiel identifié.
- Une **relation** documente un lien, son contexte et son degré d’incertitude.
- Une **observation** décrit une mesure, un protocole et un opérateur de mesure.
- Un **modèle** explicite des règles de calcul et leur domaine d’emploi.
- Une **exécution** future devra figer les versions, paramètres et conditions
  d’entrée ; elle restera distincte du modèle et de ses observations sources.

Le registre `poly.knowledge.v1` constitue le point d’accès public de ces objets.
Les mesures et géométries restent dans leurs sources ; les données réservées
restent hors publication. Les relations `related` servent à naviguer et ne sont
jamais exécutées comme un réseau causal.

## Fiche d’interface avant couplage

Pour chaque module candidat, documenter :

| Champ | Information nécessaire |
| --- | --- |
| Identité | ID stable, version du modèle et des données, provenance du code |
| Contexte | Organisme, préparation, compartiment, échelle spatiale |
| Entrées et sorties | Grandeur, unité, domaine, dimensions, valeurs manquantes |
| Temps | Origine, unité, pas d’intégration, fréquence des observations |
| Espace | Référentiel et transformation justifiée, si applicable |
| Paramètres | Origine, valeur ou intervalle, méthode d’estimation, incertitude |
| Comparaison | Opérateur reliant sortie calculée et mesure observée |
| Qualification | Tests, jeux de comparaison, critères d’acceptation, limites |
| Couplage | Conversion explicite d’unités, synchronisation, invariants à respecter |

Une donnée inconnue doit rester inconnue. Une unité absente ou une transformation
non justifiée bloque le couplage quantitatif concerné. Ni une animation, ni une
connexion graphique, ni l’intégration d’une contribution ne qualifie ce couplage.

## Extension progressive

1. Documenter les interfaces existantes sans modifier leurs calculs.
2. Choisir un cas limité et des observations pertinentes pour l’éprouver.
3. Créer un adaptateur isolé, testable, avec conversions et horloges explicites.
4. Conserver un manifeste d’exécution reproductible et les versions utilisées.
5. Soumettre résultats, sources et limites à une revue contextualisée.

La contribution GitHub liée à une fiche peut proposer une interface ou un test.
La décision et sa justification restent dans le sujet, et le changement de code
dans une pull request. Cette séparation permet d’étendre le site sans confondre
le forum, le catalogue documentaire et les moteurs scientifiques.
