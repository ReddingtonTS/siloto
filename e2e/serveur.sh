#!/usr/bin/env bash
# Base de test neuve, puis Siloto tel qu'il sera construit (lancer « npm run build » avant).
set -euo pipefail
s=${SERVEUR_TEST:-postgres://siloto:siloto@127.0.0.1:5432}
psql "$s/postgres" -Xq -c 'drop database if exists siloto_e2e with (force)' -c 'create database siloto_e2e'
export DATABASE_URL=$s/siloto_e2e
node --import tsx scripts/migrer.ts
if [ "${MOTEUR:-node}" = cloudflare ]; then
  # Le moteur de Cloudflare, sur cet ordinateur : aucun compte, rien n'est mis en ligne.
  exec npx wrangler dev --local --ip 127.0.0.1 --port "$PORT" --show-interactive-dev-session=false \
    --var "DATABASE_URL:$DATABASE_URL" --var "ORIGINE:$ORIGINE" --var "SECRET_SESSION:$SECRET_SESSION" --var "CODE_INSTALLATION:$CODE_INSTALLATION"
fi
exec node --import tsx src/api/serveur-node.ts
