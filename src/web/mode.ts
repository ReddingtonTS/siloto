/** Version choisie à la construction : « npm run build:protegee » (deux constructions : l'application, puis sa page de connexion) ou « npm run build:sans-compte ». Sinon, la version avec comptes. */
export const PROTEGEE = /^(protegee|connexion)$/.test(import.meta.env.MODE);
/** Les données restent sur l'appareil : aucun serveur ne les reçoit. */
export const SANS_COMPTE = PROTEGEE || import.meta.env.MODE === 'sans-compte';
