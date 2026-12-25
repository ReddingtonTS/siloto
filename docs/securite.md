# Sécurité

## Ce qui est en place

- Un seul compte. L'installation demande un code secret et n'est possible qu'une fois.
- Connexion par clé d'accès, avec empreinte, visage ou code de l'appareil. Aucun mot de passe.
- Dix codes de secours à usage unique, dont seule l'empreinte est conservée.
- Session de 90 jours sans usage au plus, révocable à distance depuis les réglages.
- Preuve d'identité de moins de dix minutes pour exporter, renouveler les codes, ajouter ou supprimer une clé.
- Cookies inaccessibles aux scripts et réservés au site, contrôle de l'origine de chaque écriture, politique de contenu stricte, aucun script ni police externe.
- Journal des actions sensibles, sans le contenu des fiches.

## Ce qu'il faut savoir

- Les données ne sont pas chiffrées de bout en bout. L'hébergeur de la base pourrait techniquement les lire. Les sauvegardes, elles, sont chiffrées avant de sortir.
- Un appareil connecté garde une copie lisible hors ligne. Sa protection est le verrouillage de l'appareil.
- Un appareil déconnecté à distance efface sa copie quand il retrouve le réseau, pas avant. Ses saisies non envoyées sont conservées sur l'appareil jusqu'à la prochaine connexion.
- L'export n'est pas chiffré.
- `npm audit` signale des alertes modérées dans des outils de construction (`workbox-build`, `drizzle-kit`). Aucune ne concerne le code livré, ce que vérifie `npm audit --omit=dev`.

## Secrets

`DATABASE_URL`, `SECRET_SESSION` et `CODE_INSTALLATION` ne vont jamais dans Git. Voir `.env.example`.

## Version sans compte

- Aucune donnée ne quitte l'appareil, sauf dans les fichiers que la personne crée. Un essai automatique échoue si l'application envoie quoi que ce soit.
- Une seule exception au « tout reste ici » : dans Mémorisation, ouvrir une sourate demande ses minutages à MP3Quran.net, et l'écouter y demande l'enregistrement. Ce site voit l'adresse IP, la sourate et le récitateur, jamais une fiche. La politique de contenu n'autorise que ces deux adresses.
- Les données ne sont pas chiffrées sur l'appareil. Leur protection est son verrouillage.
- Effacer les données du navigateur efface Siloto. La phrase secrète d'une copie n'est enregistrée nulle part et ne peut pas être retrouvée.
- Tous les sites `<compte>.github.io` d'un même compte GitHub partagent le même espace de stockage : n'y publier que des pages de confiance.

## Version protégée

La même application, avec un compte qui synchronise les appareils sans pouvoir lire les données. Elle est en ligne à une adresse d'essai seulement.

**La porte**, en ligne (`src/api/porte`) :

- Aucun fichier de l'application n'est remis sans session. Seuls la page de connexion, le manifeste et les icônes sont publics (`estPublic`). Cela dépend de `run_worker_first: true` dans `wrangler.protegee.jsonc` : ne jamais le retirer.
- Deux comptes au maximum, limite inscrite dans la base elle-même. Le compte principal se crée avec le code d'installation. Le second demande une invitation du principal : un code à usage unique, valable deux jours. Aucune autre inscription n'existe.
- Chaque compte ne voit et ne modifie que ses clés, ses codes et ses appareils. Le principal peut retirer l'accès du second, sans rien voir de lui, sauf que son compte existe.
- Connexion par mot de passe, avec dix codes de secours par compte. Les clés d'accès ne sont plus proposées : elles n'ouvrent pas les données. Celles d'avant peuvent être supprimées. Le mot de passe ne part jamais : le navigateur en calcule une preuve (PBKDF2-SHA-256, 600 000 tours, sel propre à l'installation), et la base ne garde que l'empreinte de cette preuve. Un même mot de passe ne peut pas servir aux deux comptes.
- Mêmes règles que ci-dessus : preuve de moins de dix minutes pour les actions sensibles, session de 90 jours révocable. Chaque ouverture avec du réseau fait repartir ces 90 jours. Supprimer une clé d'accès ferme les sessions qu'elle a ouvertes.
- Dix échecs depuis une même provenance bloquent tout essai pendant le quart d'heure en cours, même avec un bon code. Les codes de secours et d'invitation ont environ 99 bits : ce blocage limite le bruit, il n'est pas ce qui les protège. Des essais venus de nombreuses adresses ne sont pas bloqués ensemble.
- Pour reconnaître la personne, la base D1 garde un numéro de compte tiré au hasard, l'empreinte de la preuve du mot de passe et son sel, les clés publiques, des empreintes de codes et de cookies, le type des appareils (« Chrome sur Android ») et les dates de connexion. Le journal est effacé après 90 jours. `tests/porte.test.ts` fige la liste des colonnes.
- `/synchro`, `/trousseau` et `/morceaux` ne reçoivent que du texte chiffré, d'un appareil connecté, et chaque compte n'atteint que ses lignes. `e2e/protegee.spec.ts` contrôle chaque demande du navigateur, adresse comprise, et y cherche les textes saisis.
- Comme tout hébergeur, Cloudflare voit l'adresse IP, le navigateur et les fichiers demandés. Une page du Coran pas encore gardée se demande par son numéro : « Tout garder », dans les Réglages, évite aussi cela.
- Un laissez-passer signé évite de relire la base pour chaque fichier. Après une déconnexion à distance, les fichiers de l'application restent donc accessibles dix minutes au plus. Ils ne contiennent aucune donnée.

