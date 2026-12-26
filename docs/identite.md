# Identité visuelle

L'idée de départ : un silo vu en coupe, les strates d'une vie rangées au même endroit. Elle donne la palette des espaces et l'icône d'installation.

L'accueil et le menu suivent la maquette 2, validée le 22 décembre 2026 : un chemin entre les collines, un soleil bas, la silhouette d'une mosquée et un dôme doré pour logo.

Les valeurs sont dans `src/web/style/jetons.css`. Aucun autre fichier ne devrait introduire une nouvelle couleur d'interface.

## Couleurs communes

| Rôle | Jeton | Clair | Sombre |
| --- | --- | --- | --- |
| Fond de page | `--fond` | `#e9eee9` brume | `#0f1613` nuit verte |
| Surface | `--carte` | `#fbfcfa` | `#1a2521` |
| Surface en relief, champs | `--relief` | `#ffffff` | `#22302a` |
| Surface creusée | `--creux` | `#eef2ed` | `#131c18` |
| Texte | `--encre` | `#14231e` | `#ebf1ea` |
| Texte secondaire | `--discret` | `#51615a` | `#a3b4aa` |
| Action principale | `--action` | `#1d4a3e` sapin | `#efbd61` blé |
| Attention | `--alerte` | `#97400f` | `#ffb581` |
| Accents | `--ble`, `--argile` | `#e5ab43`, `#d2643f` | `#efbd61`, `#ef8a63` |

## Accueil et navigation

L'accueil porte quatre choses, dans cet ordre : le jour, les prières, le programme, les accès rapides (Religion, Sport, Finances, Salat). Aucun autre bloc ne s'y ajoute.
Le nom Siloto et son dôme restent dans la barre latérale ; en haut de l'accueil, les dates partagent la première ligne avec le menu et la cloche.

- Sapin profond et or dans les deux thèmes, un peu plus lumineux en clair : `--scene`, `--scene-2`, `--scene-bas`, `--or`, `--creme`, `--sauge`, `--liseret`.
- Icônes en contour, trait de 1,6, toujours or, sans fond ni relief. Cartes translucides (`.verriere`), liseré discret.
- Le paysage suit le moment de la journée. Il est calé sous les dates : le soleil n'est jamais sous un texte ni sous une carte.
- La cloche n'a de point que s'il y a vraiment quelque chose à lire.
- Téléphone et tablette : barre du bas (`BARRE`) et menu général depuis l'en-tête. Grand écran : le menu général reste ouvert à gauche et remplace la barre.
- Ordre du menu : Accueil, Salat ; Pilotage (Bilans, Projets) ; Vie personnelle (Famille, Sport) ; Ressources (Religion, Finances) ; Organisation (Planning) ; Réglages. La recherche n'est pas une rubrique : elle s'ouvre par la loupe, dans l'en-tête et en haut du menu. La corbeille est dans les Réglages.
- L'en-tête prend la couleur de l'espace (`--bandeau`). La barre du bas et le menu restent sapin et or partout.

## Tablette, téléphone, ordinateur

Une seule application, une seule identité, trois mises en page. Chaque module se valide d'abord sur tablette, puis sur téléphone, puis sur ordinateur.

