import { lazy, Suspense, useState } from 'react';
import { envoyer, exporter, messageErreur } from '../api.ts';
import { local, viderAppareil, type Conflit } from '../base-locale.ts';
import { lancerSynchro, useConflits, useEnAttente } from '../etat.ts';
import { resoudre } from '../synchro.ts';
import { Entete } from '../decor.tsx';
import { EtatSynchro } from './Notifications.tsx';
import { AnciennesRubriques } from '../sans-compte/AnciennesRubriques.tsx';
import { AccesCompte } from './AccesCompte.tsx';
import { Theme } from './Apparence.tsx';
import { CodesSecours } from './Seuil.tsx';

const SourcesCoran = lazy(() => import('./religion/SourcesCoran.tsx'));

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

export function Reglages({ deconnecte }: { deconnecte: () => void }) {
  const [message, setMessage] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [sortie, setSortie] = useState(false);
  const conflits = useConflits();
  const attente = useEnAttente();

  /** Premier appui : demande de confirmation. Second appui : sortie. */
  const sortir = async () => {
    if (!sortie) return setSortie(true);
    try { await envoyer('/deconnexion'); await viderAppareil(local, true); deconnecte(); } catch (e) { setMessage(messageErreur(e)); }
  };

  if (codes) return <main className="page"><CodesSecours codes={codes} suite={() => setCodes(null)} /></main>;

  return (
    <main className="page reglages">
      <Entete teinte="siloto" icone="reglages" titre="Réglages" />
      {conflits.length > 0 && <section className="section"><h2>À vérifier</h2>{conflits.map((c) => <AVerifier key={c.id} c={c} />)}</section>}
      <section className="section"><h2>Apparence</h2><Theme /></section>
      <section className="section"><h2>Synchronisation</h2><div className="carte"><div className="ligne"><EtatSynchro /><button type="button" className="bouton" onClick={() => void lancerSynchro()}>Actualiser</button></div></div></section>
      <AccesCompte surCodes={setCodes}>{(agir) => (
        <section className="section"><h2>Vos données</h2><div className="carte">
          <p>L'export n'est pas chiffré. Rangez-le dans un endroit sûr.</p>
          <div className="actions"><button type="button" className="bouton" onClick={() => agir(() => exporter({ format: 'json' }))}>Tout exporter (JSON)</button></div>
        </div></section>
      )}</AccesCompte>
      <section className="section" id="coran"><h2>Sources et références coraniques</h2><Suspense fallback={null}><SourcesCoran /></Suspense></section>
      <AnciennesRubriques />
      <section className="section">
        {message && <p role="alert" className="alerte">{message}</p>}
        {sortie && <p className="alerte">{attente || conflits.length ? 'Des saisies de cet appareil ne sont pas encore enregistrées ailleurs. Elles seront perdues.' : 'Les données seront effacées de cet appareil et resteront sur le serveur.'}</p>}
        <button type="button" className="bouton" onClick={() => void sortir()}>{sortie ? 'Confirmer la déconnexion' : 'Se déconnecter de cet appareil'}</button>
      </section>
    </main>
  );
}
