# 🚐 Atelier Crafter

Appli tout-en-un pour l'aménagement du VW Crafter 35 L2H1 (2013).

## 🌍 En ligne

**https://naaylek.github.io/atelier-crafter/**

Accessible partout, sur n'importe quel appareil. Ajoute-la à ton écran
d'accueil sur téléphone (Partager → « Sur l'écran d'accueil »).

### Publier une mise à jour

Double-clique **`Mettre en ligne.command`** → en ligne ~30 s après.
(Ou en console : `git add -A && git commit -m "..." && git push`.)

## 📱 Téléphone & tablette

L'affichage s'adapte tout seul en dessous de 900 px de large
(l'affichage sur ordinateur, lui, ne change pas d'un pixel) :

- barre du haut compacte, onglets qui défilent du doigt
- le panneau de gauche devient un **tiroir** : bouton **☰ Réglages** en bas
  à gauche pour l'ouvrir, il se referme tout seul quand tu choisis un meuble
- **van 3D** : un doigt pour tourner, deux pour zoomer/déplacer ;
  la caméra se recadre automatiquement en portrait
- **schémas élec/eau ET plan van 2D** : pincement à deux doigts pour zoomer,
  un doigt sur le fond pour déplacer (le zoom de la page est neutralisé
  au-dessus du dessin, sinon le navigateur zoomait toute l'appli)
- **tableaux** planning et budget : chaque ligne devient une **fiche**,
  intitulé au-dessus et champ sur toute la largeur — les noms de tâches,
  articles, magasins et notes sont enfin lisibles

Ajoute le site à ton écran d'accueil (Partager → « Sur l'écran d'accueil ») :
il s'ouvre alors comme une vraie appli, sans barre de navigateur.

## 💻 En local (sans internet)

Double-clique **`Lancer Atelier Crafter.command`** → le navigateur s'ouvre sur
http://localhost:8742. Laisse la fenêtre Terminal ouverte pendant l'utilisation.

(Si macOS bloque le fichier : clic droit → Ouvrir, une seule fois.)

## ☁️ Synchro entre appareils

**Sur un appareil déjà ouvert une fois : rien à faire.** Tu ouvres l'adresse,
tes données sont là, et tout ce que tu modifies part tout seul 4 secondes après.
Ça revient aussi quand tu reviens sur l'onglet.

**Sur un appareil neuf** : la page te demande ton **mot de passe**, une fois.
C'est tout. Plus jamais ensuite sur cet appareil.

### Mise en place (une seule fois pour tout le projet)

La première fois seulement, le panneau ☁️ demande deux choses :

1. Ton **mot de passe** (choisis-le long et mémorisable, ex. `crafter-bleu-vacances`)
2. Une **clé d'écriture GitHub**, à créer une fois :
   https://github.com/settings/personal-access-tokens/new
   → Expiration : *No expiration* · **Account permissions → Gists → Read and write**

Ensuite, tu n'y reviens plus jamais : les autres appareils ne demandent que
le mot de passe.

### Comment c'est protégé

Tes données vivent dans un espace de stockage GitHub dont l'identifiant est
dans le code (donc visible). Mais **tout y est chiffré** (AES-GCM, clé dérivée
de ton mot de passe) : les données **et** la clé d'écriture. Sans le mot de
passe, quelqu'un qui trouve l'espace ne voit que du charabia et ne peut rien
modifier.

⚠️ **Le mot de passe n'est stocké nulle part et ne peut pas être retrouvé.**
S'il est perdu, il faut repartir d'une sauvegarde 💾 et refaire la mise en place.
La clé GitHub ne donne accès qu'à tes gists (jamais à tes dépôts) et reste
révocable depuis GitHub à tout moment.

Si deux appareils ont été modifiés chacun de leur côté, l'appli **demande**
avant de remplacer quoi que ce soit — jamais d'écrasement silencieux.

## 🔒 Infos privées

Plaque d'immatriculation, prix payé et assureur sont **chiffrés** (AES-GCM)
et masqués par défaut : `••••••`. Bouton **🔒** en haut à droite → code à
4 chiffres pour les afficher, re-clic pour re-masquer. Le déverrouillage
dure jusqu'au rechargement de la page.

⚠️ **Honnêteté** : un code à 4 chiffres protège d'un regard par-dessus
l'épaule, pas d'un attaquant motivé (~3 h de calcul pour tout essayer).
Pour du solide, demande un mot de passe plus long — c'est 10 s de travail.

### Changer le code

Modifie `CODE` dans le script de génération, relance-le, et remplace `BLOB`
dans `js/secret.js` par la sortie. Demande-moi, c'est immédiat.

## Les onglets

- **🏠 Tableau de bord** — avancement, budget, prochaine étape, fiche du van.
- **📋 Planning** — 62 tâches pré-remplies en 9 phases (préparation → VASP),
  durées, dates, statuts. Coche au fur et à mesure.
  La phase **1 · Découpes & ouvertures** passe AVANT l'isolation : lanterneau,
  3 fenêtres, passe-toit solaire et percements du plancher (Webasto, aération
  du caisson gaz) se font dans la tôle nue, chants traités, étanchéité testée,
  et seulement ensuite on isole. La « prochaine tâche » suit l'ordre des
  phases, pas l'ordre de création.
- **💶 Budget** — liste d'achats pré-remplie, par catégorie, avec magasins,
  prix et notes. Coche = acheté. Modifie tout.
  - **Affichage « Par catégorie »** (par défaut) : un bandeau coloré par
    catégorie avec son nombre d'articles et son sous-total, et un bouton
    **+ article** qui ajoute directement dans cette catégorie. **« Ordre
    libre »** : une seule liste, dans l'ordre que tu as choisi.
  - **Couleurs** : chaque catégorie a la sienne, reprise sur ses lignes, son
    bandeau et sa pastille du haut. Clique la petite pastille ronde à côté du
    nom de la catégorie pour la changer.
  - **▲ ▼** sur chaque ligne pour la monter ou la descendre. En mode « Par
    catégorie » elle reste dans sa catégorie ; en « Ordre libre » elle peut
    passer entre deux lignes d'une autre catégorie. Les ▲ ▼ des bandeaux
    réordonnent les catégories elles-mêmes. Tout s'annule avec ↩️.
  Catégories **Gaz** (cuisson butane) et **Chauffage** (Webasto) séparées de
  l'électricité, pour voir où part vraiment l'argent.
- **⚡ Électricité** — deux vues : **🗺 Schéma** (câbles à angles droits,
  couleurs par type : jaune = solaire, rouge = 12V, orange = alternateur,
  violet = 230V) et **🚐 Plan van** (vue de dessus : glisse chaque composant
  à sa vraie place, les longueurs de câbles se calculent toutes seules).
  Le **bilan énergie** est directement modifiable (W et h/j de chaque
  appareil, Ah et BMS des batteries).
  ➕ palette pour ajouter des composants (dont « Autre composant » libre),
  🗑 ou ⌫ pour supprimer.

- **🔥 Chauffage** (budget) — Webasto Air Top 2000 STC. Attention : les
  0,9-2 kW annoncés sont **thermiques**. Côté électrique, il ne tire que
  ~20 W (et ~16 A pendant les 30 s de préchauffage bougie), 8 h/j l'hiver
  et rien l'été.

- **💧 Eau** — mêmes deux vues (schéma + plan van vue de dessus, longueurs
  de tuyaux auto). Couleurs : bleu = froide, rouge = chaude (chauffe-eau),
  gris = évacuation. Diamètres Ø10-38, bilan eau modifiable (volumes),
  autonomie en jours, métrage total de tuyau.
- **🚐 Van 3D** — ton Crafter aux dimensions EXACTES (3365×1780×1650 mm,
  passages de roues, 48,5 cm derrière les roues) + carrosserie 3D réelle en
  transparence. Drag & drop des meubles, redimensionnement, rotation,
  détection de chevauchements, cotes atelier (distance aux parois),
  vues Dessus/Gauche/Droite/Arrière/Avant, export PNG. Gauche et droite sont
  celles du vrai fourgon (conduite à gauche) : **gauche = conducteur**,
  **droite = passager, porte coulissante** (marquage vert), comme sur la
  carrosserie 3D. En vue Dessus, cabine en bas, la droite du van est donc à
  gauche de l'écran.
  Tes 2 idées vanspace3D sont pré-importées (approximatives — à ajuster).
- **📐 Plans** : plans cotés au millimètre pour l'éclairage et les prises, à
  remettre à Van Life School. Détails dans la section « 📐 Plans » plus bas.

## 📐 Plans

Des plans cotés au millimètre, sur le van à ses dimensions exactes, pour
préparer avec Van Life School l'éclairage et les prises. L'onglet est
indépendant de l'onglet Électricité : il ne touche ni au schéma, ni au « Plan
van », ni au bilan, ni au budget.

### Les 6 vues

Boutons en haut du plan : **Dessus**, **Côté gauche**, **Côté droit**,
**Arrière**, **Avant**, **Plafond**. Chaque vue dessine le contour du caisson à
l'échelle, avec une grille (traits fins tous les 100 mm, plus marqués tous les
500 mm) et les cotes du caisson.

