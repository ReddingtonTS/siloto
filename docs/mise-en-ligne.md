# Mise en ligne

## Version utilisée : sans compte

GitHub, onglet Actions, « Publier Siloto », « Run workflow ». Les fichiers de l'application sont servis par GitHub Pages. Aucune donnée personnelle n'y passe.

## Version protégée, en ligne à une adresse d'essai seulement

`wrangler.protegee.jsonc` décrit l'hébergement : Cloudflare Workers pour les fichiers et la porte, D1 pour les accès et les données chiffrées. Rien n'est à lancer avant l'accord de la personne propriétaire.

### Essai à une adresse séparée

`scripts/essai-en-ligne.ts` crée `siloto-essai` (application et base d'accès), y déroule le parcours complet avec des données fictives, puis vide ses accès. Il ne part que lorsque la branche `essai-en-ligne` est envoyée. Si un compte d'essai existe déjà, il met seulement l'application à jour et garde les comptes, les clés, les codes et les données chiffrées. Les nouvelles tables (`porte/0003_compte_synchronise.sql`, `porte/0004_rappels.sql`) s'ajoutent sans toucher aux anciennes. Le réveil de chaque minute, pour les rappels, reste dans l'offre gratuite : un seul par application, sur cinq permis.

| Secret GitHub | Origine |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Jeton créé avec le modèle « Edit Cloudflare Workers », plus l'autorisation « D1 : Edit » |
| `CODE_INSTALLATION` | Phrase choisie, au moins 20 caractères |

Contrôle sans compte ni envoi : `npm run build:protegee && npx tsx scripts/essai-en-ligne.ts --apercu`.

### Version définitive

Envoyer la branche `version-definitive` crée de la même façon `siloto`, avec sa propre base : l'essai, ses comptes et ses données fictives n'y passent pas. Le premier envoi déroule le parcours complet puis vide la base : n'y créer le compte qu'une fois l'envoi terminé. Ensuite, chaque envoi met seulement l'application à jour. Avec l'accord de la personne propriétaire seulement.

### Passer de la version actuelle à la version protégée

1. Sur chaque appareil, dans la version actuelle : Réglages, « Faire une copie ». Ranger le fichier hors de l'appareil.
2. À la nouvelle adresse, sur le premier appareil : créer le compte, puis « J'ai déjà une copie ». Sur les suivants : se connecter, puis Réglages, « Reprendre une copie ». Chaque copie s'ajoute au même compte. « Vérifier sans rien changer » ouvre la copie et dit ce qu'elle contient. « Reprendre cette copie » la reprend.
3. Comparer quelques écrans avec l'ancienne version, puis utiliser seulement la nouvelle.
4. Garder les copies et ne pas effacer l'ancienne version : ses données restent dans le navigateur, sans changement.

Retour en arrière : l'ancienne version garde ses données. Elle reprend une copie de la nouvelle seulement si celle-ci ne contient aucune saisie d'un type récent (corrections, imports bancaires, ajustements, carnet de dons, zakat) ni champ récent. Sinon elle la refuse sans rien modifier. Pour cette raison, publier d'abord la refonte de Finances sur la version sans compte rend le retour possible avec toutes les saisies.

### Sur un téléphone Android

Le plus simple : ouvrir l'adresse dans Chrome, saisir le mot de passe, puis menu de Chrome, « Installer l'application ». La clé y est moins bien protégée que dans l'application Android (voir `docs/securite.md`).

### Application Android, facultative

`gradle -p android assembleDebug` compile la version de test (Java 17 ou plus, SDK Android). Envoyer la branche `essai-android` la compile sur GitHub et l'essaie sur un téléphone simulé, sans rien publier. Pour un vrai téléphone, il faut une version signée avec une clé stable et gardée hors du dépôt : sans cette même clé, Android refuse une mise à jour et oblige à désinstaller, ce qui efface les données de l'application. La clé existe, hors du dépôt et hors de GitHub. En garder une copie en lieu sûr.

Pour signer : compiler avec `gradle -p android assembleRelease`, puis `apksigner sign --ks <clé> --ks-key-alias siloto --out siloto.apk android/app/build/outputs/apk/release/app-release-unsigned.apk`. L'essai sur GitHub compile et ouvre aussi cette version, signée avec une clé jetable, et donne dans son journal le fichier à signer.

Google étend en 2027 son contrôle de l'identité des développeurs à tous les pays (source : [questions fréquentes, Android](https://developer.android.com/developer-verification/guides/faq)). Une application installée hors magasin demandera alors un réglage à faire une fois, avec un jour d'attente, ou un compte développeur à diffusion limitée, annoncé gratuit.

### Rendre le dépôt privé

Avec un compte GitHub gratuit, GitHub Pages est retiré dès que le dépôt devient privé : l'adresse actuelle cesse de répondre. À faire seulement quand la version protégée est utilisée sur tous les appareils.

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
