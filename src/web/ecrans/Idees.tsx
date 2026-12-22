import { useEffect, useRef, useState, type FormEvent } from 'react';
import { JOURS_CORBEILLE } from '../../partage/protocole.ts';
import type { Idee } from '../../partage/types-fiches.ts';
import type { Fiche } from '../base-locale.ts';
import { changer, saisir, useFiches } from '../etat.ts';
import { Entete, Vide } from '../decor.tsx';
import { Icone } from '../icones.tsx';

export const trier = (f: Fiche[]) =>
  [...f].sort((a, b) => Number(!!b.champs.epinglee) - Number(!!a.champs.epinglee) || String(b.champs.creeLe ?? '').localeCompare(String(a.champs.creeLe ?? '')));

const lienValable = (l: string) => /^https?:\/\//i.test(l) && URL.canParse(l);
const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function CarteIdee({ id, idee, enAttente, ouvrir }: { id: string; idee: Idee; enAttente: boolean; ouvrir?: () => void }) {
  const quand = new Date(idee.creeLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article className="papier">
      <button type="button" className="fiche" onClick={ouvrir ?? (() => { sessionStorage.setItem('siloto-ouvrir', id); location.hash = '#/idees'; })}>
        <span><strong>{idee.texte}</strong><span className="discret">{quand}{enAttente ? ', pas encore envoyée' : ''}</span></span>
        {idee.epinglee && <span className="epingle"><Icone nom="epingle" taille={18} /></span>}
      </button>
    </article>
  );
}

export function Noter() {
  const [texte, setTexte] = useState(() => sessionStorage.getItem('siloto-brouillon') ?? '');
  const changer = (t: string) => { setTexte(t); sessionStorage.setItem('siloto-brouillon', t); };
  async function envoi(e: FormEvent) {
    e.preventDefault();
    if (!texte.trim()) return;
    await saisir('idee', crypto.randomUUID(), 'modifier', { texte: texte.trim(), creeLe: new Date().toISOString() });
    changer('');
    location.hash = '#/idees';
  }
  return (
    <main className="page">
      <div className="ligne"><h1>Noter vite</h1><a className="rond" href="#/" aria-label="Fermer"><Icone nom="fermer" /></a></div>
      <form className="section noter" onSubmit={(e) => void envoi(e)}>
        <label>Votre idée<textarea className="grande" autoFocus required maxLength={5000} value={texte} onChange={(e) => changer(e.target.value)} /></label>
        <p className="discret">Rien d'autre à remplir. L'idée est gardée sur cet appareil même sans réseau.</p>
        <button className="bouton principal" disabled={!texte.trim()}>Enregistrer l'idée</button>
        <div className="autres"><p className="discret">Ou noter plutôt</p><div className="actions">
          <a className="bouton" data-m="finances" aria-label="Noter plutôt une dépense" href="#/finances/depense"><Icone nom="finances" />Une dépense</a><a className="bouton" data-m="sport" aria-label="Noter plutôt une activité" href="#/sport/ajouter"><Icone nom="sport" />Une activité</a><a className="bouton" data-m="calendrier" aria-label="Noter plutôt un événement" href="#/calendrier/nouveau"><Icone nom="calendrier" />Un événement</a>
        </div></div>
      </form>
    </main>
  );
}

type Filtre = 'toutes' | 'epinglees' | 'corbeille';

export function Idees() {
  const toutes = useFiches('idee');
  const [filtre, setFiltre] = useState<Filtre>('toutes');
  const [cherche, setCherche] = useState('');
  const [ouverte, setOuverte] = useState<string | null>(() => sessionStorage.getItem('siloto-ouvrir'));
  const [effacee, setEffacee] = useState<string | null>(null);
  useEffect(() => { sessionStorage.removeItem('siloto-ouvrir'); }, []);
  useEffect(() => {
    if (!effacee) return;
    const m = setTimeout(() => setEffacee(null), 8000);
    return () => clearTimeout(m);
  }, [effacee]);

  const vues = trier((toutes ?? []).filter((f) => {
    const i = f.champs as Idee;
    if (f.supprimee !== (filtre === 'corbeille') || (filtre === 'epinglees' && !i.epinglee)) return false;
    return plat(`${i.texte} ${i.note ?? ''} ${i.lien ?? ''}`).includes(plat(cherche.trim()));
  }));
  const fiche = toutes?.find((f) => f.id === ouverte);

  return (
    <main className="page">
      <Entete teinte="idees" icone="idee" titre="Idées" mot="Notées vite, retrouvées facilement" actions={<a className="bouton principal" href="#/noter"><Icone nom="plus" />Nouvelle idée</a>} />
      <div className="outils">
      <input type="search" aria-label="Rechercher dans vos idées" placeholder="Rechercher" value={cherche} onChange={(e) => setCherche(e.target.value)} />
      <div className="filtres" role="group" aria-label="Filtrer">
        {([['toutes', 'Toutes'], ['epinglees', 'Épinglées'], ['corbeille', 'Corbeille']] as const).map(([f, n]) => (
          <button key={f} type="button" className="bouton" aria-pressed={filtre === f} onClick={() => setFiltre(f)}>{n}</button>
        ))}
      </div>
      </div>
      {filtre === 'corbeille' && <p className="discret">Une idée supprimée reste ici {JOURS_CORBEILLE} jours, puis disparaît définitivement.</p>}
      {toutes && !vues.length && <Vide>{cherche ? 'Aucune idée ne correspond à cette recherche.' : filtre === 'corbeille' ? 'La corbeille est vide.' : filtre === 'epinglees' ? 'Aucune idée épinglée.' : 'Aucune idée pour le moment.'}</Vide>}
      <div className="papiers">{vues.map((f) => <CarteIdee key={f.id} id={f.id} idee={f.champs as Idee} enAttente={f.enAttente} ouvrir={() => setOuverte(f.id)} />)}</div>
      {fiche && <Detail key={fiche.id} fiche={fiche} fermer={() => setOuverte(null)} effacer={() => { void saisir('idee', fiche.id, 'supprimer'); setOuverte(null); setEffacee(fiche.id); }} />}
      {effacee && <div className="message" role="status">Idée placée dans la corbeille<button type="button" onClick={() => { void saisir('idee', effacee, 'restaurer'); setEffacee(null); }}>Annuler</button></div>}
    </main>
  );
}

