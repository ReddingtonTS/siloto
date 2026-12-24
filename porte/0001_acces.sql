-- Accès à Siloto, et rien d'autre : aucune donnée personnelle n'est dans cette base, à part les prénoms.
-- Dates en millisecondes depuis 1970.
-- Deux personnes au maximum, et la base elle-même l'impose : 1 est le compte principal, 2 le compte invité.
CREATE TABLE comptes (id INTEGER PRIMARY KEY CHECK (id IN (1, 2)), nom TEXT NOT NULL, identifiant TEXT NOT NULL, creeLe INTEGER NOT NULL);
CREATE TABLE invitations (id INTEGER PRIMARY KEY CHECK (id = 2), empreinte TEXT NOT NULL, expireLe INTEGER NOT NULL);
CREATE TABLE cles (id TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes (id), clePublique TEXT NOT NULL, compteur INTEGER NOT NULL, transports TEXT NOT NULL, nom TEXT NOT NULL, creeLe INTEGER NOT NULL, utiliseeLe INTEGER);
CREATE TABLE codes (empreinte TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes (id), utiliseLe INTEGER);
CREATE TABLE sessions (id TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes (id), cle TEXT, empreinte TEXT NOT NULL UNIQUE, appareil TEXT NOT NULL, creeLe INTEGER NOT NULL, vueLe INTEGER NOT NULL, prouveeLe INTEGER NOT NULL, expireLe INTEGER NOT NULL);
CREATE TABLE defis (empreinte TEXT PRIMARY KEY, expireLe INTEGER NOT NULL);
-- Essais de connexion récents par provenance. La provenance est une empreinte, jamais une adresse lisible.
CREATE TABLE tentatives (provenance TEXT PRIMARY KEY, nombre INTEGER NOT NULL, finLe INTEGER NOT NULL);
CREATE TABLE journal (id TEXT PRIMARY KEY, compte INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT, le INTEGER NOT NULL);
CREATE INDEX journal_le ON journal (le);
