# Mémorisation : écoute et suivi par verset

## Présentation

- Vue générale : `Memorisation.tsx`, styles dans `src/web/style/memorisation.css`. Elle garde le menu de Siloto et suit la maquette du 25 décembre 2026 : vert profond et or dans les deux thèmes, bilan, outils, puis les 114 sourates en grille ou en liste.
  - La couleur d'une sourate dit son état noté. « À réviser » compte aussi les sourates mémorisées sans révision depuis trente jours, marquées d'un point doré : ce compte recoupe donc « Mémorisées ».
  - Le pourcentage (`avancement`) vient des versets maîtrisés ; sans verset renseigné, de l'état noté pour la sourate entière. Sinon, un tiret. La progression globale est le nombre de sourates mémorisées sur 114.
  - « Ajouter une sourate » note l'état d'une sourate non commencée, dans la fiche `sourate`.
  - Le filtre, l'ordre et la présentation durent jusqu'à la fermeture de Siloto et ne sont pas enregistrés.
- Espace d'une sourate : `SourateMemo.tsx`, styles dans `src/web/style/seance.css`, d'après la maquette validée le 23 décembre 2026. Il s'affiche sans aucun menu (`sourateOuverte`) et il est pensé d'abord pour la tablette.
- Le texte de Tanzil est affiché à la suite, sans aucune modification, avec la police Amiri Quran (licence SIL OFL 1.1), qui contient tous ses signes. `morceaux` coupe aux espaces seulement, pour qu'un signe de pause ne passe jamais seul à la ligne. Les essais comparent le texte affiché au fichier d'origine.
- Les lignes suivent la largeur de l'écran : ce n'est pas une reproduction des pages du Mushaf de Médine. Ces pages officielles sont dans l'onglet Lecture ; elles ne contiennent que des tracés, donc ne permettent pas de désigner un verset.

## Récitateurs

Catalogue : `src/web/audio/recitateurs.ts`. Ajouter un récitateur, c'est ajouter une entrée. Si son site est nouveau, il faut aussi l'inscrire dans `public/_headers` (`media-src` et `connect-src`).

| Récitateur | Enregistrement MP3Quran | Riwāya | Style | Sourates |
| --- | --- | --- | --- | --- |
| Mahmoud Khalil Al-Husary | 118, `mahmoud-husary/r1` | Hafs d'après Asim | Murattal | 114 |
| Ali Al-Hudhaify | 74, `ali-hudhaifi/r1` | Hafs d'après Asim | Murattal | 114 |
| Mohamed Siddiq Al-Minshawi | 112, `muhammad-minshawi/r1` | Hafs d'après Asim | Murattal | 114 |

Relevé le 22 décembre 2026 sur <https://www.mp3quran.net/api/v3/reciters> et <https://www.mp3quran.net/api/v3/ayat_timing/reads>. Le numéro 205 est Ahmad Al-Hudhaify : ce n'est pas la même personne, et il lui manque quatre sourates.

Quran Foundation : Al-Husary et Al-Minshawi sont au catalogue, pas Al-Hudhaify. Ses conditions pour développeurs limitent la conservation des contenus et interdisent leur redistribution. MP3Quran réunit les trois, sans compte : c'est la seule source utilisée.

## Droits

- MP3Quran : la page <https://www.mp3quran.net/eng/privacy> dit que les droits sont ouverts à tous et que tout visiteur ou développeur peut copier les contenus et utiliser les liens du site. L'interface pour développeurs est publique, sans clé. Aucune licence n'est publiée enregistrement par enregistrement : seule une confirmation écrite lèverait ce doute.
- Siloto écoute en direct. Aucun fichier audio ni minutage n'est copié dans le dépôt, ni gardé sur l'appareil par Siloto.
- Texte arabe : Tanzil, Uthmani 1.1, Creative Commons Attribution 3.0. Le fichier XML d'origine est compressé tel quel, avec sa notice, et son empreinte est contrôlée. Mises à jour : <https://tanzil.net/updates/>.

## Minutages

Ils viennent de la source, pour l'enregistrement lu. `lireMinutage` les refuse s'il manque un verset, s'ils se chevauchent ou si l'ordre est faux. Le lecteur les refuse aussi s'ils dépassent la durée du fichier, ou si la source ne permet pas de se déplacer dans l'enregistrement. Sans minutage, seule la sourate entière se lit, et la page le dit.

### Contrôle du 22 décembre 2026

Les enregistrements ont été comparés à leurs minutages : une limite de verset doit tomber dans une pause (son sous −30 dB pendant au moins 0,12 seconde). Aucun fichier audio n'a été gardé.

- Al-Husary : presque toutes les limites tombent dans une pause. Il en reste quatre isolées, à moins d'une seconde, dans les sourates 21, 31 et 40, et une à 5 secondes, avant le verset 152 de la sourate 37.
- Al-Minshawi : l'enregistrement a un bruit de fond, donc les pauses y ont aussi été cherchées sous −25 et −20 dB pour les 15 sourates en écart. Une seule limite reste sans pause : le même verset 152 de la sourate 37. Comme les deux récitateurs sont concernés au même endroit, l'explication probable est que les versets 151 et 152 y sont récités d'un seul souffle.
- Al-Hudhaify : 113 sourates sans aucun écart au-delà de 0,35 seconde. La sourate 9 est la seule où les minutages sont faux, et il y manque le dernier verset : `lireMinutage` la refuse, elle se lit en entier seulement. Si la source la corrige, elle fonctionnera sans changement de code.

Attention en refaisant ce contrôle : la source a corrigé les minutages d'Al-Hudhaify, mais son cache garde des copies jusqu'à 24 heures. Sans en-tête `Origin`, une ancienne version était encore servie, décalée et sans dernier verset pour 106 sourates. Il faut demander comme un navigateur, avec `-H 'Origin: https://example.org'`. Exiger chaque verset protège aussi l'application d'une telle copie.

Ce contrôle est mécanique. Il ne remplace pas une écoute humaine de chaque sourate.

## Lecteur

`src/web/audio/lecteur.ts` lit le fichier de la sourate et s'y déplace. L'ordre des versets est décidé par `pasSuivant`, sans navigateur, donc essayé à part.

- « Chaque verset » répète chaque verset avant le suivant. « Toute la plage » répète la sélection entière.
- « Continuer ensuite » lit la suite de la sourate une fois les répétitions finies.
- Sur iPhone et iPad, le volume n'appartient qu'aux boutons de l'appareil.

## Suivi

- Fiche `versetMemo` : une par verset, identifiant tiré de son rang, donc jamais comptée deux fois.
- Les états s'appellent « Maîtrisé », « En apprentissage » et « À revoir » dans cet espace. Leurs valeurs enregistrées n'ont pas changé : `memorise`, `enCours`, `aReviser`.
- Toucher un verset ouvre une réglette. Y choisir un état prépare un choix. Seul « Enregistrer la progression » l'écrit. L'écoute et la sélection n'écrivent que `reglageMemo`.
- L'ancien suivi (`sourate`) n'est ni modifié ni converti d'office. Une sourate notée « Mémorisée » compte entière tant qu'aucun de ses versets n'est renseigné. La page propose de reprendre son état verset par verset, et rien n'est écrit avant confirmation. Le jour d'apprentissage reste alors inconnu.
- `reglageMemo` garde le récitateur, la répétition, la dernière sélection, le volume et l'ancien objectif, conservé mais plus affiché. Il suit les copies chiffrées, comme le reste.
- Une version de Siloto plus ancienne refuse une copie contenant ces nouvelles fiches, sans rien modifier : mettre à jour tous les appareils d'abord.
