#!/usr/bin/env bash
# Vérifie une sauvegarde complète puis sa restauration, avec des données fictives.
# SERVEUR_TEST : adresse d'un serveur PostgreSQL de test, sans nom de base (ex. postgres://siloto:siloto@127.0.0.1:5432)
set -euo pipefail
cd "$(dirname "$0")/.."
s=${SERVEUR_TEST:-postgres://siloto:siloto@127.0.0.1:5432}
a=siloto_sauv_$$ b=siloto_rest_$$ t=$(mktemp -d)
sql() { psql "$s/$1" -XAtq -v ON_ERROR_STOP=1 -c "$2"; }
trap 'sql postgres "drop database if exists $a"; sql postgres "drop database if exists $b"; rm -rf "$t"' EXIT
sql postgres "create database $a"; sql postgres "create database $b"
DATABASE_URL=$s/$a node --import tsx scripts/migrer.ts
sql $a "insert into fiches(id,type,champs,versions,rev) select gen_random_uuid(),'idee',jsonb_build_object('texte','Idée n° '||i||' é€','creeLe','2026-12-22T00:00:00Z'),'{\"texte\":1}',i from generate_series(1,500) i; update etat_synchro set rev=500; insert into sessions values (gen_random_uuid(),'x','Essai',now(),now(),now(),now()+interval '1 day')"
age-keygen -o "$t/cle" 2>/dev/null
CLE_PUBLIQUE=$(age-keygen -y "$t/cle") DATABASE_URL=$s/$a scripts/sauvegarder.sh "$t/s.age"
! grep -aq 'Idée n°' "$t/s.age" || { echo "ÉCHEC : la sauvegarde est lisible"; exit 1; }
CLE_PRIVEE=$t/cle DATABASE_URL=$s/$b scripts/restaurer.sh "$t/s.age"
q="select md5(string_agg(f::text, '|' order by id)) from fiches f"
[ "$(sql $a "$q")" = "$(sql $b "$q")" ] || { echo "ÉCHEC : les données diffèrent"; exit 1; }
[ "$(sql $a 'select epoque from etat_synchro')" != "$(sql $b 'select epoque from etat_synchro')" ] || { echo "ÉCHEC : époque inchangée"; exit 1; }
[ "$(sql $b 'select count(*) from sessions')" = 0 ] || { echo "ÉCHEC : sessions conservées"; exit 1; }
if CLE_PRIVEE=$t/cle DATABASE_URL=$s/$b scripts/restaurer.sh "$t/s.age" 2>/dev/null; then echo "ÉCHEC : base non vide écrasée"; exit 1; fi
DATABASE_URL=$s/$b node --import tsx scripts/migrer.ts
echo "Sauvegarde et restauration vérifiées : 500 fiches identiques."
