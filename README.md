# NEON ARMOR

Jeu web de bataille de tanks 3D en filaire néon, écrit en **JavaScript natif, WebGL 2 et Web Audio**.
Aucune bibliothèque externe, aucun moteur, aucune image ni aucun son externe.

## Version en ligne

Le jeu est publié sur GitHub Pages : <https://herveheritier.github.io/tank-battle/>.

Chaque poussée sur la branche `main` déclenche le workflow `.github/workflows/pages.yml`,
qui publie `index.html`, `css/` et `js/`. Le workflow utilise uniquement les actions
officielles GitHub pour copier et publier les fichiers statiques ; le jeu n'en charge aucune.

## Lancer le jeu

Le jeu est constitué de fichiers statiques. Il faut le servir avec un petit serveur HTTP local
(les modules JavaScript ne se chargent pas depuis `file://`).

```bash
cd neon-armor
python3 -m http.server 8000
```

Ouvrir ensuite <http://localhost:8000> dans un navigateur récent compatible WebGL 2
(Chrome, Edge, Firefox ou Safari récents). Cliquer sur **DÉPLOYER** pour démarrer :
le clic déverrouille aussi l'audio du navigateur.

Aucune installation, aucun `npm install`, aucune connexion réseau n'est nécessaire.

## Ce que contient le jeu

- **Rendu 3D filaire néon** : géométrie générée en code (tanks, arène, forteresse, réacteur, bonus).
  Les faces sont dessinées en premier comme occultants sombres, puis seules les arêtes visibles
  sont tracées par-dessus : les faces cachées et les arêtes masquées ne sont donc pas visibles.
  Un bloom, un léger balayage et une vignette sont appliqués par post-traitement WebGL.
- **Quatre missions** :
  1. *Escarmouche néon* — éliminer 6 tanks ennemis (drone, chasseur, titan).
  2. *Défense du réacteur* — protéger le réacteur central pendant 80 secondes, en 3 vagues.
  3. *Assaut de la forteresse* — détruire les 3 pylônes pour dissiper le bouclier du cœur,
     neutraliser les deux tourelles sentinelles, puis détruire le cœur.
  4. *Terrain généré* — éliminer 8 tanks sur un terrain fabriqué à chaque chargement :
     relief (collines), obstacles et points d'apparition sont tirés au hasard.
- **Trois rôles dans le tank** : le joueur choisit **PILOTE**, **CANONNIER** ou **ÉQUIPAGE** dans le menu.
  - *PILOTE* : le joueur conduit le char ; le canonnier IA choisit la cible, oriente la tourelle et tire.
  - *CANONNIER* : le joueur vise et tire ; le pilote IA conduit le char, approche les cibles et évite les obstacles.
    La tourelle suit le char : elle tourne avec lui.
  - *ÉQUIPAGE* : le joueur conduit le char et tient la tourelle (aucune IA). La tourelle suit le char.
  Les capacités (nanites, phase) restent au joueur dans tous les rôles. Le rôle est mémorisé dans le navigateur.
- **Quatre modes de contrôle** : clavier, manette, souris, tactile (voir ci-dessous).
- **Cinq caméras** : poursuite, embarquée (dans l’axe du canon), éloignée, plongée (vue du dessus)
  et orbitale (panorama tournant autour du tank). La caméra se change en jeu avec **C**,
  le bouton **Y** de la manette ou le bouton **CAM** du HUD, et se choisit aussi dans le menu.
  Le passage d’une caméra à l’autre est adouci.
- **Ambiance sonore procédurale** : moteur, chenilles, vent, tir de canon, explosions, impacts,
  bouclier, réparation, ramassage de bonus, alarmes de vague et thèmes de victoire/défaite.
  Tout est synthétisé avec des oscillateurs, du bruit filtré et des enveloppes Web Audio.
- **Bonus au sol** : canon (+22 % de dégâts), blindage (+20 PV max, −10 % de dégâts par niveau),
  moteur (+13 % de vitesse), kit de nanites (+1 kit, maximum 4). Chaque amélioration est plafonnée
  au niveau 3 ; au-delà, le bonus est converti en points.
- **Réparation et défense** :
  - *Nanites* : maintenir la commande de réparation soigne jusqu'à 40 PV par kit. Le soin s'interrompt
    si l'on relâche ou si l'on tire ; le reliquat du kit est conservé. La réparation ralentit le tank.
  - *Phase* : bouclier temporaire de 3,5 s, sans dégâts, avec 14 s de recharge.
- **Gestion des dégâts** : points de vie, réduction par blindage, Impacts, flash, secousse de caméra,
  chiffres flottants, barres de vie des ennemis et des structures, bonus lâchés par les ennemis.
- **Interface** : objectif et progression, score, état du tank, bonus, capacités, radar, journal
  d'événements, bannières, pause, écran de fin avec statistiques et enchaînement des missions.
  L'interface tactile s'adapte aux écrans mobiles en portrait et en paysage.

