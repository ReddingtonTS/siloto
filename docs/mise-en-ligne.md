# Mise en ligne

## Version utilisée : sans compte

GitHub, onglet Actions, « Publier Siloto », « Run workflow ». Les fichiers de l'application sont servis par GitHub Pages. Aucune donnée personnelle n'y passe.

## Version protégée, pas encore en ligne

`wrangler.protegee.jsonc` décrit l'hébergement : Cloudflare Workers pour les fichiers et la porte, D1 pour les accès. Il manque la création de la base, son identifiant, et une publication à la main depuis GitHub. Rien n'est à lancer avant l'accord de la personne propriétaire.

Essai sur un ordinateur, sans compte : `npm run build:protegee && npm run test:e2e:protegee`.

Changer d'adresse ne déplace pas les données : faire une copie sur l'ancienne, puis la reprendre sur la nouvelle.

## Version avec comptes, en réserve

Elle se lance à la main : dépôt GitHub, onglet Actions, « Version avec comptes (non utilisée) », « Run workflow ». Les tests passent d'abord, puis les migrations, puis l'envoi chez Cloudflare. L'adresse s'affiche à la fin.

| Secret GitHub | Origine |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Jeton Cloudflare créé avec le modèle « Edit Cloudflare Workers » |
| `CLOUDFLARE_ACCOUNT_ID` | Identifiant du compte Cloudflare |
| `DATABASE_URL` | Adresse de connexion directe de Neon, sans `-pooler` |
| `CODE_INSTALLATION` | Phrase choisie, au moins 20 caractères, demandée une seule fois dans Siloto |

Les clés d'accès sont liées à l'adresse du site. Si elle change, il faudra entrer avec un code de secours puis ajouter une nouvelle clé.
