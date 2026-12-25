# Architecture

| Dossier | Rôle |
| --- | --- |
| `src/partage` | Types de fiches et format des échanges, communs à l'interface et à l'API |
| `src/api` | API Hono. `worker.ts` pour Cloudflare, `serveur-node.ts` pour un serveur ordinaire |
| `src/web` | Interface React, copie locale (IndexedDB) et synchronisation |
| `drizzle` | Migrations de la base, dans l'ordre |

## Trois versions, un seul code

| Construction | Données | Accès |
| --- | --- | --- |
| `build:sans-compte`, publiée | Sur l'appareil | Libre |
| `build:protegee` | Sur l'appareil, chiffrées, et synchronisées par un compte qui ne peut pas les lire | Mot de passe, une fois par appareil |
| `build`, en réserve | Sur un serveur, synchronisées | Connexion |

`src/web/mode.ts` dit laquelle est construite. La version protégée reprend les écrans de la version sans compte. Le chiffrement se place sous Dexie (`verrou/chiffrement.ts`) : les modules lisent et écrivent sans le savoir. Il est fait en JavaScript, car une transaction IndexedDB se referme pendant l'attente du chiffrement du navigateur.

La page de connexion est construite à part dans `dist-protegee/connexion`. La porte utilise D1 et du SQL simple : D1 n'a pas de transaction interactive, chaque opération sensible est donc un `batch`, où tout passe ou rien.

## Une seule table de fiches

Toutes les données personnelles sont des fiches : un type, des champs en JSON, une version par champ. Chaque type a un schéma strict dans `types-fiches.ts`, vérifié à la saisie par le serveur. Un nouveau module ajoute donc un schéma et des écrans, sans refaire la synchronisation, la corbeille, l'export ou la sauvegarde.

Contrepartie : PostgreSQL ne vérifie pas lui-même le contenu des champs. Un module qui aura besoin de calculs lourds ou de contraintes fortes, comme les finances, pourra recevoir des index ou une table dédiée.

## Synchronisation de la version avec comptes

1. Une saisie est d'abord écrite dans une file sur l'appareil, puis envoyée. L'écran affiche la dernière version connue du serveur, plus la file.
2. Chaque saisie porte un identifiant unique. Renvoyée après une coupure, elle n'est appliquée qu'une fois.
3. Une seule saisie par fiche part dans un même envoi, car la suivante doit s'appuyer sur la version que la première vient de créer.
4. Deux champs différents d'une même fiche fusionnent. Si le même champ a changé des deux côtés, les deux valeurs sont gardées et la personne choisit.
5. Une saisie refusée par le serveur reste visible dans « À vérifier ».
6. Après une restauration, l'« époque » du serveur change. Les appareils relisent alors tout, sans perdre leurs saisies en attente.

Le compteur `etat_synchro.rev` sert de verrou : les écritures passent une par une. C'est volontaire, l'application n'a qu'une seule personne.

## Synchronisation de la version protégée

`src/web/compte` sur l'appareil, `src/api/porte/coffre.ts` en ligne. Le serveur ne peut rien lire : c'est donc l'appareil qui réunit les versions.

1. Une saisie est écrite dans la base de l'appareil, et `marquer` la note dans la table `synchro` dans la même transaction. Tout code qui écrit une fiche, un livre ou un document doit appeler `marquer`. Sans réseau, la note attend.
2. `synchroniserCompte` passe à l'ouverture, au retour dans Siloto, au retour du réseau, après chaque saisie et toutes les vingt secondes tant que Siloto est affiché. Un seul passage à la fois, même avec plusieurs onglets.
3. Chaque élément part chiffré, avec le numéro de la version dont il vient. Le serveur le refuse si une autre version est arrivée entre-temps : l'appareil la reçoit, réunit les deux, puis renvoie.
4. `reunir` compare trois versions, champ par champ : celle d'ici, celle de l'autre appareil et la dernière commune (`base`). Un champ changé d'un seul côté est repris. Changé des deux côtés, le plus récent s'affiche et les deux valeurs restent dans « À vérifier », sur l'appareil qui a constaté la différence, jusqu'au choix de la personne. Pour un réglage ou une position de lecture, la plus récente suffit.
5. Une fiche modifiée d'un côté et mise à la corbeille de l'autre est gardée. Une fiche effacée laisse une trace vide, qui prévient les autres appareils.
6. Un appareil déjà rempli avant d'être relié envoie tout ce qu'il a. Rien n'est remplacé : les fiches des deux appareils se retrouvent ensemble. Deux saisies de la même chose, faites à part, donnent donc deux fiches, sauf quand l'identifiant vient de la date, de l'échéance ou du fichier.
7. Les livres et documents voyagent en morceaux de 750 000 octets, après les fiches. L'annonce part une fois tous les morceaux arrivés.
8. Si la base en ligne revient en arrière, les appareils s'en aperçoivent et renvoient tout.
9. Un appareil qui reçoit une fiche d'une version plus récente de Siloto s'arrête et demande la mise à jour, sans rien effacer.

