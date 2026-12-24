-- Les données du compte, chiffrées sur l'appareil avant l'envoi. Le serveur n'a ni la clé, ni le mot de passe qui l'ouvre.
-- Clé du compte, chiffrée par le mot de passe. `rev` numérote chaque écriture, pour que les appareils demandent seulement ce qui a changé.
CREATE TABLE trousseaux (compte INTEGER PRIMARY KEY REFERENCES comptes (id), id TEXT NOT NULL, enveloppe TEXT NOT NULL, modifieLe INTEGER NOT NULL, rev INTEGER NOT NULL DEFAULT 0);
-- La même clé, chiffrée par un code de secours créé sur l'appareil. Vide pour un code d'avant : il ouvre la connexion, pas les données.
ALTER TABLE codes ADD COLUMN enveloppe TEXT;
-- Une fiche par ligne, sous un nom qui ne dit rien. `precedente` est la version que l'appareil connaissait : si une autre est arrivée entre-temps, l'écriture est refusée.
CREATE TABLE objets (compte INTEGER NOT NULL REFERENCES comptes (id), cle TEXT NOT NULL, rev INTEGER NOT NULL, precedente INTEGER NOT NULL, contenu TEXT NOT NULL, PRIMARY KEY (compte, cle));
CREATE INDEX objets_rev ON objets (compte, rev);
-- Livres et documents, chiffrés puis coupés en morceaux.
CREATE TABLE morceaux (compte INTEGER NOT NULL REFERENCES comptes (id), cle TEXT NOT NULL, taille INTEGER NOT NULL, contenu TEXT NOT NULL, PRIMARY KEY (compte, cle));