function Detail({ fiche, fermer, effacer }: { fiche: Fiche; fermer: () => void; effacer: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  // Point de départ de la saisie : seuls les champs réellement changés ici seront envoyés.
  const [depart] = useState(fiche.champs as Idee);
  const [texte, setTexte] = useState(depart.texte);
  const [note, setNote] = useState(depart.note ?? '');
  const [lien, setLien] = useState(depart.lien ?? '');
  const [erreur, setErreur] = useState('');
  useEffect(() => { boite.current?.showModal(); }, []);
  const idee = fiche.champs as Idee;

  async function envoi(e: FormEvent) {
    e.preventDefault();
    if (lien.trim() && !lienValable(lien.trim())) return setErreur('Le lien doit commencer par https:// ou http://');
    const nouveau = { texte: texte.trim(), note: note.trim() || null, lien: lien.trim() || null };
    const change = Object.fromEntries(Object.entries(nouveau).filter(([k, v]) => v !== (depart[k as keyof Idee] ?? null)));
    if (Object.keys(change).length) await saisir('idee', fiche.id, 'modifier', change);
    fermer();
  }

  /** L'idée reste en place : le projet part de son texte. */
  async function enProjet() {
    const [nom = '', ...suite] = texte.trim().split('\n');
    await saisir('projet', crypto.randomUUID(), 'modifier', { nom: nom.slice(0, 200) || 'Projet', description: [nom.slice(200), ...suite, note.trim()].filter(Boolean).join('\n').slice(0, 20000) || null, lien: idee.lien ?? null, statut: 'actif', creeLe: new Date().toISOString() });
    location.hash = '#/projets';
  }

  return (
    <dialog ref={boite} onClose={fermer} aria-label="Détail de l'idée">
      <form onSubmit={(e) => void envoi(e)}>
        <div className="ligne tete-boite"><h2>Idée</h2>
          {!fiche.supprimee && <button type="button" className="rond" aria-pressed={!!idee.epinglee} aria-label={idee.epinglee ? 'Ne plus épingler' : 'Épingler'} onClick={() => void changer('idee', fiche.id, (actuel) => ({ epinglee: !actuel.epinglee }))}><Icone nom="epingle" /></button>}
          <button type="button" className="rond nu" aria-label="Fermer" onClick={fermer}><Icone nom="fermer" /></button>
        </div>
        <label>Idée<textarea required maxLength={5000} rows={3} value={texte} onChange={(e) => setTexte(e.target.value)} readOnly={fiche.supprimee} /></label>
        <label>Note<textarea maxLength={20000} rows={4} value={note} onChange={(e) => setNote(e.target.value)} readOnly={fiche.supprimee} /></label>
        <label>Lien<input inputMode="url" maxLength={2000} placeholder="https://" value={lien} onChange={(e) => setLien(e.target.value)} readOnly={fiche.supprimee} /></label>
        {idee.lien && lienValable(idee.lien) && <a className="bouton" href={idee.lien} target="_blank" rel="noopener noreferrer"><Icone nom="lien" />Ouvrir le lien</a>}
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <div className="actions">
          {fiche.supprimee
            ? <button type="button" className="bouton principal" onClick={() => { void saisir('idee', fiche.id, 'restaurer'); fermer(); }}>Restaurer</button>
            : <><button className="bouton principal" disabled={!texte.trim()}>Enregistrer</button><button type="button" className="bouton" onClick={effacer}><Icone nom="corbeille" />Supprimer</button><button type="button" className="bouton" onClick={() => void enProjet()}><Icone nom="projet" />En faire un projet</button></>}
        </div>
      </form>
    </dialog>
  );
}