Limites, liées à l'offre gratuite : 200 Mo par compte (`coffre.ts`), refusés avec un message clair sans arrêter les fiches. La base entière est limitée par Cloudflare à 500 Mo, 5 millions de lignes lues et 100 000 écrites par jour (source : [limites de D1](https://developers.cloudflare.com/d1/platform/pricing/)). Au-delà, les demandes échouent jusqu'au lendemain et les saisies attendent sur l'appareil ; rien n'est facturé.

Essais : `tests/compte.test.ts` utilise la vraie porte et une base D1 locale, avec plusieurs appareils. `e2e/protegee.spec.ts` le fait dans de vrais navigateurs.

## Règles de contenu

- Un champ vide vaut « non renseigné ». Il n'est jamais remplacé par zéro.
- Une suppression passe par la corbeille (dans les Réglages, `ecrans/Corbeille.tsx`) pendant 30 jours. Ensuite, le contenu est effacé et seule une trace vide reste, pour prévenir les autres appareils.

## Salat et sport

- Horaires : bibliothèque `adhan`, contrôlée dans `tests/salat.test.ts` contre des calendriers français publiés. En été, la règle par défaut est la part de nuit selon l'angle, celle qui correspond à ces calendriers. Aucune méthode n'est présélectionnée.
- Suivi des prières : une fiche par jour, dont l'identifiant est tiré de la date. Deux appareils ne créent donc pas deux fiches pour un même jour.
- À la mosquée : un champ facultatif par prière, `fajrMosquee` par exemple. `validation` si l'icône a aussi validé la prière, `lieu` si elle était déjà notée : c'est ce qui décide de l'effet du retrait. Les fiches plus anciennes n'ont pas ce champ et ne sont pas modifiées. Sans prière notée, le lieu est ignoré.
- Sport : distances en mètres, durées en secondes, coûts en centimes, toujours entiers. Les règles de calcul sont dans `src/partage/sport.ts`, sans accès à l'écran ni à la base ; rien de calculé n'est enregistré (kilométrage, échéance, kilos perdus, totaux).
- L'accueil de Sport suit la maquette validée : les mêmes blocs, dans le même ordre, et trois activités récentes. L'ensemble des activités, ses filtres et leur menu sont sur une page à part (`#/sport/activites`).
- Import GPX et FIT : `lireSorties` lit sans rien écrire, le récapitulatif demande ce qui manque, puis `enregistrerSorties` écrit tout dans une seule transaction. La date vient toujours du fichier. Un « cycling » sans précision ne dit pas quel vélo : la personne choisit. Un fichier FIT est lu par `fit-file-parser` (licence MIT), chargé seulement à l'import.
- Doublon certain (même empreinte de fichier, ou même départ à une minute près) : jamais importé. Doublon probable (même jour, distance et durée voisines) : décoché, et la personne décide.
- Le fichier d'origine est gardé, compressé, dans la table `livres` sous l'identifiant de l'activité : il suit donc les copies et la synchronisation chiffrée. 25 Mo en tout ; au-delà, la sortie est notée sans son fichier. La version avec comptes serveur (`npm run build`) ne le garde pas.
- Vélo : `departM` plus chaque sortie liée. `genre` manque aux vélos plus anciens : ils sont proposés pour les deux types de vélo, jamais choisis d'office.
- Entretien suivi (`planEntretien`) : échéance = kilométrage du dernier `entretien` lié, plus l'intervalle. Dépassée, elle le reste tant que rien n'est noté. Le kilométrage écrit sur un entretien ne change jamais après coup.
- Poids : une fiche `mesure` par pesée, avec un identifiant tiré au hasard et `noteLe`. Le poids actuel est celui de la dernière date. Une ancienne fiche qui porte aussi un sommeil ou des mensurations ne perd que son poids quand la pesée est supprimée.

## Modules qui réunissent les autres

