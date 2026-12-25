import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ErreurReseau, ErreurServeur } from '../api.ts';
import { lireMeta, local } from '../base-locale.ts';
import { activerRappels, arreterRappels, essayerRappel, MASQUES, masquerTexte, possible, VOULUS, type Possible } from '../rappels-fermes.ts';
import { resteOuvert } from '../verrou/confiance.ts';

const IMPOSSIBLE: Record<Exclude<Possible, 'oui'>, string> = {
  application: "L'application Android de Siloto ne les propose pas. Ouvrez Siloto dans Chrome sur cet appareil pour les recevoir.",
  installer: "Sur iPhone et iPad, ajoutez d'abord Siloto à l'écran d'accueil : dans Safari, Partager, puis « Sur l'écran d'accueil ». Ouvrez-le ensuite par son icône.",
  non: 'Ce navigateur ne propose pas de notifications.',
};
const dire = (e: unknown) => (e instanceof ErreurReseau || e instanceof ErreurServeur ? e.message : "Le service de notification de ce navigateur n'a pas répondu. Vérifiez le réseau, puis réessayez.");

/** Une ligne pour les Réglages, lue même quand le pli est fermé. */
export function EtatRappelsFermes() {
  const actifs = useLiveQuery(() => lireMeta<boolean>(local, VOULUS), []);
  return <>{actifs && possible() === 'oui' && Notification.permission === 'granted' ? 'Activés sur cet appareil' : 'Désactivés sur cet appareil'}</>;
}

export function RappelsFermes() {
  const p = possible(), etat = useLiveQuery(async () => ({ voulus: (await lireMeta<boolean>(local, VOULUS)) === true, masques: (await lireMeta<boolean>(local, MASQUES)) === true, ouvert: await resteOuvert(local) }), []);
  const [occupe, setOccupe] = useState(false), [message, setMessage] = useState<{ texte: string; erreur?: boolean }>();
  if (p !== 'oui') return <p>{IMPOSSIBLE[p]}</p>;
  if (!etat) return null;
  const refuse = Notification.permission === 'denied', actifs = etat.voulus && Notification.permission === 'granted';
  const agir = (faire: () => Promise<string>) => { setOccupe(true); setMessage(undefined); void faire().then((texte) => setMessage(texte ? { texte } : undefined), (e) => setMessage({ texte: dire(e), erreur: true })).finally(() => setOccupe(false)); };
  return (
    <>
      <p>Vos rappels de Famille, du Planning et des jeûnes arrivent à l'heure choisie, même quand Siloto est fermé.</p>
      <label className="case"><input type="checkbox" checked={actifs} disabled={occupe || (refuse && !actifs)} onChange={() => agir(async () => (actifs ? (await arreterRappels(), '') : (await activerRappels()) === 'active' ? 'Cet appareil est prêt.' : "L'autorisation n'a pas été donnée. Rien n'est activé."))} />Recevoir les rappels sur cet appareil</label>
      {refuse && <p className="alerte">Les notifications de Siloto sont refusées sur cet appareil. Ce choix se change dans les réglages du navigateur ou de l'appareil.</p>}
      {actifs && <>
        <label className="case"><input type="checkbox" checked={etat.ouvert && !etat.masques} disabled={!etat.ouvert} onChange={(e) => void masquerTexte(!e.target.checked)} />Afficher le texte du rappel</label>
        <p className="discret">{etat.ouvert ? 'Décoché, la notification dit seulement que vous avez un rappel. Le texte peut se lire sur un écran verrouillé, selon les réglages de l’appareil.' : 'Cet appareil demande le mot de passe à chaque ouverture : la notification dit donc seulement que vous avez un rappel.'}</p>
        <div className="actions"><button type="button" className="bouton" disabled={occupe} onClick={() => agir(async () => { await essayerRappel(); return 'Fermez Siloto : un rappel d’essai arrive dans une à deux minutes sur vos appareils activés.'; })}>Essayer</button></div>
      </>}
      {message && <p role={message.erreur ? 'alert' : 'status'} className={message.erreur ? 'alerte' : 'discret'}>{message.texte}</p>}
      <p className="discret">Le serveur et le service de notification du navigateur savent à quelle heure un rappel part, jamais ce qu'il dit : son texte est chiffré.</p>
      <p className="discret">À activer sur chaque appareil. Un rappel peut avoir une ou deux minutes de retard. Sur ordinateur, le navigateur doit être lancé. Sur Android, si rien n'arrive, autorisez Chrome à fonctionner en arrière-plan dans les réglages de batterie.</p>
    </>
  );
}
