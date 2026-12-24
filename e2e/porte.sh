#!/usr/bin/env bash
# Version protégée dans le moteur de Cloudflare, sur cet ordinateur : aucun compte, rien n'est mis en ligne (lancer « npm run build:protegee » avant).
set -euo pipefail
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
export WRANGLER_SEND_METRICS=false CI=1
npx wrangler d1 migrations apply siloto-acces -c wrangler.protegee.jsonc --local --persist-to "$t"
npx wrangler dev -c wrangler.protegee.jsonc --local --persist-to "$t" --ip 127.0.0.1 --port "$PORT" --show-interactive-dev-session=false \
  --var "ORIGINE:$ORIGINE" --var "SECRET_SESSION:$SECRET_SESSION" --var "CODE_INSTALLATION:$CODE_INSTALLATION"