Les dimensions viennent du Van 3D (panneau « Caisson & carrosserie ») : si tu y
changes la longueur ou les passages de roues, les plans suivent.

Le sens de chaque vue :

- **Dessus** : avant (cabine) en bas, comme sur le croquis. La paroi droite
  (côté passager, porte coulissante) est donc à gauche de l'écran.
- **Côté gauche / Côté droit / Arrière / Avant** : la paroi vue **de
  l'intérieur du van**, comme quand on est devant pour poser un interrupteur.
  Côté gauche : cabine à droite. Côté droit : cabine à gauche.
- **Plafond** : dessiné dans le même sens que la vue de dessus (avant en bas),
  pour qu'on puisse superposer les deux sans se retourner la tête. C'est la
  convention des plans de plafond en bâtiment.

### Poser des objets

Barre d'outils sous les vues :

- les symboles de la légende : **lumière** (cercle barré d'une croix),
  **lumière de soute** (la même avec un S), **prise 230 V** (deux trous),
  **prise 12 V allume-cigare** (un rond), **USB A/C** (deux traits),
  **interrupteur** (un i) ;
- des formes : **cercle**, **rectangle**, **trait**, **flèche** ;
- du **texte** ;
- des **zones** nommées et colorées (« Eau », « Élec ») ;
- des **cotes**.

Choisis l'outil, puis clique sur le plan (ou glisse pour une forme, une zone
ou une cote). On revient tout seul à la sélection ✋ après chaque pose.

