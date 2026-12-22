# Mémorisation : écoute et suivi par verset

Présentation : maquette 3, validée le 22 décembre 2026. Styles dans `src/web/style/memorisation.css`.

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

Ils viennent de la source, pour l'enregistrement lu. `lireMinutage` les refuse s'il manque un verset, s'ils se chevauchent ou si l'ordre est faux. Le lecteur les refuse aussi s'ils dépassent la durée du fichier, ou si la source ne permet pas de se déplacer dans l'enregistrement. Rien n'est estimé : sans minutage, seule la sourate entière se lit, et la page le dit.

## Lecteur

`src/web/audio/lecteur.ts` lit le fichier de la sourate et s'y déplace. L'ordre des versets est décidé par `pasSuivant`, sans navigateur, donc essayé à part.

- « Chaque verset » répète chaque verset avant le suivant. « Toute la plage » répète la sélection entière.
- « Continuer ensuite » lit la suite de la sourate une fois les répétitions finies.
- Sur iPhone et iPad, le volume n'appartient qu'aux boutons de l'appareil.

## Suivi

- Fiche `versetMemo` : une par verset, identifiant tiré de son rang, donc jamais comptée deux fois.
- Cocher ou changer un état prépare un choix. Seul « Enregistrer la progression » l'écrit. L'écoute et la sélection n'écrivent que `reglageMemo`.
- L'ancien suivi (`sourate`) n'est ni modifié ni converti d'office. Une sourate notée « Mémorisée » compte entière tant qu'aucun de ses versets n'est renseigné. La page propose de reprendre son état verset par verset, et rien n'est écrit avant confirmation. Le jour d'apprentissage reste alors inconnu.
- `reglageMemo` garde le récitateur, la répétition, la dernière sélection, le volume et l'objectif. Il suit les copies chiffrées, comme le reste.
- Une version de Siloto plus ancienne refuse une copie contenant ces nouvelles fiches, sans rien modifier : mettre à jour tous les appareils d'abord.
