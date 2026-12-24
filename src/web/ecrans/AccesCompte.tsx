import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ajouterCle, avecPreuve, envoyer, lire, messageErreur } from '../api.ts';

interface Securite {
  cles: { id: string; nom: string; creeLe: string; utiliseeLe: string | null }[];
  appareils: { id: string; appareil: string; vueLe: string; actuel: boolean }[];
  codesRestants: number;
  journal: { id: string; action: string; detail: string | null; le: string }[];
}

const ACTIONS: Record<string, string> = {
  'compte.cree': 'Compte créé', 'connexion.cle': "Connexion par clé d'accès", 'connexion.secours': 'Connexion par code de secours', deconnexion: 'Déconnexion',
  'appareil.deconnecte': 'Appareil déconnecté', 'cle.ajoutee': "Clé d'accès ajoutée", 'cle.supprimee': "Clé d'accès supprimée", 'codes.renouveles': 'Codes de secours renouvelés',
  export: 'Données exportées', 'fiche.supprimee': 'Fiche mise à la corbeille', 'fiche.restauree': 'Fiche restaurée', 'corbeille.videe': 'Corbeille vidée',
};
const quand = (d: string) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export type Agir = (faire: () => Promise<unknown>, succes?: string) => void;

/** Clés d'accès, codes de secours, appareils connectés et opérations récentes. `children` se place avant les opérations. */
export function AccesCompte({ surCodes, children }: { surCodes: (codes: string[]) => void; children?: (agir: Agir) => ReactNode }) {
  const [s, setS] = useState<Securite | null>(null);
  const [message, setMessage] = useState('');
  const [confirmer, setConfirmer] = useState<string | null>(null);

  const relire = useCallback(() => lire<Securite>('/securite').then(setS, (e) => setMessage(messageErreur(e))), []);
  useEffect(() => void relire(), [relire]);
  const agir: Agir = (faire, succes = '') => void (async () => {
    setMessage('');
    setConfirmer(null);
    try { await faire(); setMessage(succes); await relire(); } catch (e) { setMessage(messageErreur(e)); }
  })();
  /** Premier appui : demande de confirmation. Second appui : action. */
  const apresConfirmation = (cle: string, faire: () => void) => () => (confirmer === cle ? faire() : setConfirmer(cle));

  return (
    <>
      {message && <p role="alert" className="alerte">{message}</p>}
      {s && <>
        <section className="section"><h2>Clés d'accès</h2><div className="carte">
          {s.cles.map((k) => <div className="ligne" key={k.id}><div><strong>{k.nom}</strong><p className="discret">{k.utiliseeLe ? `Utilisée le ${quand(k.utiliseeLe)}` : `Ajoutée le ${quand(k.creeLe)}`}</p></div>
            {s.cles.length > 1 && <button type="button" className="bouton" onClick={apresConfirmation(k.id, () => agir(() => avecPreuve(() => envoyer('/cles/supprimer', { id: k.id })), "Clé d'accès supprimée."))}>{confirmer === k.id ? 'Confirmer' : 'Supprimer'}</button>}</div>)}
          {s.cles.length === 1 && <p className="discret">Ajoutez une clé sur un deuxième appareil pour ne pas dépendre d'un seul.</p>}
          <button type="button" className="bouton principal" onClick={() => agir(ajouterCle, "Clé d'accès ajoutée.")}>Ajouter une clé d'accès</button>
        </div></section>
        <section className="section"><h2>Codes de secours</h2><div className="carte">
          <p>{s.codesRestants > 1 ? `${s.codesRestants} codes encore utilisables` : s.codesRestants === 1 ? 'Un seul code encore utilisable' : 'Aucun code utilisable'}</p>
          {confirmer === 'codes' && <p className="alerte">Les anciens codes ne fonctionneront plus.</p>}
          <button type="button" className="bouton" onClick={apresConfirmation('codes', () => agir(async () => surCodes((await avecPreuve(() => envoyer<{ codes: string[] }>('/codes'))).codes)))}>{confirmer === 'codes' ? 'Confirmer le renouvellement' : 'Renouveler les codes'}</button>
        </div></section>
        <section className="section"><h2>Appareils connectés</h2><div className="carte">
          {s.appareils.map((a) => <div className="ligne" key={a.id}><div><strong>{a.appareil}</strong><p className="discret">{a.actuel ? 'Cet appareil' : `Vu le ${quand(a.vueLe)}`}</p></div>
            {!a.actuel && <button type="button" className="bouton" onClick={apresConfirmation(a.id, () => agir(() => envoyer('/appareils/deconnecter', { id: a.id }), 'Appareil déconnecté.'))}>{confirmer === a.id ? 'Confirmer' : 'Déconnecter'}</button>}</div>)}
        </div></section>
        {children?.(agir)}
        <section className="section"><h2>Opérations récentes</h2><ul className="carte">{s.journal.map((j) => <li key={j.id}>{ACTIONS[j.action] ?? j.action}<p className="discret">{quand(j.le)}{j.detail && !j.action.startsWith('fiche') ? `, ${j.detail}` : ''}</p></li>)}</ul></section>
      </>}
    </>
  );
}