Une fois posé, un objet se **déplace à la souris** (ou aux flèches : 10 mm,
⇧ = 100 mm), se **règle au mm** dans le panneau de gauche, se **duplique** (D)
et se **supprime** (⌫). Il a un numéro ou une étiquette libre, une note, un
groupe et une couleur. Les lumières se numérotent toutes seules à la pose.

Les positions du panneau sont celles du **centre** du symbole : distance à la
cloison cabine, distance à la paroi gauche, hauteur depuis le plancher. Le
panneau rappelle aussi la distance aux portes arrière et à la paroi droite.

### Comment les vues sont liées

Chaque objet a une **position 3D** et une **surface de rattachement** : sol,
plafond, paroi gauche, paroi droite, fond (portes arrière) ou cloison cabine.
On la change dans le panneau (« Posé sur »).

- Dans la vue qui voit sa surface **de face**, il est dessiné en plein.
- Dans les vues qui voient sa surface **de profil**, il apparaît en repère :
  un petit trait sur la paroi et le symbole juste à côté, vers l'intérieur.
  En vue de dessus et au plafond, ce trait est toujours collé au contour de
  la paroi, même pour un interrupteur à 1,10 m alors que la paroi rentre en
  montant : c'est un plan, la hauteur se lit avec le bouton **h**.
  En vue de dessus et au plafond, le bouton **h** de la barre ajoute la
  hauteur à côté du repère (« h 300 ») ; masquée par défaut, la position en
  plan suffit à Van Life School pour tirer assez de câble.
- Dans la vue où sa surface est **dans le dos** (la paroi d'en face), il
  n'apparaît pas.

Une prise posée à 300 mm du sol sur la paroi droite se voit donc en plein dans
« Côté droit », en repère dans Dessus, Arrière, Avant et Plafond, et pas du
tout dans « Côté gauche ».

Choix faits pour que ça reste lisible :

- **La vue de dessus montre aussi le plafond** en plein (c'est ce que fait le
  croquis : les plafonniers sont dessinés sur le plan du sol). La vue
  Plafond, elle, ne montre que le plafond et cache le sol.
- **Les formes, textes, zones et cotes** ne s'affichent que dans la vue qui
  voit leur surface de face : une cote vue de profil ne voudrait rien dire.
- **En vue de dessus**, une prise, un USB ou un interrupteur s'accroche tout
  seul à la **paroi la plus proche** du clic, à une hauteur d'usage (300 mm
  pour les prises, 1 100 mm pour les interrupteurs, 400 mm pour une lumière de
  soute) ; une lumière va au plafond. En le glissant en vue de dessus (ou
  au plafond), il passe d'une paroi à l'autre : il se recolle à la paroi la
  plus proche, en gardant sa hauteur. Dans une vue de paroi, tout se pose sur
  cette paroi.