- `src/partage/agenda.ts` calcule les dates de tous les modules pour le calendrier et l'accueil, et écrit les fichiers `.ics`. Rien n'est recopié : une échéance reste dans son module.
- `src/partage/planning.ts` range ces dates par catégorie et ajoute les rappels datés de Religion et de Famille. Les échéances d'un même jour y sont réunies à l'affichage seulement, versements et paiements à part ; un montant absent est signalé, jamais compté pour zéro. Un événement se modifie dans le Planning, tout le reste dans son module d'origine. Les événements quotidiens restent hors des listes à venir et se voient en touchant une date.
- Famille n'a pas d'agenda à part. Un moment et un rappel de prise de nouvelles sont des fiches `evenement`, celles du Planning (`contact` pour un rappel, `procheIds` pour les personnes, `tousLes` pour l'intervalle, `reports` pour une date déplacée, `pause` pour un rappel désactivé). Une date faite est une fiche `suivi`, comme sur l'accueil. `src/partage/famille.ts` en tire ce qui s'affiche, et les mêmes boîtes (`ecrans/famille/boites.tsx`) servent dans Famille et dans le Planning.
- Un contact fait depuis un rappel crée une fiche `echange` dont l'identifiant vient du rappel et de la date prévue : jamais deux pour une même date, même notée sur deux appareils. `src/web/famille.ts` est le seul endroit qui l'écrit.
- Notifications de Famille (`rappels-famille.tsx`) : quand Siloto est ouvert, une fois par rappel et par appareil. L'interrupteur vaut pour l'appareil. Siloto fermé, voir « Rappels Siloto fermé » ; dans la version sans compte, seul l'agenda du téléphone prend le relais.
- Projets : `src/partage/projets.ts` calcule l'avancement à partir des étapes cochées, rien n'en est enregistré. Un projet sans étape n'a pas de pourcentage. Projets et étapes gardent la place donnée par la personne (`rang`) : aucun classement automatique, seulement une vue « Par priorité » qu'elle demande. Les échéances sont lues par le Planning et l'accueil, sans copie ; un projet archivé en sort. Le budget appartient au projet (`budgetSuivi`, `budgetCentimes`, `budgetHistorique`) et vit sans Finances ; désactivé, son montant est gardé. L'épargne (`coffreId`) et les dépenses (`mouvementIds`) sont des références facultatives vers Finances, jamais recopiées. `comptes` donne quatre montants distincts : budget, épargné, dépensé, et reste à financer, soit le budget moins les dépenses moins l'épargne encore disponible. Un retrait noté dans Finances fait baisser l'épargne : une dépense payée avec elle compte donc une fois. Une opération ne se relie qu'à un projet. Supprimer un projet ou un lien ne touche jamais Finances, et `#/finances/epargne/<id>` ouvre une épargne. Les véhicules et scénarios (`optionProjet`) sont des estimations hors de Finances, et un prix manquant n'est jamais compté comme zéro.
- Photos des projets : réduites sur l'appareil à 1 600 pixels, sans leurs informations d'origine, puis gardées dans la table `livres` sous l'identifiant d'une fiche `photoProjet`. Elles suivent les livres dans la copie et la synchronisation. Une photo ne change jamais : la remplacer crée une autre fiche et met la précédente à la corbeille. L'ancienne version avec serveur n'en garde pas.
- Projets proposés : `#/projets/propositions/<données>` montre des projets écrits dans l'adresse, du texte seulement. L'adresse après `#` n'est jamais envoyée à un serveur, et rien n'est enregistré sans l'accord de la personne.
- `src/partage/recherche.ts` dit ce qui se cherche pour chaque type. Un nouveau type y ajoute une ligne.
- `src/partage/bilans.ts` compte ce qui a été noté. `null` veut dire que rien n'a été noté, et chaque chiffre partiel dit ce qui lui manque.
- `src/web/formulaire.tsx` fabrique les formulaires simples à partir d'une liste de champs.
- Les fiches uniques par jour (jeûne, pointage, compteur, et les mesures d'avant le 24 décembre 2026) ont un identifiant tiré de la date. Elles se vident, elles ne se suppriment pas.

## Programme du jour

`src/partage/programme.ts` réunit ce qui est prévu un jour donné : événements ponctuels ou répétés, habitudes quotidiennes, tâches, étapes, paiements et dates. Rien n'y est ajouté d'office.

- Un événement peut porter une quantité, une unité, un sport et un objectif lié. Ces champs sont facultatifs : les événements plus anciens restent valables.
- Sport (km, minutes, heures, séances) et lecture (versets, pages) : l'avancée se déduit des activités, des pages confirmées et des repères déjà notés. Elle n'est jamais enregistrée une seconde fois.
- Une activité ne remplit qu'une séance prévue. Une lecture se mesure entre deux repères ; sans repère d'avant, la quantité lue reste inconnue.
- Le reste se note à la main dans une fiche `suivi`, une par événement et par jour. Habitudes, tâches et étapes gardent leur propre coche.
- Un ancien objectif lié (`objectifId`) n'est plus affiché ni proposé. La valeur reste dans la fiche, même après une modification.

## Jeûnes

`src/partage/jeunes.ts` compte les jeûnes volontaires et décide des suggestions du soir.

- Une fiche `jeune` par jour. L'écran n'écrit que « volontaire ». Les notes « ramadan » et « rattrapage » de la première version restent en base et dans les bilans ; l'écran les montre sans les compter, les remplacer ni les retirer.
- `reglageJeune` garde les deux rappels, leurs heures et la suspension. Sans réglage, aucun rappel n'est actif.
- `src/web/rappels-jeune.tsx` veille tant que Siloto est ouvert et propose une fois par soir, de l'heure choisie à minuit. La marque du soir est dans `meta`, propre à l'appareil.
- `rappelJeune` : un rappel pour un jour choisi, la veille au soir, une fiche par jour. Supprimer vide l'heure. Il ne lit ni n'écrit `reglageJeune`, et la suspension ne le concerne pas. S'il vise le même lendemain qu'un rappel habituel, lui seul paraît ce soir-là. Un jour passé quitte la liste, sans rien écrire dans le carnet.
- La suggestion paraît aussi dans la cloche de l'accueil et dans l'onglet. Pour un rappel Siloto fermé, `fichierIcs` écrit des événements hebdomadaires pour l'agenda du téléphone.
- `public/rappels-sw.js` est ajouté au service worker : toucher la notification ouvre l'onglet.

## Rappels Siloto fermé

Version protégée seulement. Un site ne peut pas programmer une notification : c'est le serveur qui réveille l'appareil, par le service de notification de son navigateur.

- `src/partage/rappels.ts` calcule les rappels des soixante prochains jours : Famille, Planning et jeûnes, seulement ceux que la personne a choisis. Au-delà de deux mois sans ouvrir Siloto sur aucun appareil, plus rien ne part.
- `src/web/rappels-fermes.ts` chiffre leur texte et envoie la liste après chaque synchronisation réussie, si elle a changé et si au moins un appareil du compte est abonné. N'importe quel appareil met donc à jour ce que recevront les autres.
- `src/api/porte/rappels.ts` est réveillé chaque minute : il efface les rappels dont l'heure est arrivée, puis les envoie, quatre au plus par minute. Un envoi raté n'est pas recommencé. `pousser.ts` suit les normes RFC 8291 et 8292, sans bibliothèque.
- `public/rappels-sw.js` ouvre le texte avec la clé des rappels, rangée hors de la base chiffrée (`rappels-cle.ts`), et montre toujours quelque chose : sans clé, « Vous avez un rappel ».
- Siloto ouvert sur un appareil abonné laisse trois minutes au serveur avant de montrer lui-même un rappel. Les deux notent ce qu'ils ont montré : rien n'arrive deux fois, et rien ne se perd sans réseau.
- L'heure est celle de l'appareil qui a envoyé la liste.

## Interface

- `src/web/style` : jetons, éléments, ossature, composants, accueil, puis ce qui n'appartient qu'à un espace. Voir `docs/identite.md`.
- `src/web/modules.ts` : la liste des espaces, leur icône et leur teinte. `src/web/decor.tsx` : logo, paysage, en-têtes et états vides. `src/web/graphiques.tsx` : tous les graphiques, sans bibliothèque.

## Rubriques retirées

Objectifs, Idées, Documents, Noter vite, Vue d'ensemble et Corps n'ont plus de page. Aucune donnée n'est effacée et aucun schéma n'a changé : les anciennes copies restent valables.

| Fiches | Ce qu'elles deviennent |
| --- | --- |
| `habitude`, `pointage` | Toujours utilisées par l'accueil et les bilans. Le Planning montre la semaine en cours ; elles se gèrent sur `#/calendrier/habitudes` (`Habitudes.tsx`) |
| `objectif`, `avancee`, leurs `etape` | Archivés : ni planning, ni programme, ni recherche |
| `idee` | Archivées. Seul leur nombre reste dans les bilans d'une période qui en contient |
| `document` et `fichiers` | Archivés. L'échéance reste une date du planning et de la cloche, sans lien vers le document |
| `mesure` | Le poids (`poidsG`) se suit dans Sport (`sport/Poids.tsx`). Les fiches d'avant gardent leur identifiant par jour, les nouvelles pesées ont chacune la leur. Sommeil, mensurations et notes sont archivés ; le sommeil reste dans les bilans d'une période qui en contient |
| `dhikr`, `dhikrJour` | Archivées, avec les comptes par jour |
| `reglageAccueil` | Ni lu ni écrit, conservé |

L'archive est un pli de « Données et sauvegardes », dans les Réglages (`AnciennesRubriques.tsx`), absent s'il n'y a rien à récupérer. Elle remet un texte lisible (`src/partage/archive.ts`) et ouvre les fichiers chiffrés un par un. La corbeille montre encore ce qui y était, pour le restaurer. Les copies chiffrées emportent tout.

## Religion

Les repères sur les sourates viennent de `quran-meta` (licence MIT). Le texte du Coran vient des pages officielles du Complexe du Roi Fahd, rangées à part du code : provenance, contrôles et progression sont décrits dans `docs/coran.md`. L'écoute et le suivi par verset : `docs/memorisation.md`. La zakat et le quiz portent leur source.

- Six rubriques : Lecture, Mémorisation, Jeûnes, Mes cours, Révisions, Ma bibliothèque (version sans compte seulement). Un cours (`cours`) a un titre, des notes, une source et un lien. Une carte peut lui être liée par `coursId`, facultatif.
- Adhkar est retirée. Les fiches `dhikr` et `dhikrJour` n'alimentent aucun autre module. Elles restent valables et conservées : base, copies et archive des Réglages (« Rubriques retirées »). Rien ne les efface.
- Dons et zakat vit dans `src/web/ecrans/finances/Dons.tsx`, à l'adresse `finances/dons`. Voir « Finances ».
- `adresseActuelle` (`src/web/modules.ts`) mène les anciennes adresses au bon endroit.

 Un cours ou une carte ajoutés par la personne ne peuvent pas être enregistrés sans source.

### Livre de cours

Version sans compte seulement. Le dépôt et le site sont publics, et le livre est personnel : ni le PDF, ni son texte, ni son index ne sont dans le code. La personne choisit son PDF une fois par appareil, ou le retrouve par une copie.

| Où | Quoi |
|---|---|
| `src/web/ecrans/cours/ouvrages.ts` | Catalogue : clé, empreinte SHA-256, pages et séances attendues. Un fichier différent d'un seul octet est refusé. Un nouveau livre s'ajoute ici |
| Table `ouvrages` (Dexie, version 3) | Octets d'origine, jamais modifiés, et index. L'index se refait à partir des octets quand `VERSION_INDEX` change |
| `src/partage/ouvrage.ts` | Du texte des pages à l'index : séances, parties, sous-chapitres, définitions, index imprimé, chacun avec sa page et sa hauteur. Une ligne coupée par l'impression est refaite à partir de ses deux moitiés. Ce qui est douteux va dans `signalements` |
| `src/partage/themes-cours.ts` | Mots reconnus par thème. Calculé à l'affichage, jamais enregistré |
| Fiche `lectureOuvrage` | Dernière position de lecture |
| `LecteurCours.tsx`, `pdf.ts` | Pages dessinées par pdf.js (Apache 2.0), servi par Siloto et chargé à la demande |

Deux passages du livre qui se contredisent se signalent dans le catalogue (`divergences`). Les deux restent tels quels, avec un lien vers chacun.

Les fiches `cours` et leurs questions sont indépendantes du livre et n'ont pas changé.

### Révisions du livre

Version sans compte seulement. Siloto ne rédige aucune question. Elles ont deux origines : les définitions du livre, reprises mot pour mot sur l'appareil, et un carnet JSON personnel, importé une fois à côté du livre.

| Où | Quoi |
|---|---|
| `src/partage/revisions.ts` | Schéma du carnet, contrôle des extraits, définitions, correction, tirage, bilan, recherche de passages |
| `ouvrages.carnet` | Le carnet, rangé avec son livre et compris dans les copies. Une édition plus récente remplace l'ancienne, jamais l'inverse |
| Fiches `sessionRevision`, `reponseRevision`, `questionDeCote` | Sessions, réponses et questions mises de côté |
| `src/web/ecrans/revisions/` | Accueil, session, consultation, correction et retour depuis le livre |

- Chaque question du carnet cite un ou plusieurs extraits, avec séance et page. Un seul extrait introuvable fait refuser le carnet à l'import. Le contrôle est refait à chaque ouverture : une question non vérifiée n'est jamais posée.
- Le carnet porte l'empreinte du livre. Il ne contient aucune consigne exécutable : tout est affiché comme du texte.
- `divergence` : des séances ne disent pas la même chose, aucune n'est choisie. `lecture` : part de la correction qui n'est pas écrite telle quelle. `absente` : le livre ne répond pas.
- Les choix multiples sont notés par Siloto. Une réponse courte n'est jamais déclarée fausse : les mots attendus sont reconnus, sinon la personne décide. Une réponse rédigée est toujours évaluée par la personne.
- La progression retient la dernière réponse évaluée de chaque question. Une question non posée n'est ni acquise, ni ratée.
- Deux origines, toujours nommées à l'écran : `definition` est extraite mot pour mot, tout autre genre est rédigé à partir des séances et n'est jamais présenté comme une citation.
- « À reprendre » et « Déjà traitées » ne tirent que des questions déjà évaluées (`evaluees`), d'après la dernière réponse.
- `religion/revisions/historique/<session>/<place>` consulte une session sans rien enregistrer. Une session finie s'ouvre toujours ainsi. Seul « Modifier mon évaluation » écrit, sur la réponse existante : aucune réponse n'est ajoutée, et sa date ne change pas. Si la question a été reposée depuis, la progression suit la réponse la plus récente, et l'écran le dit.
- Une session compte une seule réponse par question, la dernière (`reponsesDe`).
- Corriger une question garde son `id`. Un nouvel `id` est une nouvelle question, sans historique.

Essais : `tests/revisions.test.ts`, `e2e/revisions.spec.ts` et `e2e/revisions-reprise.spec.ts` utilisent un livre et un carnet inventés. `COURS_PDF` et `COURS_CARNET` lancent en plus `e2e/revisions-reel.spec.ts`. Le vrai carnet cite le livre : il ne doit jamais entrer dans le dépôt.

### Inventaire des cours

Version sans compte seulement. L'inventaire est un JSON personnel, importé une fois à côté du livre. Il range son contenu par matière, thème, sous-thème et notion. Sans lui, l'ancien classement automatique (`themes-cours.ts`) reste affiché ; Révisions s'en sert toujours.

| Où | Rôle |
|---|---|
| `src/partage/inventaire.ts` | Schéma, contrôle des passages, notions liées, questions d'une notion, recherche |
| `ouvrages.inventaire` | L'inventaire, rangé avec son livre et compris dans les copies. Une édition plus récente remplace l'ancienne, jamais l'inverse |
| `src/web/ecrans/cours/Parcours.tsx` | Thèmes, Séances, Vocabulaire, À vérifier et recherche, dans la bibliothèque et à côté des pages |
| `src/web/ecrans/cours/vues.ts` | Adresses `religion/cours/voir/livre/…`, et l'endroit où revenir en quittant le lecteur |
| fiche `reponseCours` | Ce que la personne note sur un point à vérifier. Ni le livre ni l'inventaire ne changent |

- Chaque élément cite un passage, avec séance et page. Un seul passage introuvable fait refuser l'inventaire. Le contrôle est refait à chaque ouverture.
- `enonce` est une description : elle n'est jamais mise entre guillemets. Seuls les passages et les définitions le sont.
- Une divergence montre tous ses passages. Aucun n'est préféré.
- Une question est rattachée à une notion quand un de ses extraits recouvre un passage de cette notion.

Essais : `tests/inventaire.test.ts` et `e2e/inventaire-cours.spec.ts` utilisent un livre et un inventaire inventés. `COURS_PDF` et `COURS_INVENTAIRE` lancent en plus `e2e/inventaire-reel.spec.ts`. Le vrai inventaire cite le livre : il ne doit jamais entrer dans le dépôt.

Essais : `e2e/livre-cours.spec.ts` imprime un livre inventé. `COURS_PDF=chemin/du/livre.pdf` lance en plus `e2e/livre-reel.spec.ts` sur le vrai livre, qui ne doit jamais entrer dans le dépôt.

### Ma bibliothèque

Version sans compte seulement. Des ouvrages PDF choisis par la personne, à lire et à consulter. Aucun lien avec Mes cours ni Révisions : ni question, ni objectif, ni contenu produit par Siloto. Aucun ouvrage n'est fourni ni nommé dans le code.

| Où | Quoi |
|---|---|
| Fiche `livre` | Titre, auteur, catégorie, informations facultatives, nombre de pages, empreinte SHA-256 |
| Table `livres` (Dexie, version 4) | Octets d'origine, jamais modifiés. Compris dans les copies, avec contrôle de l'empreinte |
| Table `apercus` | Format des pages, présence de texte, première page en image. Se refait à partir du PDF, donc hors des copies |
| Fiche `lectureOuvrage` | Dernière position consultée, comme pour le livre de cours |
| `src/partage/bibliotheque.ts` | Catégories, identifiants, pourcentage, lignes de texte pour la recherche |
| `src/web/ecrans/bibliotheque/` | Import, couverture, lecteur. La page est dans `religion/MaBibliotheque.tsx` |

- Les identifiants du livre et de sa position viennent de l'empreinte. Le même PDF sur deux appareils donne une seule fiche après une copie reprise.
- Les livres partagent 75 Mo (`LIVRES_MAX`) : au-delà, une copie chiffrée dépasserait la taille que Siloto sait relire.
- La progression est une position consultée, jamais une page apprise.
- La recherche lit le texte du PDF. Un livre numérisé n'en a pas : l'écran le dit, sans reconnaissance de caractères.
- `pdfjs/` contient les décodeurs JBIG2 et JPEG 2000 de pdf.js, en JavaScript, pour les livres numérisés (`vite.config.ts`). Le reste du lecteur est celui de Mes cours.
- Dans la version sans compte, un livre passe d'un appareil à l'autre par une copie. Dans la version protégée, il suit le compte.
- Une nouvelle catégorie s'ajoute dans `CATEGORIES_LIVRE` et `CATEGORIES`.

Essais : `tests/bibliotheque.test.ts` et `e2e/bibliotheque.spec.ts` utilisent des livres inventés. `BIBLIO_PDF=chemin` lance en plus `e2e/bibliotheque-reel.spec.ts`. Un vrai ouvrage ne doit jamais entrer dans le dépôt.

## Version sans compte

`src/web/sans-compte` remplace le serveur. Les fiches sont vérifiées par les mêmes schémas puis écrites dans IndexedDB, avec leur date de modification. Une copie est un fichier JSON chiffré (PBKDF2-SHA-256, 600 000 tours, puis AES-GCM 256). La reprise réunit les fiches et garde la plus récente, sauf pour les pages du Coran (`docs/coran.md`) et les fiches uniques par jour (prières, poids, jeûnes, bilans), réunies champ par champ : deux appareils ont pu les remplir chacun de leur côté. Dans la version protégée, deux valeurs différentes vont dans « À vérifier ». Un même nom de budget, d'échéance ou de projet créé sur deux appareils donne deux fiches, et l'écran le dit.

Pour passer un jour à la version avec comptes, il faudra écrire la reprise d'une copie vers le serveur. Les identifiants et les schémas sont déjà communs.

Les documents déjà rangés restent dans la table `fichiers`, chiffrés à part. `coffre.ts` ne sait plus que les lire : voir `docs/securite.md`.

## Finances

Les calculs sont dans `src/partage` et ne dépendent pas des écrans : `finances.ts` (revenus, solde, échéances, prêts), `budgets.ts`, `categories.ts`, `import-bancaire.ts`, `dons.ts`. Les écrans sont dans `src/web/ecrans/Finances.tsx` et `src/web/ecrans/finances/`.

- Montants en centimes entiers. Dans les calculs, `null` veut dire « non renseigné » et n'est jamais remplacé par zéro. À l'écran, les totaux de Finances partent de 0,00 €, comme demandé le 24 décembre 2026 ; seul le solde disponible reste « Non renseigné » sans solde relevé.
- `sens` dit ce qu'est une opération. Seuls `depense` et `remboursement` (paiement d'un crédit) sont des dépenses, seul `revenu` est un revenu. Épargne, remboursements reçus et virements internes changent le solde, pas ces deux totaux. Prêts (`pret`, `rendu`) : voir plus bas, ils ne changent rien.
- Solde disponible = dernier solde relevé, plus les opérations notées depuis. Ni un budget, ni une échéance à venir, ni un prêt ne le changent.
- Un revenu fixe est un `recurrent` de genre `revenu`. `revenusDuMois` compte son montant configuré dès le premier jour du mois, sans rien écrire. Le versement réel, s'il est noté ou importé, est rapproché de lui au lieu de s'y ajouter. Rien n'est à confirmer et rien n'est rappelé. Changer le montant arrête l'ancien revenu au mois dernier et en crée un nouveau : les mois passés ne bougent pas.
- Une consommation de budget est un `mouvement` de sens `depense`, avec `enveloppeId` et `consommation: true`. Ce champ la distingue d'une opération individuelle à l'écran et à l'import ; aucun calcul n'en dépend, donc elle ne peut pas être comptée deux fois.
- Un budget peut être mensuel, hebdomadaire, ou à dates choisies. Avec `renouvele: true`, une période choisie recommence le lendemain de sa fin (`cycleAu`) : au même jour du mois si elle couvre des mois entiers, sinon au même nombre de jours. Sans ce champ, elle ne sert qu'une fois, comme avant. Rien n'est écrit ni effacé à un renouvellement : tout se déduit des dates.
- La fiche `enveloppe` porte le budget actuel. Chaque changement crée une fiche `ajustement` avec l'avant et l'après : le budget d'une période passée se retrouve à partir d'elles. Une opération n'est jamais réécrite par un budget.
- Une échéance confirmée est un `mouvement` dont l'identifiant vient de l'échéance et du jour : la confirmer deux fois donne une seule opération.
- Un prêt est un `coffre` de genre `pret`. Son montant et ses remboursements sont des mouvements, mais c'est un simple carnet : `estCarnet` les écarte de tous les calculs, demandé le 24 décembre 2026.
- Un crédit à rembourser, affiché avec les échéances, est un `coffre` de genre `dette`, y compris ceux de la première version. Sa mensualité est un `recurrent` dont l'identifiant vient de celui du crédit (`idMensualite`) : aucun champ de plus dans les schémas. La confirmer, ou l'importer, crée un `remboursement` lié au crédit. Toujours passer les échéances par `aSuivre`, qui arrête celles d'un crédit soldé.
- Un remboursement d'achat est un `avoir` dont `rembourseId` désigne la dépense. L'achat n'est pas modifié : `remboursements.ts` calcule son coût net, et `auNet` sert partout où l'on compte des dépenses (budgets, répartition, bilans). La réduction suit la date de l'achat ; le solde, lui, bouge le jour du remboursement. Un `avoir` sans achat ne réduit aucune dépense. Dépasser le montant de l'achat demande une confirmation, gardée dans `auDela`.
- Un don est une fiche `don` (carnet) ou un `mouvement` avec un champ `don`. Une fiche `don` peut aussi désigner, par `mouvementId`, la dépense qui la porte. `carnet` réunit le tout et rend chaque don une seule fois ; les bilans et les exports passent par lui.
- Import : `banque` garde la ligne d'origine et ne change pas quand l'opération est corrigée. C'est elle qui permet de reconnaître une opération dans un autre relevé. Rien n'est écrit avant la validation ; une ligne illisible ou laissée sans choix reste dans la fiche `importBancaire`.
- Une `correction` garde l'ancienne valeur d'une opération modifiée.

Les schémas n'ont reçu que des champs facultatifs et de nouveaux types : aucune migration, et les anciennes copies se reprennent. Dans l'autre sens, une copie créée avec ces nouveaux champs n'est pas lisible par une version antérieure de Siloto.

## Principes validés le 24 décembre 2026

- Version publiée : les données restent sur chaque appareil. Aucun serveur ne les stocke, aucune synchronisation automatique.
- Version protégée : un seul compte synchronisé entre le téléphone, la tablette et l'ordinateur, demandé le même jour. Il remplace la première règle, « pas de synchronisation ». Les données partent chiffrées et restent illisibles pour le serveur.
- Les sauvegardes sont des fichiers chiffrés, faits à la main, à garder en plusieurs exemplaires. Elles contiennent toutes les fiches, les livres, les documents, le prénom et le thème. Elles ne contiennent ni les comptes, ni les pages du Coran, qui se retéléchargent.
- `tests/copies.test.ts` reprend une copie de tous les types de fiches (`tests/exemples.ts` les fabrique à partir des schémas) et une vraie copie de la version publiée le 23 décembre 2026. Ne jamais remplacer ce fichier : en ajouter un à chaque changement de format.
- L'hébergement distribue l'application et ses mises à jour, pour deux comptes au maximum.
