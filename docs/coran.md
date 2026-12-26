# Texte du Coran dans Siloto

## Règle

Le texte n'est jamais généré, recopié, corrigé ni retouché. Siloto affiche les pages officielles, telles quelles. Aucun écran ne permet de les modifier. Une nouvelle source demande l'accord de la personne propriétaire du projet.

## Source retenue

| | |
|---|---|
| Organisme | Complexe du Roi Fahd pour l'impression du Noble Coran, Médine |
| Édition | Mushaf de Médine, 1441 H, 604 pages |
| Riwāya | Hafs d'après Asim |
| Page officielle | <https://qurancomplex.gov.sa/mushaf-printing> |
| Archive | `1441-mushaf-hafs-ai.zip`, 443 825 492 octets, importée le 22 décembre 2026 |
| SHA-256 publié par le Complexe, et constaté | `c2fa8d93a7c4f689b58eb32756e1ae56cd1b7ce4826f63e09723be8b092224fb` |

Droits, d'après la rubrique « حقوق الاستخدام » de la page officielle : usage gratuit pour les particuliers, les organismes, l'impression, la publication, les sites et les logiciels, dans le royaume et ailleurs. L'impression en Arabie saoudite et l'importation pour la vente y sont réglementées. La page ne dit rien de la modification ni de la redistribution des fichiers : une confirmation écrite du Complexe resterait la garantie la plus sûre.

## Texte verset par verset

La page Mémorisation désigne chaque verset, pour l’écoute et le suivi, ce que les pages dessinées ne permettent pas. Avec l'accord de la personne propriétaire du projet, le 22 décembre 2026, elle utilise le texte de Tanzil (Uthmani 1.1), copié tel quel dans `public/coran/textes`. L'onglet Lecture ne l'utilise pas. Détails et licence : `docs/memorisation.md`.

## Conversion

Les fichiers officiels (`.ai`, un par page) sont des PDF qui ne contiennent que des tracés. `scripts/coran/convertir.py` recopie chaque coordonnée exactement, en calcul décimal, dans un fichier SVG. Rien n'est arrondi ni simplifié. Tout élément imprévu arrête la conversion. La page 7 contient des éléments que le fichier officiel masque lui-même : ils sont écartés.

`scripts/coran/comparer.py` dessine ensuite la page officielle et la page convertie avec deux moteurs différents (MuPDF et resvg), puis compare chaque point. Résultat du 22 décembre 2026, sur 604 pages : aucun point au-dessus du seuil de 90 sur 255, plus grand écart 66, dû au lissage des contours.

`scripts/coran/emballer.py` compresse les fichiers et inscrit leurs empreintes.

```
python -I scripts/coran/convertir.py <dossier des .ai> <dossier .svg>
python -I scripts/coran/comparer.py <dossier des .ai> <dossier .svg>
python -I scripts/coran/emballer.py <dossier .svg> <dossier des traductions> . <quran-uthmani.xml>
```

## Pagination

`src/partage/mushaf.ts` donne le premier verset de chaque page. La table vient du texte Uthmanic Hafs v3.0 du Complexe, lu dans une copie tierce, et concorde avec un second jeu de données établi sur l'édition 1441 H. Elle a été contrôlée sur les pages officielles : le nombre de médaillons de versets et de bandeaux de sourates correspond sur les 604 pages, soit 6 236 versets. Elle diffère de l'ancienne édition sur 25 pages.

## Dans l'application

- `public/coran/` contient les pages et les traductions, à part du code. `src/web/coran/empreintes.json` contient leurs empreintes SHA-256.
- `tests/coran.test.ts` compare tous les fichiers à leurs empreintes, donc avant chaque publication.
- `src/web/coran/pages.ts` refait ce contrôle à chaque ouverture. Un fichier différent n'est pas affiché.
- Les pages ne sont pas téléchargées d'avance avec l'application. Chaque page ouverte reste sur l'appareil, avec ses deux voisines. Un bouton, dans le lecteur et dans les Réglages, permet de tout garder, traductions et texte de la mémorisation compris.
- À l'affichage, seules les marges blanches de la feuille sont écartées. Le papier, l'encre et le cadre changent de teinte en bloc, jamais lettre par lettre.
- L'agrandissement porte sur la page entière : les lignes et la pagination ne bougent pas.

## Progression

- Page consultée : affichée deux secondes. Elle est enregistrée, sans rien demander.
- Page parcourue : affichée dix secondes, écran visible et sans fenêtre par-dessus. Elle peut être confirmée.
- Page lue : seulement si la personne la confirme. Elle seule compte dans le programme du jour et les bilans.

En quittant le lecteur, une seule question porte sur toutes les pages parcourues sans réponse. « Plus tard » laisse la question dans l'onglet, jusqu'au lendemain. `lue: false` est une réponse, un champ absent n'en est pas une.

La reprise se fait à la dernière page confirmée (`pageReprise`). Naviguer, chercher ou quitter ne la déplace jamais : seul `repondre` écrit `page` et `pageLe` dans `reglageCoran`. Les premières versions y notaient la dernière page ouverte : la valeur n'est donc retenue que si cette page est confirmée. Sans page confirmée, la reprise se fait au dernier repère noté, sinon à la page 1.

Une fiche `pageCoran` par page et par jour rend le double compte impossible. La page Lecture montre la reprise, les pages à confirmer et les signets. Les objectifs, l'historique et la saisie à la main en ont été retirés le 26 décembre 2026, à la demande de la personne propriétaire. Leurs données restent enregistrées et dans les copies. Un ancien repère noté sert encore de départ tant qu'aucune page n'est confirmée.

Le programme du jour retient la plus grande des deux mesures, lecteur ou repères notés, sans les additionner.

À la reprise d'une copie, une page vue le même jour sur deux appareils est réunie champ par champ : la rouvrir d'un côté n'efface pas la confirmation de l'autre.

## Traductions françaises

QuranEnc.com : Rachid Maach 1.0.6 et Muhammad Hamidullah 1.0.5, importées le 22 décembre 2026. Conditions : aucune modification, source et version citées, remarques transmises à QuranEnc.com, mise à jour vers la dernière version, aucune publicité inappropriée. Pour mettre à jour : télécharger `https://quranenc.com/api/v1/translation/sura/<clé>/<sourate>`, relancer `emballer.py`, puis changer la version dans `src/web/coran/sources.ts`.

## Tajwid

Absent, faute de source réunissant des droits clairs et une vérification identifiable. Les polices colorées du Complexe portent la mention « publishing not permitted without prior permission ».