**Le compte synchronisé** (`src/web/compte`) :

- Une clé du compte, tirée au hasard sur le premier appareil, chiffre tout avant l'envoi (XChaCha20-Poly1305). Le serveur ne la reçoit que chiffrée par le mot de passe (PBKDF2-SHA-256, 600 000 tours, puis AES-GCM 256), avec un sel différent de la preuve de connexion, et par chacun des dix codes de secours.
- Le serveur ne peut lire ni le contenu, ni le type d'un élément, ni son nom : ce nom est un code tiré de la clé (HMAC). Il voit le nombre d'éléments, leur taille arrondie, le moment des envois et l'appareil qui envoie. La taille d'un livre se devine donc.
- Un élément ne peut pas être modifié ni échangé avec un autre sans être refusé. Un serveur malveillant pourrait en revanche cacher un changement récent, ou remettre une ancienne version.
- Comme pour toute application web, l'hébergeur distribue aussi le code. Une personne qui prendrait le contrôle du compte Cloudflare ou du dépôt pourrait distribuer un code modifié. Protéger ces deux comptes par une double authentification.
- Un vol de la base permettrait d'essayer des mots de passe hors ligne. Sa longueur, 15 caractères au moins, et les 600 000 tours sont alors la seule protection.
- Changer le mot de passe remplace l'enveloppe de la clé, pas les données. Les autres appareils restent ouverts. Un appareil volé se déconnecte à distance, mais garde ce qu'il avait déjà reçu.
- Mot de passe oublié : un code de secours rend la clé et permet d'en choisir un nouveau, sans rien perdre. Un code créé avant le compte synchronisé n'ouvre que la connexion : Siloto le dit et repart alors des données des appareils, après confirmation. Sans mot de passe, sans code et sans appareil ouvert, seules les copies permettent de retrouver les données. Personne ne peut le faire à la place de la personne.
- Retirer le second compte efface ses données en ligne.

**Ce que prouve l'empreinte.** La clé d'accès, facultative, est une authentification à distance : l'appareil signe un défi unique, et le serveur vérifie cette signature, l'adresse du site et la vérification de la personne. L'empreinte, le visage ou le code servent à l'appareil pour autoriser cette signature et ne le quittent jamais. Le verrou ci-dessous est différent : c'est une protection locale. L'application Android ne demande aucune empreinte : la clé rangée dans le téléphone n'est pas une authentification à distance.

**Les rappels Siloto fermé**, à activer sur chaque appareil (`src/web/rappels-fermes.ts`) :

