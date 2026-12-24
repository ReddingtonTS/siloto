#!/usr/bin/env bash
# Certificat jetable pour « https://localhost », reconnu seulement par la version de test compilée ensuite. Rien de cela n'entre dans le dépôt.
set -euo pipefail
d=${1:?dossier du certificat}; t=android/app/src/debug
mkdir -p "$d" $t/res/raw $t/res/xml
openssl req -x509 -newkey rsa:2048 -nodes -days 60 -subj /CN=Essai -keyout "$d/autorite.key" -out "$d/autorite.pem" -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign
openssl req -newkey rsa:2048 -nodes -subj /CN=localhost -keyout "$d/site.key" -out "$d/site.csr"
openssl x509 -req -in "$d/site.csr" -CA "$d/autorite.pem" -CAkey "$d/autorite.key" -CAcreateserial -days 60 -out "$d/site.pem" \
  -extfile <(printf 'subjectAltName=DNS:localhost\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n')
cp "$d/autorite.pem" $t/res/raw/autorite_essai.pem
cat > $t/res/xml/reseau.xml <<'X'
<?xml version="1.0" encoding="utf-8"?>
<network-security-config><debug-overrides><trust-anchors><certificates src="@raw/autorite_essai" /></trust-anchors></debug-overrides></network-security-config>
X
cat > $t/AndroidManifest.xml <<'X'
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:networkSecurityConfig="@xml/reseau" /></manifest>
X
