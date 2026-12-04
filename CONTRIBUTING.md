# Contribuer à POLY

Les échanges publics se tiennent dans les Issues GitHub. Un compte GitHub identifie
le participant ; son domaine professionnel reste déclaratif. POLY ne vérifie pas
de qualification professionnelle et ne traite pas de données de patients.

Depuis une fiche ou un lecteur, « Apporter une précision » prépare un formulaire
avec un identifiant stable, la version logicielle, la révision du registre et la
vue publique concernée. L’auteur relit et publie lui-même. Ne pas supprimer le
jeton `[POLY identifiant]` du titre : il relie les discussions à la fiche.

## Une proposition utile

Décrire un point par sujet, citer la source (DOI ou URL), expliciter le contexte,
les unités et les limites, puis proposer une correction ou un test. Distinguer
observation, hypothèse, illustration et résultat calculé. Aucun contenu médical
personnel, confidentiel ou identifiable ne doit être publié.

## Revue et décisions

Le workflow `Contribution review states` crée les quatre étiquettes lors de sa
première publication sur main (déclenchement manuel possible) et marque les nouveaux sujets
`[POLY …]` comme `contribution: reçue`. Il ne publie aucun commentaire.

Les mainteneurs gèrent ensuite **une seule** étiquette d’étape à la fois :

1. `contribution: reçue` : examen à commencer.
2. `contribution: discussion` : sources, contexte, objections et tests à examiner.
3. `contribution: intégrée` : lier la pull request ou le commit qui apporte le
   changement ; conserver les limites et les désaccords pertinents.
4. `contribution: non retenue` : expliquer la décision dans le sujet avant de le
   fermer ; rouvrir l’examen si de nouvelles preuves le justifient.

Ne jamais convertir automatiquement un sujet fermé en « intégré ». L’intégration
éditoriale ne constitue pas une validation scientifique. Le dépôt conserve
l’historique des versions, des discussions et des décisions. Aucun délai de revue
n’est garanti. Les corrections directes restent possibles par pull request.

## Maintenance des fiches

Voir `docs/KNOWLEDGE_REGISTRY.md` pour le contrat de données et les règles
de stabilité. Après une modification de page ou de source publique :

```text
python tools/build-journey.py
python tools/build-knowledge.py
python tools/test-journey.py
python tools/test-knowledge.py
node --test tools/test-community.mjs simulateur/tests/reader-context.test.mjs
```

Enregistrer une nouvelle page explicitement avec `build-knowledge.py
--register-pages`, puis relire l’identifiant attribué. Préserver l’ancien
identifiant lors d’un renommage. Ne pas injecter de mesures privées dans le
registre ou les liens partagés.
