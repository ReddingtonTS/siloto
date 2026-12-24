-- Mot de passe : le serveur ne reçoit jamais le mot de passe, seulement une clé que l'appareil en tire (600 000 tours), et n'en garde que l'empreinte.
CREATE TABLE motsdepasse (compte INTEGER PRIMARY KEY REFERENCES comptes (id), empreinte TEXT NOT NULL UNIQUE, modifieLe INTEGER NOT NULL);
-- Tiré au hasard une fois pour toutes. Il est public et rend inutile tout calcul fait d'avance pour un autre site.
CREATE TABLE sel (id INTEGER PRIMARY KEY CHECK (id = 1), valeur TEXT NOT NULL);
INSERT INTO sel (id, valeur) VALUES (1, lower(hex(randomblob(16))));
