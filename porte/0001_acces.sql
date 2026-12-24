-- Accès à Siloto, et rien d'autre : aucune donnée personnelle n'est dans cette base, à part le prénom.
-- Dates en millisecondes depuis 1970.
CREATE TABLE compte (id INTEGER PRIMARY KEY CHECK (id = 1), nom TEXT NOT NULL, identifiant TEXT NOT NULL, creeLe INTEGER NOT NULL);
CREATE TABLE cles (id TEXT PRIMARY KEY, clePublique TEXT NOT NULL, compteur INTEGER NOT NULL, transports TEXT NOT NULL, nom TEXT NOT NULL, creeLe INTEGER NOT NULL, utiliseeLe INTEGER);
CREATE TABLE codes (empreinte TEXT PRIMARY KEY, utiliseLe INTEGER);
CREATE TABLE sessions (id TEXT PRIMARY KEY, empreinte TEXT NOT NULL UNIQUE, appareil TEXT NOT NULL, creeLe INTEGER NOT NULL, vueLe INTEGER NOT NULL, prouveeLe INTEGER NOT NULL, expireLe INTEGER NOT NULL);
CREATE TABLE defis (empreinte TEXT PRIMARY KEY, expireLe INTEGER NOT NULL);
CREATE TABLE journal (id TEXT PRIMARY KEY, action TEXT NOT NULL, detail TEXT, le INTEGER NOT NULL);
CREATE INDEX journal_le ON journal (le);
