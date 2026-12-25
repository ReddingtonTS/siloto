# Siloto

Application personnelle, à un seul compte, installable sur téléphone, tablette et ordinateur. Elle fonctionne sans réseau et se synchronise ensuite.

Siloto est en version bêta. Il réunit : salat, sport (GPX, FIT et suivi du poids), finances (avec dons et zakat), religion (lecture du Coran, mémorisation, jeûnes, mes cours, révisions, ma bibliothèque), famille et foyer, projets, planning, recherche et bilans.

Ce que la bêta ne fait pas : envoyer une notification quand elle est fermée (un événement peut être ajouté à l'agenda du téléphone, qui s'en charge), et, dans la version publiée, synchroniser plusieurs appareils sans passer par une copie.

Trois versions existent, avec les mêmes écrans :

- **Sans compte**, celle qui est publiée : tout reste sur l'appareil, avec des copies chiffrées dans un fichier. `npm run build:sans-compte`.
- **Protégée**, en ligne à une adresse d'essai seulement : la même, avec un compte. Un seul mot de passe, saisi une fois par appareil, donne les mêmes données partout. Elles sont chiffrées sur l'appareil avant de partir : le serveur ne peut pas les lire. `android/` est son application Android. `npm run build:protegee`.
- **Avec comptes**, en réserve : un serveur synchronise les appareils. `npm run build`.

## Essayer la version avec comptes sur un ordinateur

Il faut Node.js 22.

```
npm ci
npm run dev
```

Ouvrir http://localhost:5173 et saisir le code d'installation affiché dans le terminal. La base est embarquée dans `.donnees/`, qui n'est jamais envoyée sur GitHub.

## Vérifier

| Commande | Ce qu'elle vérifie |
| --- | --- |
| `npm test` | Synchronisation, conflits, corbeille, accès, export, calculs des modules, documents conservés, livre de cours, révisions, ma bibliothèque |
| `npm run test:sauvegarde` | Sauvegarde chiffrée puis restauration à l'identique |
| `npm run build && npm run test:e2e` | Parcours complet dans Chromium, hors ligne et restauration compris |
| `npm run build:sans-compte && npm run test:e2e:sans-compte` | Version sans compte : tous les modules, hors ligne, copie, reprise, aucune donnée envoyée |
| `npm run build:protegee && npm run test:e2e:protegee` | Version protégée : rien sans connexion, verrou, hors ligne, copie, déconnexion à distance |

`test:sauvegarde` et `test:e2e` demandent un serveur PostgreSQL 16 de test (`SERVEUR_TEST`) et `age`. Avec `MOTEUR=cloudflare`, le parcours utilise le moteur de Cloudflare en local. `CHROMIUM` indique un navigateur déjà installé.

## En savoir plus

- [Architecture](docs/architecture.md)
- [Identité visuelle](docs/identite.md)
- [Sécurité](docs/securite.md)
- [Mise en ligne](docs/mise-en-ligne.md)
- [Sauvegarde et restauration](docs/sauvegarde.md)
