import { useCallback, useEffect, useState } from 'react';
import { ajouterCle, avecPreuve, envoyer, exporter, lire, messageErreur } from '../api.ts';
import { local, viderAppareil, type Conflit } from '../base-locale.ts';
import { lancerSynchro, useConflits, useEnAttente } from '../etat.ts';
import { resoudre } from '../synchro.ts';
import { EtatSynchro } from './Accueil.tsx';
import { CodesSecours } from './Seuil.tsx';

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
const CHAMPS: Record<string, string> = { texte: 'Idée', note: 'Note', lien: 'Lien', epinglee: 'Épinglée' };
const montrer = (v: unknown) => (v === null || v === undefined || v === '' ? 'Non renseigné' : v === true ? 'Oui' : v === false ? 'Non' : typeof v === 'string' ? v : JSON.stringify(v));

function AVerifier({ c }: { c: Conflit }) {
  const choisir = (g: 'appareil' | 'serveur') => void resoudre(local, c, g).then(lancerSynchro);
  if (c.raison) return (
    <div className="carte"><p><strong>Saisie refusée</strong><br />{montrer((c.valeurAppareil as { texte?: string }).texte ?? c.valeurAppareil)}</p>
      <p className="discret">{c.raison}</p><button type="button" className="bouton" onClick={() => choisir('serveur')}>J'ai noté, retirer</button></div>
  );
  return (
    <div className="carte">
      <strong>{CHAMPS[c.champ!] ?? c.champ}</strong>
      <div><p className="discret">Sur cet appareil</p><p>{montrer(c.valeurAppareil)}</p></div>
      <div><p className="discret">Sur un autre appareil</p><p>{montrer(c.valeurServeur)}</p></div>
      <div className="actions"><button type="button" className="bouton" onClick={() => choisir('appareil')}>Garder celle d'ici</button><button type="button" className="bouton" onClick={() => choisir('serveur')}>Garder l'autre</button></div>
    </div>
  );
}

export function Theme() {
  const [t, setT] = useState(document.documentElement.dataset.theme ?? 'auto');
  const choisir = (v: string) => {
    setT(v);
    if (v === 'auto') { delete document.documentElement.dataset.theme; localStorage.removeItem('siloto-theme'); }
    else { document.documentElement.dataset.theme = v; localStorage.setItem('siloto-theme', v); }
  };
  return <div className="filtres" role="group" aria-label="Thème">{[['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([v, n]) => <button key={v} type="button" className="bouton" aria-pressed={t === v} onClick={() => choisir(v!)}>{n}</button>)}</div>;
}

export function Reglages({ deconnecte }: { deconnecte: () => void }) {
  const [s, setS] = useState<Securite | null>(null);
  const [message, setMessage] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirmer, setConfirmer] = useState<string | null>(null);
  const conflits = useConflits();
  const attente = useEnAttente();

  const relire = useCallback(() => lire<Securite>('/securite').then(setS, (e) => setMessage(messageErreur(e))), []);
  useEffect(() => void relire(), [relire]);
  const agir = (faire: () => Promise<unknown>, succes = '') => void (async () => {
    setMessage('');
    setConfirmer(null);
    try { await faire(); setMessage(succes); await relire(); } catch (e) { setMessage(messageErreur(e)); }
  })();
  /** Premier appui : demande de confirmation. Second appui : action. */
  const apresConfirmation = (cle: string, faire: () => void) => () => (confirmer === cle ? faire() : setConfirmer(cle));

  if (codes) return <main className="page"><CodesSecours codes={codes} suite={() => { setCodes(null); void relire(); }} /></main>;

  return (
    <main className="page">
      <div className="tete"><h1>Réglages</h1></div>
      {conflits.length > 0 && <section className="section"><h2>À vérifier</h2>{conflits.map((c) => <AVerifier key={c.id} c={c} />)}</section>}
      <section className="section"><h2>Apparence</h2><Theme /></section>
      <section className="section"><h2>Synchronisation</h2><div className="carte"><div className="ligne"><EtatSynchro /><button type="button" className="bouton" onClick={() => void lancerSynchro()}>Actualiser</button></div></div></section>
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
          <button type="button" className="bouton" onClick={apresConfirmation('codes', () => agir(async () => setCodes((await avecPreuve(() => envoyer<{ codes: string[] }>('/codes'))).codes)))}>{confirmer === 'codes' ? 'Confirmer le renouvellement' : 'Renouveler les codes'}</button>
        </div></section>
        <section className="section"><h2>Appareils connectés</h2><div className="carte">
          {s.appareils.map((a) => <div className="ligne" key={a.id}><div><strong>{a.appareil}</strong><p className="discret">{a.actuel ? 'Cet appareil' : `Vu le ${quand(a.vueLe)}`}</p></div>
            {!a.actuel && <button type="button" className="bouton" onClick={apresConfirmation(a.id, () => agir(() => envoyer('/appareils/deconnecter', { id: a.id }), 'Appareil déconnecté.'))}>{confirmer === a.id ? 'Confirmer' : 'Déconnecter'}</button>}</div>)}
        </div></section>
        <section className="section"><h2>Vos données</h2><div className="carte">
          <p>L'export n'est pas chiffré. Rangez-le dans un endroit sûr.</p>
          <div className="actions"><button type="button" className="bouton" onClick={() => agir(() => exporter({ format: 'json' }))}>Tout exporter (JSON)</button><button type="button" className="bouton" onClick={() => agir(() => exporter({ format: 'csv', type: 'idee' }))}>Idées (CSV)</button></div>
        </div></section>
        <section className="section"><h2>Opérations récentes</h2><ul className="carte">{s.journal.map((j) => <li key={j.id}>{ACTIONS[j.action] ?? j.action}<p className="discret">{quand(j.le)}{j.detail && !j.action.startsWith('fiche') ? `, ${j.detail}` : ''}</p></li>)}</ul></section>
      </>}
      <section className="section">
        {confirmer === 'sortie' && <p className="alerte">{attente || conflits.length ? 'Des saisies de cet appareil ne sont pas encore enregistrées ailleurs. Elles seront perdues.' : 'Les données seront effacées de cet appareil et resteront sur le serveur.'}</p>}
        <button type="button" className="bouton" onClick={apresConfirmation('sortie', () => agir(async () => { await envoyer('/deconnexion'); await viderAppareil(local, true); deconnecte(); }))}>{confirmer === 'sortie' ? 'Confirmer la déconnexion' : 'Se déconnecter de cet appareil'}</button>
      </section>
    </main>
  );
}
