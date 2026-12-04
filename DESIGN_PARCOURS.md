# POLY — parcours pédagogiques communs

La présentation reprend la référence existante `simulateur/web/studio.html` : fond sombre, citron, violet et cyan, titres directs, questions concrètes et accès progressif aux détails.

## Structure

- Comprendre : `comprendre.html`, guide de première visite et vocabulaire observation/modèle/hypothèse/illustration.
- Explorer le corps : `simulateur/web/anatomy.html`, lecteurs publics en premier, ateliers locaux regroupés.
- Expérimenter : `simulateur/web/studio.html`, simulations et enquêtes distinguées avant l'ouverture.
- Consulter les preuves : `simulateur/web/recherche.html`, départ recommandé et sources par contexte.
- Tous les parcours : `simulateur/web/travaux.html`, catalogue filtrable avec compteur, état vide et remise à zéro.

Les mêmes destinations, un lien d'accueil stable et un repère de page sont présents sur les 80 pages actives recensées dans `assets/poly-journey-pages.json`. Les navigations des outils restent dans « Raccourcis de cette page ». Les anciens accueils versionnés, la bibliothèque historique et les archives ne sont pas réécrits.

## Maintenance

`python tools/build-journey.py` régénère les blocs HTML statiques et le manifeste. Le générateur normalise les balises `head` et `body` optionnelles des anciens documents avant insertion. Les menus fonctionnent sans JavaScript. Le petit indicateur de document intégré masque le cadre commun dans les iframes afin de ne pas dupliquer la navigation des ateliers.

`assets/poly-journey.css` contient la présentation partagée, chargée après les styles existants. `assets/poly-home.css` règle les deux accueils. Les couleurs des données scientifiques, les SVG et les canvas ne sont pas filtrés ni recolorés.

## Vérification de cette refonte

- `python tools/test-journey.py` : 6 tests, couverture des 80 pages, unicité des blocs, destinations, catégorie active, nouveaux liens/ancres, intégration et idempotence.
- Tests existants ciblés : body-light, metabolic-inquiry, cogitate-source et publication-release ; 16 tests réussis, un échec préexistant. Le contrôle de version de publication-release attend 0.142.0 alors que VERSION.json et la publication courante indiquent déjà 0.142.1. Ces fichiers restent inchangés.
- Comparaison aux sources précédentes : identifiants, scripts des lecteurs et liens d'outils conservés ; liens de logo normalisés vers l'accueil.
- Essais navigateur : accueil sur grand écran, guide/anatomie/catalogue à 390 px, changement d'onglet conscience, recherche avec résultat/aucun résultat/effacement, chargement des 17 surfaces CerebrA et changement de scénario lumineux de 9,6 à 5,3 lux. Contraste des repères de la page preuves corrigé et vérifié.

Ces contrôles ne sont pas une étude de compréhension auprès d'utilisateurs, ni une validation exhaustive des 80 lecteurs ou des calculs biologiques. La refonte simplifie les textes d'orientation ; les dossiers scientifiques détaillés conservent leurs contenus et limites.
