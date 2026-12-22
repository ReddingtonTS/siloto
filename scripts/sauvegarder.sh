#!/usr/bin/env bash
# Sauvegarde chiffrée de la base. Usage : DATABASE_URL=… CLE_PUBLIQUE=age1… scripts/sauvegarder.sh fichier.age
# Seule la clé publique est nécessaire ici : ce script ne peut pas relire ce qu'il produit.
set -euo pipefail
: "${DATABASE_URL:?}" "${CLE_PUBLIQUE:?}"
sortie=${1:?Indiquer le fichier à créer}
[ ! -e "$sortie" ] || { echo "Le fichier $sortie existe déjà." >&2; exit 1; }
umask 077
trap 'rm -f "$sortie.partiel"' EXIT
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" | age -r "$CLE_PUBLIQUE" -o "$sortie.partiel"
mv "$sortie.partiel" "$sortie"
echo "Sauvegarde créée : $sortie"
