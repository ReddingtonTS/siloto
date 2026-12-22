# Mise en ligne

Elle se lance à la main : dépôt GitHub, onglet Actions, « Mettre en ligne », « Run workflow ». Les tests passent d'abord, puis les migrations, puis l'envoi chez Cloudflare. L'adresse s'affiche à la fin.

| Secret GitHub | Origine |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Jeton Cloudflare créé avec le modèle « Edit Cloudflare Workers » |
| `CLOUDFLARE_ACCOUNT_ID` | Identifiant du compte Cloudflare |
| `DATABASE_URL` | Adresse de connexion directe de Neon, sans `-pooler` |
| `CODE_INSTALLATION` | Phrase choisie, au moins 20 caractères, demandée une seule fois dans Siloto |

Les clés d'accès sont liées à l'adresse du site. Si elle change, il faudra entrer avec un code de secours puis ajouter une nouvelle clé.