- Le serveur apprend l'heure des rappels des deux prochains mois, leur nombre, leur taille arrondie, et un code opaque qui sépare Famille, Planning et jeûnes sans les nommer. Il n'a ni le texte, ni la rubrique, ni la clé. Tant qu'aucun appareil n'est abonné, il n'apprend rien.
- Une ligne est effacée quand son heure arrive. Arrêter les rappels sur le dernier appareil efface toutes les heures.
- Google, Apple, Microsoft ou Mozilla transmettent le message : ils voient qu'un message chiffré part de Siloto vers cet appareil, et quand. Le texte est chiffré deux fois, par la clé des rappels puis pour l'appareil. La signature des envois contient l'adresse du site, jamais celle d'une personne.
- La clé des rappels est tirée de celle du compte (HKDF) : elle n'ouvre aucune fiche. Elle attend dans une base à part du navigateur, non exportable, car le texte doit se lire sans ouvrir Siloto. Verrouiller, se déconnecter, masquer le texte ou demander le mot de passe à chaque ouverture l'effacent : la notification dit alors seulement qu'il y a un rappel.
- Le texte affiché peut se lire sur un écran verrouillé, selon les réglages de l'appareil. Une case permet de le masquer.
- L'abonnement est lié à la session : un appareil déconnecté à distance ne reçoit plus rien.
- La porte n'envoie qu'aux services des navigateurs connus (`adresseAcceptee`). Une adresse choisie par un appareil ne peut pas la mener ailleurs.
- La clé qui signe les envois est dans la base. Volée avec elle, elle permettrait d'envoyer une notification vide de sens, pas de lire un rappel.

**Le verrou**, sur l'appareil (`src/web/verrou`) :

- Chaque ligne de la base est chiffrée (XChaCha20-Poly1305) avec une clé tirée au hasard, elle-même chiffrée par le mot de passe (PBKDF2-SHA-256, 600 000 tours, puis AES-GCM 256). Une ligne ne peut être ni modifiée ni échangée avec une autre.
- Restent lisibles : les identifiants, le type de chaque fiche, leur nombre, et le numéro aléatoire du compte. Le thème choisi et les pages du Coran gardées hors ligne ne sont pas chiffrés.
- Le mot de passe est saisi une fois par appareil, à la connexion. Il ouvre aussi les données, avec un calcul et un sel différents de la preuve envoyée. Il n'est enregistré nulle part. Changer le mot de passe ne change ni la clé ni les données. Changé sur un autre appareil, le nouveau ouvre aussi celui-ci dès qu'il y a du réseau : la clé de l'appareil est gardée chiffrée par celle du compte.
- Ensuite, l'appareil « reste ouvert » : il garde la clé des données, toujours chiffrée par un secret que son système protège (voir le tableau). « Verrouiller maintenant », « Se déconnecter », une déconnexion à distance vue avec du réseau et l'effacement oublient cette clé. Un réglage permet de saisir le mot de passe à chaque ouverture ; Siloto se verrouille alors après 15 minutes en arrière-plan ou 30 minutes sans geste, sauf pendant une récitation.
- Quand rien n'est gardé, un simple rafraîchissement ne redemande rien : la clé passe par la mémoire du service worker, jamais par le disque. Elle est rendue une seule fois, au même onglet, et oubliée après quinze secondes.

| Appareil | Où est la clé qui protège celle des données | Ouverture directe |
| --- | --- | --- |
| Application Android | Android Keystore : elle ne sort jamais du système sécurisé et disparaît avec l'application | Oui |
| Safari, iPhone, iPad, Mac | Clé non exportable du navigateur, qu'il chiffre avec le trousseau d'Apple (lu dans le code de WebKit) | Oui |
| Chrome et Edge sur ordinateur | Coupée en deux : une clé du navigateur, et un cookie que Windows ou macOS chiffre | Oui |
| Chrome, Edge et Samsung Internet sur Android | Coupée en deux de la même façon, mais sans chiffrement propre par le système : seuls l'espace privé du navigateur et le chiffrement général du téléphone la protègent | Oui |
| Firefox, autres | Aucune | Non, mot de passe à chaque ouverture |

