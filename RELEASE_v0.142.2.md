# POLY 0.142.2 — Parcours, connaissances et contributions

6 décembre 2026 — édition de synchronisation proposée.

## Changements déjà intégrés le 4 décembre
- [PR #27](https://github.com/joanvignes-sudo/POLY-viewer/pull/27) : parcours harmonisés et Studio pédagogique.
- [PR #28](https://github.com/joanvignes-sudo/POLY-viewer/pull/28) : 1 094 références stables, recherche, citation, liens contextualisés et contributions volontaires sur GitHub ; navigation commune à 84 pages.
- [Catalogue de connaissances](connaissances.html), [guide](comprendre.html), [Studio](simulateur/web/studio.html), [feuille de route](feuille-de-route.html).
- Métadonnées publiques et notices synchronisées ; correctif candidat du lecteur classique pour conserver la navigation et les panneaux dans le flux et éviter les recouvrements.

## Contrôles et limites
Les contrôles publics de connaissances/navigation et des états de contribution étaient réussis au commit 23c1d86dbb53. Le contrôle navigateur du lecteur classique échouait sur le bouton « Assis au fauteuil » (interception des clics) ; la correction proposée nécessite une nouvelle exécution des essais navigateur, sans neutraliser les assertions. Aucun résultat de cette nouvelle exécution n'est affirmé ici. Les tests de code ne constituent pas une validation anatomique, biologique ou clinique.

Aucun modèle, solveur, maillage ou jeu de données scientifique n'est modifié. Aucun résultat ni fichier du dépôt scientifique privé n'est transféré. Les ateliers locaux restent locaux ; aucune simulation physiologique intégrale validée n'est annoncée. Le manifeste global historique 0.142.0 n'est pas régénéré ; le diff Git trace cette édition.

[Version précédente](RELEASE_v0.142.1.md) · [Périmètre public](PUBLICATION_SCOPE.json)

Correctifs de synchronisation : registre public à la même version sans changement des 1 094 enregistrements ni de leur empreinte ; lien de récupération vers la section cerveau et test de la destination effective (section visible, commande de chargement accessible, 3D non chargée automatiquement), au lieu de l'ancien titre de page. Les contrôles de connaissances et navigation ont réussi sur le commit précédent ; nouvelle vérification requise après ces changements.

Contrôle navigateur du 6 décembre : récupération légère sur ordinateur et mobile réussie ; échec ultérieur du contrôle de posture régionale sur le verrou de marche. Correctif candidat : synchroniser immédiatement les commandes de marche avec le changement de posture et refuser leurs événements pendant une autre posture. Assertions historiques conservées, deux vérifications immédiates ajoutées. Les recettes graphiques, maillages et données sont inchangés ; nouveau contrôle intégral requis.