- **Les parois rentrent vers le haut** : un objet posé sur une paroi latérale
  suit le profil (largeur au sol, à 1 m et au plafond). Les hauteurs restent
  mesurées à la verticale depuis le plancher.
- **Notes en marge** : texte, formes, flèches, traits, cotes et zones peuvent
  sortir du dessin du van et se poser dans les marges (large marge sur les
  côtés à l'écran, jusqu'à 4 m autour). Les symboles (lumières, prises,
  interrupteurs) restent dans le van, sur leur paroi. À l'export, la page
  s'agrandit pour garder les notes en marge ; si elles sont trop loin pour
  tenir à l'échelle demandée, l'appli passe à l'échelle suivante et le dit.

### Aménagement de base et meubles en grisé

Sous le titre du plan, la liste **Aménagement** choisit sur quel aménagement
enregistré du Van 3D le plan se base (« Crafter V3 », « v6 »…). Par défaut :
l'aménagement actif du Van 3D, quel qu'il soit. Le choix est gardé avec le
plan (synchro, export JSON), il s'annule avec ⌘Z, et il ne change pas
l'aménagement affiché dans le Van 3D. Si l'aménagement choisi est supprimé, le
plan revient à l'aménagement actif et le panneau le signale. L'en-tête des
exports indique l'aménagement utilisé quand les meubles sont affichés.

Le bouton 🪑 affiche ou masque les meubles de cet aménagement, en projection
grise sur chaque vue (les objets du toit sont ignorés, les objets « Fenêtre »
deviennent les fenêtres du plan).
Dans les vues de paroi, seuls les meubles de la moitié du van côté paroi sont
dessinés : sinon la cuisine de l'avant et le lit de l'arrière se
superposeraient sur la même paroi.

### Aimant et cotes

🧲 (activé par défaut) : en déplaçant un objet ou en traçant une cote, le point
s'aimante aux parois, aux passages de roues, aux portes et fenêtres, et au
centre ou aux bords des autres objets (lignes vertes). Ailleurs, il tombe sur
la grille de 10 mm.

Une cote affiche la distance en mm. Sens **auto** (horizontal ou vertical
selon le geste), ou forcé : horizontale, verticale, alignée. La petite poignée
au milieu éloigne la ligne de cote de l'objet.

### Groupes et commandes

- **Groupes & catégories** : crée-les, nomme-les, colore-les (pastille ronde).
  👁 masque un groupe entier, à l'écran comme à l'export. Supprimer un groupe
  garde ses objets.
- **Commandes** : sélectionne un interrupteur, puis coche les lumières qu'il
  allume, ou « 🔗 Choisir les lumières sur le plan » et clique-les (re-clic pour
  retirer, clic sur le fond pour finir). L'interrupteur a sa couleur de
  commande : un pointillé de cette couleur le relie à ses lumières, qui
  prennent un anneau de la même couleur. Son repère se calcule tout seul
  (« 1+2 ») tant que tu n'en tapes pas un autre.

La légende (🗂 dans la barre, et en bas de chaque export) liste les symboles
utilisés, les groupes et les commandes.

### Dimensions du van

Rien n'est à mesurer à la main. Panneau **📏 Dimensions du van**, chaque valeur
avec sa source :

- **Caisson** (longueur, largeur au sol, hauteur, passages de roues) : le
  Van 3D, « Caisson & carrosserie » (valeurs de départ dans `VAN`, data.js).
- **Porte coulissante, portes arrière, profil des parois** : relevés sur le
  modèle 3D de la carrosserie (`assets/crafter.glb`), recalés avec le décalage
  réglé dans « Caisson & carrosserie ». Le modèle donne le panneau extérieur
  des portes ; l'ouverture retire le recouvrement du cadre (≈ 100 mm de chaque
  côté de la porte coulissante, ≈ 60 mm autour des portes arrière). Les largeurs
  à 1 m et au plafond suivent la courbe de la caisse, calée sur la largeur au
  sol. Les relevés sont dans `GLB` (js/plansdata.js).