- Chrome sur Android écrit la session sur le disque au plus tard une demi-minute après la connexion. Fermé de force avant, il redemande le mot de passe une fois.
- Sur Android, installer Siloto depuis Chrome ne crée pas d'espace séparé : l'icône et Chrome partagent les mêmes données. Désinstaller l'icône ne les efface donc pas ; effacer les données de Chrome les efface toutes. L'application Android protège mieux la clé.
- Le cookie des deux cas coupés en deux part aussi vers le serveur avec chaque demande. Seule, cette moitié n'ouvre rien : l'autre et les données ne quittent pas l'appareil. Le serveur ne la lit pas et ne l'enregistre pas.
- Un appareil qui reste ouvert est protégé par son propre verrouillage. Qui le tient déverrouillé peut lire Siloto. Sur ordinateur, un logiciel lancé dans la même session peut aussi obtenir la clé.
- iPhone et iPad peuvent effacer les données d'un site jamais installé sur l'écran d'accueil et resté sept jours sans visite dans Safari : installer Siloto sur l'écran d'accueil, et faire des copies.
- Avec du réseau, un appareil déconnecté à distance revient à la page de connexion. Sans réseau, il continue de s'ouvrir s'il reste ouvert : son verrouillage est alors la seule protection.
- Il n'y a pas de limite au nombre d'essais du mot de passe sur une base copiée. Sa longueur, 15 caractères au moins, et les 600 000 tours sont la seule protection.
- Un navigateur ne garde qu'un jeu de données. Si l'autre compte s'y connecte, Siloto le signale et exige toujours le mot de passe d'origine. Pour partager un ordinateur, utiliser deux profils du navigateur.
- Retirer un compte ou un appareil n'efface pas ses données locales et n'empêche pas de les ouvrir hors ligne.
- Le verrou ne protège pas un appareil déjà ouvert, ni contre un logiciel malveillant installé dessus.

**L'application Android** (`android/`) :

- Elle affiche Siloto à une seule adresse, en https, et n'ajoute que trois choses : la clé dans Android Keystore, l'enregistrement d'un fichier et la position approximative, demandée seulement pour les horaires de prière. Le lien entre la page et le téléphone n'existe qu'à cette adresse. Les autres liens s'ouvrent dans le navigateur.
- La clé sert sans empreinte ni code, pour ne rien redemander. Aucune sauvegarde ni transfert par Google : un nouveau téléphone redemande le mot de passe et retrouve les données du compte.
- L'adresse n'est pas dans le dépôt : l'application la demande une fois.
- `e2e/android.ts` la met à l'essai sur un téléphone simulé et cherche dans son dossier le mot de passe, les fiches et la clé en clair.

## Livre de cours, dans la version sans compte

- Le PDF reste sur l'appareil, dans la base locale, comme les autres saisies : lisible par qui ouvre Siloto sur cet appareil, jamais envoyé.
- Son empreinte est contrôlée à l'import, à l'ouverture, au téléchargement et à la reprise d'une copie.
- Il part chiffré, avec son index, dans les copies de sauvegarde. « Effacer Siloto de cet appareil » l'efface aussi.
- Seule son empreinte est publique. Elle ne permet pas de retrouver le contenu.
- Le carnet de questions et l'inventaire des cours citent le livre : ils suivent les mêmes règles, hors du dépôt et du site. Les réponses de révision restent sur l'appareil, comme les autres fiches.

## Ma bibliothèque, dans la version sans compte

- Les PDF restent sur l'appareil, jamais envoyés, ni dans le dépôt ni sur le site. L'empreinte est contrôlée à l'ouverture, au téléchargement et à la reprise d'une copie.
- Ils sont lisibles par qui ouvre Siloto sur cet appareil. Dans une copie, ils sont chiffrés avec le reste.
- Un livre retiré garde son PDF 30 jours dans la corbeille, puis le PDF est effacé.
- Un PDF protégé par un mot de passe est refusé. Siloto ne retire aucune protection. La personne n'ajoute que des ouvrages qu'elle a le droit de conserver.

## Documents conservés, dans la version sans compte

La rubrique Documents est retirée : aucun fichier ne s'ajoute plus. Ceux déjà rangés s'ouvrent et s'enregistrent depuis l'archive, dans les Réglages. Le texte de l'archive n'est pas chiffré : l'écran le dit. Il ne contient pas les fichiers.

- Chaque fichier est chiffré sur l'appareil (AES-GCM 256), avec une clé tirée de la phrase du coffre-fort (PBKDF2-SHA-256, 600 000 tours). L'identifiant du document est lié au contenu chiffré : deux fichiers ne peuvent pas être échangés.
- La phrase n'est jamais enregistrée. La clé reste en mémoire, ne peut pas être extraite, et disparaît après cinq minutes sans usage, au rechargement ou à l'effacement.
- Le nom, la catégorie, l'échéance et la note ne sont pas chiffrés, pour le planning et l'archive.
- Dans une copie, les fichiers restent chiffrés avec la phrase du coffre-fort, puis le tout avec celle de la copie.
- Seules les images courantes s'affichent. Les autres fichiers, SVG compris, sont remis à l'appareil sans être ouverts dans Siloto.
