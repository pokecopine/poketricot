# Créateur de patrons

Un atelier de tricot dans le téléphone : on part de sa laine et de ses aiguilles, on assemble des blocs et des points, on voit le résultat, puis on suit le patron rang par rang.

- **Application** : https://pokecopine.github.io/poketricot/
- **Hors connexion** : une fois ouverte, l'application s'installe sur l'écran d'accueil et fonctionne en mode avion.
- **Données** : tout reste sur le téléphone. La sauvegarde se fait par fichier (Réglages → Exporter / Importer).

## État

| Étape | Contenu | État |
| --- | --- | --- |
| E0 — Socle | Installation, hors connexion, base de données, réserve (laines et aiguilles), réglages et sauvegarde | ✅ |
| E1 — Catalogue | Notation des points, simulateur, conversion en rond, rendu des textures, échantillon en 3D (fil lisse, tournable, ombres de contact, éclairage indirect et nuances ; jetés, diminutions et augmentations dessinés fil par fil par les liens entre les mailles, 0.23.0 ; mailles glissées, doubles, passées par-dessus, cluster et jeté glissé, 0.24.0 ; vignettes 3D gardées sur le téléphone, 0.25.0), écran de consultation (grille de vignettes 3D, volet avec le dessin et les avis, feuilletage dans la famille, 0.20.0 ; recherche par nom et par critères), favoris et points à tester, écran « Comparer » (2 ou 3 points mis de côté, côte à côte, différences surlignées, « Choisir » depuis la comparaison, 0.22.0) | ✅ 103 points (0.12.0) ; « Comparer » (0.22.0), essai 📱 ; 3D fidèle des jetés (0.23.0) puis des mailles glissées et doubles (0.24.0) : 92 points sur 103, torsades à venir (7 lots, dont les 7 points de De Rerum Natura et le point d'étoile) |
| E2 — Moteur | Densités (mesurées ou estimées), mailles et rangs qui tombent juste, rangs de transition, plan complet de l'écharpe vérifié par le simulateur, métrage | ✅ moteur et onglet Échantillons de la réserve |
| E3 — Écharpe | Nouveau projet, matériel, taille, builder, aperçu en 3D (sur une barre ou autour du cou, physique de tissu), patron figé rang par rang, suivi des rangs, suppression d'un projet | ✅ (0.9.1) ; reste l'essai 📱 |
| E3b — Colonnes et couleurs | Nombre de mailles du rang visible, corps et bandes en colonnes (damier), bandes et bordures dans une autre laine, fil porté en option, métrage par laine | ✅ (0.6.0) |
| E3c — Sections, laines du projet, intarsia | Laines du projet choisies au Matériel, corps divisé en sections (point, hauteur et laine par section), damier, intarsia à plat (une laine par colonne, petites pelotes) | ✅ (0.16.0) ; essai 📱 |
| E4 — Snood | Snood en rond (1 ou 2 tours, enfant ou adulte), déplacement du début du tour (9 points), builder en rond, aperçu 3D en tube rigide (0.15.0), patron et suivi en tours | ✅ (0.14.0, 0.15.0) |
| Conseils | Aiguille conseillée dans la fourchette de l'étiquette selon la pièce et le point ; avis des points selon la grosseur de la laine (mention sur les cartes, tri, critère « Pour ma laine »), motif qui tient assez de fois dans le bloc | ✅ (0.18.0) ; essai 📱 |
| E4 — Jambières | Tube droit, de la cheville vers le genou, à tricoter 2 fois : tour du mollet et longueur mesurés (25, 35 ou 45 cm), en magic loop ou à plat avec une maille de couture de chaque côté et un assemblage au point de matelas, aperçu 3D sur une jambe de mannequin, patron et suivi de la paire | ✅ (0.19.0) ; essai 📱 |
| E4 — Couverture | Plaid 110 × 140, lit 1 personne 140 × 200, lit 2 personnes 200 × 220 cm ou mesures libres ; à plat, bordure tout autour (4 cm de point mousse, réglable côté par côté) ; en une pièce ou en 2 à 5 panneaux cousus au point de matelas (conseillés quand le câble est trop court : 80 cm porte environ 140 cm) ; aperçu 3D drapé sur un canapé ou un lit ; patron par panneau, suivi des panneaux puis de l'assemblage | ✅ (0.21.0) ; essai 📱 |
| E4 — Bonnet | Bonnet en rond, tout en magic loop : tailles enfant, femme, homme ou tour de tête mesuré, revers replié (points réversibles), sommet en 8 parts (point simple ou jersey), pompon, aperçu 3D sur une tête de mannequin, patron et suivi | ✅ (0.17.0) ; essai 📱 |
| E5, E6 | Laine insuffisante, bibliothèque | À venir |

## Installer sur le téléphone (Chrome Android)

1. Ouvrir https://pokecopine.github.io/poketricot/ dans Chrome.
2. Menu ⋮ → « Installer l'application » (ou « Ajouter à l'écran d'accueil »).
3. L'icône pelote apparaît : l'application s'ouvre en plein écran, même sans réseau.

## Pour le développement

- Aucune compilation : HTML, CSS et JavaScript en modules, avec [Preact](https://preactjs.com/) et [htm](https://github.com/developit/htm) copiés dans `vendor/`, et [Three.js](https://threejs.org/) dans `vendor/three/` avec ses commandes de caméra et sa pièce d'éclairage `RoomEnvironment` (chargé seulement pour les vues 3D).
- Lancer en local : `npm run serve`, puis ouvrir http://localhost:8080.
- Tests : `npm install` puis `npm test`.
- Chaque envoi sur `main` lance les tests ; s'ils passent, GitHub Pages publie le site (voir `.github/workflows/publier.yml`).
- À chaque publication, changer la version dans `js/version.js` **et** `sw.js` ; tout nouveau fichier doit être ajouté à la liste de `sw.js` (les tests le vérifient).

## Organisation

```
index.html            une seule page
manifest.webmanifest  installation sur l'écran d'accueil
sw.js                 fonctionnement hors connexion et mises à jour
css/pelote.css        couleurs et formes de l'ambiance Pelote (clair et sombre)
js/app.js             démarrage et navigation
js/ecrans/            un fichier par écran (projet-*.js : étapes 1 à 5 ; patron.js : patron figé et suivi ; points.js : catalogue, choix d'un point, volet, écran « Comparer »)
js/composants/        éléments réutilisables (dont echantillon3d.js et vignette3d.js : photos 3D du catalogue, gardées sur le téléphone depuis 0.25.0 ; piece3d.js : écharpe finie ; snood3d.js : snood fini en tube rigide ; bonnet3d.js : bonnet fini sur une tête ; jambiere3d.js : jambière finie sur une jambe)
js/donnees/           base de données, réserve, sauvegarde, couleurs ; vignettes.js : base à part des vignettes 3D gardées (hors sauvegarde)
js/catalogue/         gestes, points (première fournée + lots/), avis sur les côtés (cotes.js), avis selon la laine (laine.js), avis pour des jambières (jambieres.js), avis pour un headband (headband.js), critères de recherche, comparaison de points (comparer.js), techniques, consignes écrites
js/moteur/            simulateur (comptage des mailles, conversion en rond), densités, dimensions,
                      plan de l'écharpe (plan.js), du snood en rond (plan-rond.js) du bonnet (plan-bonnet.js : 8 parts, sommet) des jambières (plan-jambieres.js : en rond ou à plat avec couture, la paire) de la couverture (plan-couverture.js : une pièce ou panneaux, portée du câble, repères) et du headband (plan-headband.js : bande cousue) et leur vérification,
                      conseil d'aiguille dans la fourchette (aiguille.js), métrage, générateur du patron et suivi
js/rendu/             textures en SVG ; 3D : chemin du fil (et, pour les jetés, diminutions, mailles glissées, doubles et passées par-dessus, par les liens entre les mailles : fil3d.js), ombres de contact (occlusion.js), lumière et nuances (lumiere.js), cuisson des textures, simulation de tissu (écharpe), tube rigide du snood (tube.js), tête et bonnet rigides (tete.js), jambe et jambière rigides (jambe.js), canapé, lits et couverture drapée (couverture.js), headband en biais sur la tête (bandeau.js)
tests/                tests automatiques
```

## Licences

- Polices Fraunces et Nunito : SIL Open Font License 1.1.
- Preact et htm : licence MIT (voir `vendor/`).
- Three.js 0.168 (rendu 3D des échantillons) : licence MIT (voir `vendor/three/`).
- Les points de tricot s'appuient sur les articles des [Triconautes](https://www.lestriconautes.com/) et du blog [De Rerum Natura](https://blog.dererumnatura.fr/) : seuls les noms et la structure des points sont repris, avec un lien vers chaque article ; aucun texte ni image de ces sites n'est reproduit.
