#!/usr/bin/env bash
# Restaure une sauvegarde dans une base VIDE. Usage : DATABASE_URL=… CLE_PRIVEE=chemin scripts/restaurer.sh fichier.age
set -euo pipefail
: "${DATABASE_URL:?}" "${CLE_PRIVEE:?}"
entree=${1:?Indiquer le fichier à restaurer}
n=$(psql "$DATABASE_URL" -XAtc "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")
[ "$n" = 0 ] || { echo "La base de destination n'est pas vide : rien n'a été modifié." >&2; exit 1; }
# Tout ou rien : une sauvegarde abîmée ne laisse pas de base à moitié remplie.
age -d -i "$CLE_PRIVEE" "$entree" | pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname="$DATABASE_URL"
# Nouvelle époque : les appareils relisent tout. Les sessions anciennes, peut-être révoquées depuis, sont fermées.
psql "$DATABASE_URL" -Xq -v ON_ERROR_STOP=1 -1 -c "update etat_synchro set epoque = gen_random_uuid()" -c "delete from sessions" -c "delete from defis_utilises"
echo "Restauration terminée. Chaque appareil devra se reconnecter."
