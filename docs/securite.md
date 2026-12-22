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
- Les données ne sont pas chiffrées sur l'appareil. Leur protection est son verrouillage.
- Effacer les données du navigateur efface Siloto. La phrase secrète d'une copie n'est enregistrée nulle part et ne peut pas être retrouvée.
- Tous les sites `<compte>.github.io` d'un même compte GitHub partagent le même espace de stockage : n'y publier que des pages de confiance.