- Tablette, support de référence : cartes côte à côte dès que la largeur le permet, ni serrées ni étirées.
- Téléphone : une ou deux colonnes selon la largeur réelle, commandes au pouce, 44 pixels au moins. Aucune fonction ne disparaît.
- Téléphone, sans défiler : sur l'accueil, le bloc Salat est resserré pour que le programme du jour commence au-dessus de la barre ; dans « Tous vos espaces », les six cartes sont carrées, sur deux colonnes (un peu moins hautes si l'écran est court), et les noms de groupes ne sont lus que par les lecteurs d'écran. Dès 600 pixels, la mise en page de la tablette reste inchangée.
- Haut des pages sur téléphone (moins de 620 pixels) : une ligne pour le titre, sans phrase d'introduction dans Finances (vue du mois), Religion, Sport et Famille. Finances met le mois à côté du titre et l'ajout à côté du solde ; Religion se réduit au nom de la rubrique, dans un bouton qui ouvre la liste des six ; Sport nomme ses rubriques en un mot ; Famille ajoute un moment par un bouton rond. Le nom complet de chaque commande reste lu.
- Glissement sur téléphone (`panneaux.tsx`) : Finances (vue du mois), Mes cours et Révisions quand le livre de cours est présent, Sport (vue d'ensemble) et Famille montrent un bloc par écran, que l'on fait glisser comme les projets, avec le bord du suivant et la place. La page ne défile pas ; un bloc trop long défile chez lui, avec un fondu en bas. Au retour, on retrouve le bloc regardé. Sur un écran très court, la page défile un peu plutôt que d'écraser le bloc.
- Sport, Poids et Statistiques : toute la page tient à l'écran sur les trois supports, sans défiler ni glisser. L'historique et les cases montrent ce qui entre en entier, le reste vient avec deux flèches (`feuillets.tsx`). Distance et poids partagent une place, sauf sur un écran haut (950 pixels) où les deux graphiques se voient. Sur un écran très court (téléphone couché, 320 × 640), la page défile un peu.
- Religion sur téléphone (moins de 620 pixels) : les six rubriques tiennent à l'écran (`religion-telephone.css`). Signets, sourates, fiches, cartes et livres montrent ce qui entre en entier, le reste vient avec deux flèches. Ce qui sert de temps en temps a sa fenêtre : les options de Mémorisation (recherche, tri, affichage, ajout, légende), les rappels de jeûne et l'historique. Les catégories de Ma bibliothèque sont dans un menu. « Annuler » passe un instant sur la barre du haut. Sur un écran très court, la page défile un peu.
- Mes projets sur téléphone (moins de 620 pixels) : un projet par écran, que l'on fait glisser, avec le bord du suivant et la place (« 1 sur 4 »). Deux lignes au-dessus : le titre avec « ⋯ » et « + », puis En cours, À venir, Terminés. « ⋯ » contient Réorganiser, l'ordre d'affichage et les archives. L'image cède sa place d'abord ; une longue liste d'étapes défile dans la carte, ouverte à la première étape à faire. « Mes prochains projets » ne s'y répète pas : ils sont sous À venir, avec leur date.
- Ordinateur : plusieurs colonnes, largeur plafonnée pour que les cartes ne s'étirent pas.
- Jamais de simple mise à l'échelle : colonnes, espacements, tailles et ordre s'adaptent. Aucun débordement, mot coupé ni défilement horizontal inutile.
- Largeurs d'essai : 768, 800, 1024 et 1280 (tablette), 360 et 430 (téléphone), 1366 (portable), 1920 (grand écran). Un essai dans un navigateur est une simulation : le dire, et ne jamais le présenter comme un essai sur un vrai appareil.
- Les pages déjà validées se reprennent seulement là où elles ne respectent pas cette règle. Finances est le premier module passé en revue.

## Salat

Trois parties : la prochaine prière, les cinq du jour, puis les trois derniers jours en petit (`salat.css`).

- Une pastille par prière : « À venir », « Accomplie », ou « Noter » quand l'heure est passée ou inconnue. Un appui suffit, un second efface. Jamais « À faire » ni « Manquée ».
- L'icône mosquée, à gauche, valide la prière et note le lieu en un appui. Elle est neutre au repos, or et remplie quand le lieu est noté.
- Une mini-carte dit la date et le nombre de prières accomplies, faites ou rattrapées. Un jour sans note dit « Non renseigné », jamais 0/5.
- L'historique s'ouvre en lecture. « Corriger » y donne aussi « Rattrapée », sans rien proposer de lui-même.

## Jeûnes

D'après la maquette validée le 23 décembre 2026 (`jeunes.css`), dans les couleurs communes à Religion.

- Statistiques, calendrier et bouton d'un côté ; rappels et historique de l'autre dès 760 pixels, repliables en dessous.
- Seul un jeûne enregistré a une couleur. Un jour ou un mois sans jeûne n'est jamais « manqué » ni « 0 jour ».

## Une teinte par espace

La couleur dit où l'on est. L'attribut `data-m` la pose sur une page, une carte ou une ligne, y compris hors de l'espace : une échéance de finances reste émeraude dans le calendrier.

| Espace | `--m` en clair | `--m` en sombre | Présentation |
| --- | --- | --- | --- |
| Salat | `#1f5c3f` | `#e6c27a` | Vert profond et or, dans la page comme ailleurs |
| Religion | `#0f5f68` | `#72cbd0` | Vert profond et or dans les deux thèmes, sur toutes les parties (`style/religion.css`) : même en-tête illustré, mêmes onglets, mêmes cartes. Le lecteur du Coran et celui des livres gardent leurs propres papiers |
| Finances | `#0f6b45` | `#8fd8a8` | Tout sur ivoire, d'après la maquette du 24 décembre 2026 : revenus, dépenses et solde du mois, tous les budgets, répartition, épargne, prêts, puis le solde disponible. Échéances et opérations ont leurs propres pages. Dans la page, vert pour les revenus, rouge doux pour les dépenses, or pour l'épargne, bleu pétrole pour les prêts (jetons `--f-*`) |
| Sport | `#2a731b` | `#b2e36f` | Vert vif et accents lumineux dans les deux thèmes (`style/sport.css`) : total des vélos en vert, échéance d'entretien en or, sans barre |
| Famille | `#8a3f6b` | `#e3a3c6` | Vieux rose sur prune sombre dans les deux thèmes (`style/famille.css`), or discret, d'après la maquette du 24 décembre 2026 |
| Projets | `#a23f3d` | `#f5a99f` | Brun rosé, corail et champagne dans les deux thèmes (`style/projets.css`) : une grande carte par projet, avec photo ou illustration, étapes et avancement, puis une page par projet pour la gestion |
| Calendrier | `#3c5a1f` | `#c3d08a` | Vert forêt et or dans les deux thèmes (`style/planning.css`), le mois et le jour côte à côte |
| Bilans | `#3e4c93` | `#b1bcf5` | Indigo de nuit et or discret dans les deux thèmes (`style/bilans.css`) : la période, un panneau par thème, puis les graphiques |

- `--m` : textes, icônes et boutons actifs. `--m-doux` : fonds légers.
- `--m-fond` et `--m-fond-2` : grands aplats, avec du texte blanc. `--m-eclat` : accents posés sur ces aplats.
- `--serie-1`, `--serie-2`, `--serie-3` : graphiques à plusieurs séries, vérifiés pour les principaux daltonismes.

Les paires de texte ont un contraste d'au moins 4,5. À vérifier de nouveau si une valeur change.

## Caractères et icônes

- Titres et chiffres : Bricolage Grotesque. Textes : Figtree. Arabe et nom « Siloto » : Amiri. Toutes sous licence OFL et fournies avec l'application.
- Icônes : Lucide (licence ISC), à travers `src/web/icones.tsx` seulement. Le dôme, la cible, le foyer et les barres y sont tracés sur la même grille.

## Surfaces

- `.carte` pour l'ordinaire, `.creuse` pour le secondaire, `.teinte` pour attirer doucement, `.profonde` pour une seule information forte.
- `Entete plein` pour un espace qui s'ouvre sur un chiffre ou un ciel ; `Entete` simple pour un espace où l'on range.
- Le dessin d'un en-tête et le paysage sont décoratifs. Ils ne représentent jamais une donnée.
- Une donnée absente n'a pas de barre, pas de zéro et pas de couleur : un simple trait ou « Non renseigné ».

## Plis et fenêtres

- `Pli` et `Groupe` (`src/web/pli.tsx`) rangent les parties secondaires d'une page longue. L'essentiel reste visible, l'en-tête replié dit déjà l'état, un pli n'en contient jamais un autre, et replier ne perd aucune saisie. `#/reglages/copie` ouvre directement un pli.
- Dans une fenêtre (`Boite`), le contenu défile seul : le titre reste en haut, `.actions` en dernier reste en bas. La fenêtre se range au-dessus du clavier du téléphone. Une page ordinaire n'a pas de commandes fixes.

## Mouvement

Arrivée courte des blocs, feuilles qui montent sur téléphone, anneaux qui se remplissent. Tout s'arrête si l'appareil demande moins d'animations.
