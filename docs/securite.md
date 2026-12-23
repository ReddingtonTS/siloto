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

La rubrique Documents est retirée : aucun fichier ne s'ajoute plus. Ceux déjà rangés s'ouvrent et s'enregistrent depuis l'archive, au bas des Réglages. Le texte de l'archive n'est pas chiffré : l'écran le dit. Il ne contient pas les fichiers.

- Chaque fichier est chiffré sur l'appareil (AES-GCM 256), avec une clé tirée de la phrase du coffre-fort (PBKDF2-SHA-256, 600 000 tours). L'identifiant du document est lié au contenu chiffré : deux fichiers ne peuvent pas être échangés.
- La phrase n'est jamais enregistrée. La clé reste en mémoire, ne peut pas être extraite, et disparaît après cinq minutes sans usage, au rechargement ou à l'effacement.
- Le nom, la catégorie, l'échéance et la note ne sont pas chiffrés, pour le planning et l'archive.
- Dans une copie, les fichiers restent chiffrés avec la phrase du coffre-fort, puis le tout avec celle de la copie.
- Seules les images courantes s'affichent. Les autres fichiers, SVG compris, sont remis à l'appareil sans être ouverts dans Siloto.