- **Fenêtres** 457 × 382 mm (devis Van Life School : 1 latérale à gauche, 2 sur
  les portes arrière) : position le long de la paroi et hauteur reprises des
  objets « Fenêtre » de l'aménagement de base. Sans objet « Fenêtre », la
  fenêtre n'est pas dessinée (on peut la placer à la main dans le panneau).
- **Lanterneau** : l'objet « Lanterneau » posé sur le toit dans l'aménagement
  de base (400 × 400 mm), dessiné en vue de dessus et au plafond. Il se déplace
  dans le Van 3D.

Une valeur saisie dans le panneau remplace la valeur automatique (étiquette
« modifiée ») ; ↺ revient à l'automatique.

### Export

Panneau **🖨 Export** : papier A4 ou A3, orientation auto, portrait ou paysage,
échelle 1:10 à 1:50 (ou ajustée à la page). **📄 PDF** : la vue affichée ou
les 6 vues (6 pages). **🖼 PNG** : la vue affichée.

Chaque page a un en-tête (titre, vue, échelle, date), une barre « 0 – 1 m »
pour vérifier l'échelle, et la légende en bas. Si la vue ne tient pas à
l'échelle demandée, l'appli prend la suivante qui tient et le signale.

Pour imprimer à l'échelle, imprime le PDF **à 100 % (« taille réelle »)**,
jamais « ajuster à la page ». Au 1:20 sur A4, toutes les vues tiennent.

Le PDF est écrit par l'appli elle-même (une image à 200 dpi par page, à la
taille exacte du papier) : pas de bibliothèque externe, ça marche hors ligne.

### Le premier plan : le croquis du 16/12/2026

Une sauvegarde qui n'a pas encore de plans reçoit automatiquement le croquis
« éclairage & prises », redessiné : plafonniers 1 à 4, lumières de soute 5 et 6
aux coins arrière, interrupteurs 1+2, 3+4 et 5+6 (avec la note « allumage à
l'ouverture ? »), prises 230 V sur les côtés, groupe USB + 12 V + 230 V à
l'avant, USB près du lit, zones Eau (côté passager) et Élec (avant, côté
conducteur).

Les positions sont lues en proportion sur le croquis, qui n'est pas à
l'échelle, puis arrondies à 10 mm : elles sont **approximatives**. Les hauteurs
n'existent pas sur un croquis vu de dessus : ce sont des hauteurs d'usage,
notées « à valider » dans la note de chaque objet.

### Stockage

Les plans vivent dans l'état de l'appli (`state.plans`) : sauvegarde locale,
synchro chiffrée, export / import JSON, ↩️ ↪️ et historique 🕘. Le choix de la
vue, du zoom, des boutons 🪑 🧲 📐 h # 🗂 et des réglages d'export sont des
préférences de l'appareil, hors annulation.

## ⚡ Comment l'électricité est calculée

### Comment la section de chaque câble est choisie

La section retenue est **la plus grande des trois** contraintes — le panneau
du câble affiche laquelle a tranché :

1. **Chute de tension** : S = 2 × ρ × L × I / ΔU (ρ cuivre 0,0175, chute 3 %
   réglable). C'est ce qui compte sur les longs câbles à faible courant.
2. **Échauffement** : la section doit tenir le courant en continu. Valeurs
   pour du câble souple à l'air libre, 30 °C — en faisceau serré, compter 0,7×.
3. **Calibre du fusible** : un fusible ne protège que s'il claque avant que le
   câble ne chauffe. Si le fusible dépasse ce que la section tient, l'appli
   monte d'un cran.

Minimum 1,5 mm² en 12 V (tenue aux vibrations) et 2,5 mm² en 230 V.

Le **fusible** vaut 1,25 × le courant nominal, **ou le courant d'appel** de
l'appareil s'il est plus grand (champ « courant d'appel » : bougie du Webasto,
démarrage du compresseur du frigo). Sans ça, un fusible calculé sur le courant
nominal saute à chaque démarrage.

Exception : pour un **chargeur** (MPPT, B2B, chargeur secteur), la marge tombe
à 1,1 ×. Ces appareils ne peuvent pas dépasser leur courant de sortie, donc les
25 % qui couvrent la variabilité d'un consommateur n'ont pas lieu d'être.

