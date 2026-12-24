/** Version choisie à la construction : « npm run build:protegee » ou « npm run build:sans-compte ». Sinon, la version avec comptes. */
export const PROTEGEE = import.meta.env.MODE === 'protegee';
/** Les données restent sur l'appareil : aucun serveur ne les reçoit. */
export const SANS_COMPTE = PROTEGEE || import.meta.env.MODE === 'sans-compte';
