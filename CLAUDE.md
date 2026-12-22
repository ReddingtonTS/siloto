# Siloto

Lire `docs/architecture.md` avant de modifier la synchronisation, `docs/securite.md` avant de toucher à l'accès, et `docs/coran.md` avant de toucher au texte du Coran.

- Code, commentaires et interface en français. Formulations neutres, vouvoiement.
- Aucun service payant, compte externe ou mise en production sans accord explicite. Aucun déploiement automatique.
- Migrations destructives et opérations irréversibles : confirmation explicite d'abord.
- Jamais de fausses données ni de module annoncé mais absent dans l'interface. Un champ vide se dit « Non renseigné », jamais zéro.
- Aucun ton culpabilisant. Contenu religieux toujours accompagné de sa source.
- Un nouveau module commence par un schéma dans `src/partage/types-fiches.ts`.
- La version publiée est celle sans compte (`src/web/sans-compte`). Elle ne doit jamais envoyer de données.
- Le dépôt est public : aucune information personnelle dans le code, les essais ou les messages.
- Avant d'envoyer : `npm run build:sans-compte`, `npm run test:e2e:sans-compte`, `npm run types`, `npm test`, `npm run test:sauvegarde`, `npm run build`, `npm run test:e2e`.