Le **BMS de la batterie** plafonne tout : aucun câble 12 V ne peut voir plus
que ce que la batterie sait débiter. Quand c'est le cas, un ⚠️ BMS s'affiche.
Le bilan compare aussi l'appel de courant « tout allumé » à cette limite.

Sur une chaîne de panneaux en série, remplis **« Tension forcée »** sur le
câble qui descend au MPPT (36 V ici) : la section calculée en tient compte.
### Bilan : saison et usage

Deux réglages indépendants dans le panneau Paramètres :

- **Saison** — **☀️ Été** ou **❄️ Hiver**. Chaque appareil a ses propres heures
  par jour dans les deux cas (le chauffage ne tourne pas l'été, l'éclairage
  tourne deux fois plus l'hiver, le frigo moins). L'**ensoleillement** aussi
  a sa valeur par saison (4 h l'été, 1,6 h l'hiver) : sans ça l'appli
  annoncerait un excédent en janvier.
- **Usage** — **🏖 Courant** ou **💻 Télétravail**. Le télétravail s'applique
  par-dessus la saison : seuls les appareils qui déclarent des heures de
  télétravail changent (par défaut, le laptop passe de 2 h à 7 h par jour).

Les heures affichées dans le tableau sont celles de la combinaison choisie, et
c'est **celles-là** que tu modifies : régler le laptop à 8 h en télétravail ne
touche pas ses 2 h d'usage courant.

Un petit tableau récapitule les **4 cas** en bas du bilan (été/hiver ×
courant/télétravail) — c'est le pire des quatre qui dimensionne la batterie.

Le bilan surveille aussi deux choses :

- **l'appel de courant** si tout tourne en même temps, contre la limite du BMS ;
- **la charge cumulée** solaire + B2B, affichée aussi en **taux de charge (C)**.
  Le courant solaire est estimé à 85 % de la puissance de plaque, à 13,8 V, et
  plafonné par la sortie du régulateur — diviser les watts crête par 12 V
  surestimerait nettement.

Entre le confort de charge usuel (~0,2 C) et la limite du BMS, le message est
orange et explicatif, pas rouge : dépasser un peu le confort en plein soleil
**et** en roulant n'est ni dangereux ni fréquent.
## Raccourcis Van 3D

| Action | Commande |
|---|---|
| Sélectionner | clic sur un meuble (3D ou liste) |
| Déplacer | glisser, ou flèches (10 mm, ⇧ = 100 mm) |
| Pivoter 90° | R |
| Dupliquer | D |
| Supprimer | ⌫ |

## Outils gizmo (comme vanspace3D)

Barre du haut : **🖐 Souris** (glisser librement au sol) · **✥ Déplacer**
(flèches x/y/z précises, pas de 10 mm — permet aussi de monter/descendre) ·
**↻ Pivoter** (3 anneaux x/y/z, pas de 15°) · **⤢ Taille** (poignées sur les 3 axes).
Sélectionne un meuble puis choisis l'outil. Champs de rotation x/y/z précis
dans le panneau du meuble.

**🧲 Aimant** (activé par défaut) : en glissant un meuble, il se colle tout
seul (portée 80 mm) aux parois du caisson, aux passages de roues et aux bords
des meubles qui lui font face — bord à bord ou bords alignés. Des **lignes
vertes** apparaissent quand ça accroche. Clique le bouton pour désactiver.

**🔒 Verrou** : bloque toute sélection/déplacement à la souris — balade-toi
autour du van sous tous les angles sans risquer de bouger un meuble.
(Préférence mémorisée, clavier et gizmos bloqués aussi.)

## Faces masquables

Sélectionne un meuble → ligne **« Faces visibles »** : décoche une face pour
la supprimer (ex. la face avant de la douche = on comprend que c'est l'entrée).
Rectangulaire : 6 faces (avant/arrière/gauche/droite/dessus/dessous, par
rapport au meuble avant rotation). Cylindre : côté/dessus/dessous.
Coins arrondis : couvercles/parois. L'intérieur du meuble devient visible.

## Opacité & mise en valeur

- **Par meuble** : sélectionne-le → curseur « opacité » à côté de la couleur.
  Exemple : lit à 20 %, réservoirs et batterie à 100 % → l'eau et l'élec
  ressortent, le couchage s'efface.
- **Global** (panneau « 👁 Affichage ») : curseur **Surfaces** (opacité de
  toutes les faces) + curseur **Bords** (intensité des arêtes).
  Surfaces au minimum + bords à fond = vue « fil de fer » complète.

## Créer ses propres meubles

Panneau gauche → « 🛠 Créer mon propre meuble… » : nom, dimensions,
**forme** (rectangulaire, **coins arrondis** avec rayon réglable, **cylindre**),
couleur, placement. « ➕ Ajouter au plan » ou « 💾 + bibliothèque » pour le
réutiliser plus tard (bouton 💾 aussi sur tout meuble sélectionné).
La forme et le rayon restent modifiables après coup dans le panneau du meuble.

Un meuble en conflit garde sa couleur : c'est son **contour** qui devient rouge.
Le panneau latéral s'élargit en tirant la poignée verticale à sa droite
(pareil dans Élec et Eau).

## Annuler / rétablir

⌘Z = annuler, ⌘⇧Z = rétablir — ou les boutons ↩️ ↪️ en haut à droite.
🕘 ouvre l'historique complet : clique une ligne pour revenir à ce moment-là.
Tout est annulable : planning, budget, schémas, aménagement 3D.

## Tout est modifiable

- **Planning** : renomme une phase en cliquant son titre, « + Phase », ✕ pour
  supprimer (les tâches migrent), change la phase d'une tâche via sa liste.
- **Budget** : catégories renommables (✏️) / supprimables (✕) / « + catégorie ».
- **Tableau de bord** : notes « À surveiller » éditables.
- **Van 3D** : dimensions du caisson et passages de roues modifiables
  (panneau « Caisson & carrosserie »), 🧲 Recaler auto réaligne la carrosserie
  sur les essieux si elle est décalée.

## Mesures (Van 3D)

- **🏷️ Noms** : affiche/cache noms + dimensions des meubles.
- **📐 Cotes van** : affiche/cache les cotes du caisson (L, l, h, zone roues).
- **📏 Règle** : clique un 1er point puis un 2e (sol, murs, meubles…) —
  la mesure s'aimante sur l'axe dominant (longueur, largeur ou hauteur)
  et s'affiche en vert. Liste dans le panneau : 👁 pour montrer/cacher
  chaque mesure, ✕ pour la supprimer. Échap quitte la règle.

## Sauvegarde

Tout est enregistré automatiquement dans le navigateur (localStorage).
**💾 Exporter** crée un fichier JSON de secours ; **📂 Importer** le recharge.
Exporte régulièrement (et avant de vider le cache du navigateur !).

## Schémas élec/eau

**Clique un bloc ou un câble** : ses réglages s'ouvrent aussitôt **en haut du
panneau de gauche**, encadrés en orange. Tout y est modifiable — nom, rôle,
alimentation 12 V ou 230 V, puissance, heures par jour, courant d'appel, Ah et
BMS de la batterie, rendement, longueur et diamètre.

### Longueur des câbles et tuyaux

Le champ **Longueur** est saisissable dans les deux vues, Schéma comme Plan van.
Dès que tu tapes une valeur, elle est **figée** : le plan van ne l'écrasera plus,
même si tu déplaces les composants. Recoche **« Longueur auto »** pour revenir à
la longueur calculée depuis les positions réelles dans le van (chemin à angle
droit + 30 cm de mou).

### Trop de texte sur le plan van ?

Le bouton **🏷** fait tourner trois densités d'affichage, mémorisées :

- **Compact** (par défaut) — petits textes, tout reste lisible
- **Tout** — noms et infos câbles en grand
- **Icônes** — plus aucun texte, on ne voit que le cheminement

Dans tous les cas, chaque étiquette est posée sur une pastille claire pour
qu'aucun trait ne la barre.

🔗 **Relier** puis clique 2 blocs pour créer un câble/tuyau.
Molette = zoom, glisser le fond = déplacer la vue.

Le zoom suit l'amplitude réelle du geste : un cran de molette de souris fait
~11 %, un petit glissement à deux doigts sur le trackpad fait moins de 1 %.
(Avant, le trackpad appliquait 10 % par micro-évènement et ça partait en vrille.)

Les noms des blocs passent sur deux lignes plutôt que d'être coupés, et chaque
étiquette de câble est posée sur une pastille claire, au-dessus des blocs :
plus rien n'est masqué ni barré par un trait.