## Contrôles

Les touches ci-dessous sont celles du poste tenu par le joueur : en **PILOTE**, la tourelle et le tir sont
confiés à l'IA ; en **CANONNIER**, la conduite est confiée à l'IA ; en **ÉQUIPAGE**, le joueur utilise les deux
postes. En mode souris, le curseur conduit le tank pour le pilote et l'équipage, et vise pour le canonnier
et l'équipage.

| Mode | Conduire | Tourelle | Tirer | Réparer (nanites) | Bouclier (phase) | Pause |
|---|---|---|---|---|---|---|
| **Clavier** | ZQSD / WASD / flèches | Q / E | Espace ou Entrée | R maintenu | Maj | Échap ou P |
| **Manette** | Stick gauche | Stick droit | RT / R2 ou A | X / Carré maintenu | B / Rond | Start |
| **Souris** | Le tank roule vers le curseur | Vers le curseur | Clic gauche | Clic droit maintenu | Clic molette | Échap ou bouton HUD |
| **Tactile** | Joystick gauche | Joystick droit (tire automatiquement) | Pousser le joystick droit | Bouton NANITES | Bouton PHASE | Bouton HUD |

- Le pilotage est progressif : la vitesse, la rotation du char et celle de la tourelle montent
  et redescendent en douceur, ce qui permet des réglages plus fins avec le clavier et la manette.
  Les directions gauche/droite du clavier et de la manette sont inversées par rapport à la caméra
  pour que la tourelle et le char tournent bien dans le sens de la touche ou du stick.
- En mode souris, le tank pivote d'abord vers le curseur, puis avance dès qu'il est aligné et
  s'arrête à moins de 4 unités du point visé. Sans mouvement de souris, il reste immobile.
- Le mode manette utilise la norme `Gamepad` standard. La connexion est détectée automatiquement.
- La touche **C** change de caméra (ou le bouton **Y** de la manette, ou le bouton **CAM** du HUD).
- La touche **M** coupe ou réactive le son dans tous les modes.
- Le mode choisi, la caméra, la mission, le volume et l'état du son sont mémorisés dans le navigateur.

## Commandes utiles

```bash
python3 -m http.server 8000    # servir le jeu
```

## Organisation du projet

```
index.html            page, HUD, menus et contrôles tactiles
css/style.css         interface néon, mises en page bureau et mobile
js/main.js            démarrage, écrans, événements, boucle de jeu
js/game.js            logique : joueur, ennemis, IA, tirs, dégâts, missions, caméra, rendu
js/renderer.js        WebGL 2 : shaders, occultation, bloom, MSAA, lignes et particules
js/mesh.js            générateur de maillages et modèles (tanks, forteresse, bonus…)
js/math.js            matrices, angles, collisions segment/boîte et segment/cercle
js/input.js           clavier, souris, manette, joysticks et boutons tactiles
js/audio.js           synthèse sonore procédurale (Web Audio)
js/hud.js             mise à jour du HUD, des étiquettes, du radar et des écrans de fin
js/missions.js        définition des quatre missions
js/terrain.js         générateur de terrain : élévation, obstacles, points d'apparition, bonus
```

## Personnalisation rapide

- Missions, obstacles, points d'apparition, bonus initiaux : `js/missions.js`.
- Génération du terrain de la 4ème mission : `js/terrain.js` (collines, obstacles, points d'apparition).
- Statistiques des ennemis (PV, vitesse, cadence, dégâts, portée) : `ENEMY_DEFS` dans `js/game.js`.
- Réglages du joueur (vitesse, cadence, dégâts, réparation, bouclier) : `_resetPlayer`, `_recalcPlayer`
  et `_applyPickup` dans `js/game.js`.
- Intensité du bloom et effets : `endScene` dans `js/renderer.js` et `render` dans `js/game.js`.
- Volume : curseur dans le menu ou `js/audio.js`.

## Remarques techniques

- WebGL 2 est obligatoire ; un message clair s'affiche si le navigateur ne le fournit pas.
- Le rendu utilise un tampon MSAA 4× quand il est disponible, puis un bloom en deux passes.
- La résolution est plafonnée à environ 2,7 millions de pixels pour limiter la charge GPU.
- Le jeu se met en pause automatiquement quand l'onglet devient invisible.
- Le radar est dessiné dans un canevas 2D en mode logiciel (`willReadFrequently`), pour éviter
  un bug de Chromium 158 lié au dessin 2D accéléré qui peut faire tomber le processus graphique.
- Si le contexte WebGL est perdu (redémarrage du processus graphique), le jeu se met en pause,
  puis reprend automatiquement au retour du contexte en mode compatibilité (sans MSAA et avec
  une résolution réduite).
