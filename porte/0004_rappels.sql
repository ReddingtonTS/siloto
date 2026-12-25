-- Rappels reçus même quand Siloto est fermé. Le serveur connaît l'heure d'un rappel, jamais son texte ni sa rubrique.
-- Signature des envois, demandée par les services de notification. Créée une seule fois : en changer couperait tous les appareils.
CREATE TABLE signature (id INTEGER PRIMARY KEY CHECK (id = 1), publique TEXT NOT NULL, privee TEXT NOT NULL);
-- Où prévenir un appareil. Lié à sa session : un appareil déconnecté ne reçoit plus rien.
CREATE TABLE abonnements (session TEXT PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE, compte INTEGER NOT NULL REFERENCES comptes (id), adresse TEXT NOT NULL UNIQUE, cle TEXT NOT NULL, secret TEXT NOT NULL, sauf TEXT NOT NULL);
-- Les prochains rappels, chiffrés par l'appareil. `groupe` est un code opaque, pour les appareils qui n'en veulent qu'une partie. Une ligne est effacée dès que son heure arrive.
CREATE TABLE rappels (compte INTEGER NOT NULL REFERENCES comptes (id), cle TEXT NOT NULL, groupe TEXT NOT NULL, quand INTEGER NOT NULL, contenu TEXT NOT NULL, PRIMARY KEY (compte, cle));
CREATE INDEX rappels_quand ON rappels (quand);
