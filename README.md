# Siloto

Application personnelle, à un seul compte, installable sur téléphone, tablette et ordinateur. Elle fonctionne sans réseau et se synchronise ensuite.

Siloto est en version bêta. Il réunit : salat, sport (GPX et FIT), corps et sommeil, finances (avec dons et zakat), religion (lecture du Coran, mémorisation, jeûnes, mes cours, révisions), famille et foyer, projets, objectifs et habitudes, documents chiffrés, idées, calendrier, recherche, bilans et un accueil personnalisable.

Ce que la bêta ne fait pas : envoyer une notification quand elle est fermée (un événement peut être ajouté à l'agenda du téléphone, qui s'en charge), et synchroniser plusieurs appareils sans passer par une copie.

Deux versions existent, avec les mêmes écrans :

- **Sans compte**, celle qui est publiée : tout reste sur l'appareil, avec des copies chiffrées dans un fichier. `npm run build:sans-compte`.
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
| `npm test` | Synchronisation, conflits, corbeille, accès, export, calculs des modules, coffre-fort |
| `npm run test:sauvegarde` | Sauvegarde chiffrée puis restauration à l'identique |
| `npm run build && npm run test:e2e` | Parcours complet dans Chromium, hors ligne et restauration compris |
| `npm run build:sans-compte && npm run test:e2e:sans-compte` | Version sans compte : tous les modules, hors ligne, copie, reprise, aucune donnée envoyée |

`test:sauvegarde` et `test:e2e` demandent un serveur PostgreSQL 16 de test (`SERVEUR_TEST`) et `age`. Avec `MOTEUR=cloudflare`, le parcours utilise le moteur de Cloudflare en local. `CHROMIUM` indique un navigateur déjà installé.

## En savoir plus

- [Architecture](docs/architecture.md)
- [Identité visuelle](docs/identite.md)
- [Sécurité](docs/securite.md)
- [Mise en ligne](docs/mise-en-ligne.md)
- [Sauvegarde et restauration](docs/sauvegarde.md)
