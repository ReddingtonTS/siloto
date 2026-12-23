import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { chercher, notionsReunies, plat, seanceA, type Divergence, type IndexOuvrage, type Lieu, type Seance } from '../../../partage/ouvrage.ts';
import { classer, type SeanceDuTheme, type Theme } from '../../../partage/themes-cours.ts';
import { Icone } from '../../icones.tsx';
import { adresseDe, divergencesDe } from './ouvrages.ts';

export type Onglet = 'sommaire' | 'themes' | 'definitions' | 'recherche';
const ONGLETS: [Onglet, string][] = [['sommaire', 'Séances'], ['themes', 'Thèmes'], ['definitions', 'Définitions'], ['recherche', 'Recherche']];

interface Commun { index: IndexOuvrage; cle: string; /** Dans le lecteur : va à l'endroit sans quitter le livre. */ aller?: ((l: Lieu) => void) | undefined }
function Vers({ c, lieu, children, ...reste }: { c: Commun; lieu: Lieu; children: ReactNode; className?: string; 'aria-current'?: 'location' | undefined }) {
  return <a {...reste} href={adresseDe(c.cle, lieu)} onClick={c.aller && ((e) => { e.preventDefault(); c.aller!({ page: lieu.page, haut: lieu.haut }); })}>{children}</a>;
}

/** Signale que deux séances ne disent pas la même chose, et mène aux deux passages. Aucun n'est corrigé ni préféré. */
export function AvisDivergence({ d, ...c }: Commun & { d: Divergence }) {
  return <p className="divergence-livre" role="note"><Icone nom="info" taille={16} /><span>Divergence entre les séances {d.seances.join(' et ')} sur {d.sur}. Voir {d.seances.map((n, i) => { const p = d.passages.find((x) => x.n === n)!; return <span key={n}>{i > 0 && ' et '}<Vers c={c} lieu={p}>séance {n}, page {p.page}</Vers></span>; })}.</span></p>;
}
/** Les divergences qui touchent ce mot dans ces séances. */
function useDivergences(c: Commun) {
  const l = useMemo(() => divergencesDe(c.cle, c.index), [c.cle, c.index]);
  return (mot: string, seances: number[]) => l.filter((d) => d.terme.test(plat(mot)) && seances.some((n) => d.seances.includes(n))).map((d) => <AvisDivergence key={d.sur} d={d} {...c} />);
}

/** Tout ce qui mène au livre : séances, thèmes, définitions et recherche. Le même dans la bibliothèque et à côté des pages. */
export function Explorer({ ici, depart = 'sommaire', ...c }: Commun & { ici?: Lieu; depart?: Onglet }) {
  const [onglet, setOnglet] = useState(depart);
  return (
    <div className="explorer">
      <div className="choix choix-livre" role="group" aria-label="Parcourir le livre">{ONGLETS.map(([k, nom]) => <button key={k} type="button" aria-pressed={k === onglet} onClick={() => setOnglet(k)}>{nom}</button>)}</div>
      {onglet === 'sommaire' ? <Sommaire {...c} ici={ici} /> : onglet === 'themes' ? <Themes {...c} /> : onglet === 'definitions' ? <Definitions {...c} /> : <Recherche {...c} />}
    </div>
  );
}

function Sommaire({ ici, ...c }: Commun & { ici: Lieu | undefined }) {
  const courante = ici && seanceA(c.index, ici)?.n, premiere = c.index.seances[0]?.page ?? 1;
  const annexe = (a: IndexOuvrage['annexes'][number]) => <li key={`${a.page}-${a.nom}`}><Vers c={c} lieu={a} className="annexe-livre"><span>{a.nom}</span><span className="discret">p. {a.page}</span></Vers></li>;
  return (
    <ol className="seances-livre" aria-label="Sommaire">
      {c.index.annexes.filter((a) => a.page <= premiere).map(annexe)}
      {c.index.seances.map((s) => <LigneSeance key={s.n} c={c} s={s} ici={s.n === courante} />)}
      {c.index.annexes.filter((a) => a.page > premiere).map(annexe)}
    </ol>
  );
}

function LigneSeance({ c, s, ici }: { c: Commun; s: Seance; ici: boolean }) {
  const avis = useMemo(() => divergencesDe(c.cle, c.index).filter((d) => d.seances.includes(s.n)), [c.cle, c.index, s.n]), [ouverte, setOuverte] = useState(false), ligne = useRef<HTMLLIElement>(null);
  // À côté des pages, la séance lue reste visible dans le sommaire.
  useEffect(() => { if (ici) ligne.current?.scrollIntoView({ block: 'nearest' }); }, [ici]);
  return (
    <li ref={ligne} className={ici ? 'ici' : undefined}>
      <div className="seance-livre">
        <Vers c={c} lieu={s} aria-current={ici ? 'location' : undefined}><span className="numero-livre" aria-hidden="true">{s.n}</span>
          <span><strong><span className="lu">Séance {s.n} : </span>{s.titre}</strong><span className="discret">{s.date ?? 'Date non renseignée'}, page{'\u00a0'}{s.page}</span></span></Vers>
        <button type="button" className="rond nu" aria-expanded={ouverte} aria-label={`Contenu de la séance ${s.n}`} onClick={() => setOuverte(!ouverte)}><Icone nom={ouverte ? 'haut' : 'bas'} taille={20} /></button>
      </div>
      {ouverte && <div className="detail-livre">
        {s.resume && <p>{s.resume}</p>}
        {avis.map((d) => <AvisDivergence key={d.sur} d={d} {...c} />)}
        {s.sousChapitres.length > 0 && <><h4>Sous-chapitres</h4><ul>{s.sousChapitres.map((x) => <li key={`${x.page}-${x.haut}`}><Vers c={c} lieu={x}>{x.nom}<span className="discret"> p. {x.page}</span></Vers></li>)}</ul></>}
        <h4>Parties de la séance</h4><p className="puces-livre">{s.sections.map((x) => <Vers key={x.nom} c={c} lieu={x}>{x.nom}<span className="discret"> p. {x.page}</span></Vers>)}</p>
      </div>}
    </li>
  );
}

function Themes(c: Commun) {
  const themes = useMemo(() => classer(c.index), [c.index]);
  return (
    <div className="themes-livre">
      <p className="discret">Classement fait à partir des titres, des définitions et de l'index du livre. « Évoqué » : le thème n'est ni dans le titre ni dans un sous-chapitre de la séance.</p>
      {themes.map((t) => <UnTheme key={t.nom} c={c} t={t} />)}
    </div>
  );
}
function UnTheme({ c, t }: { c: Commun; t: Theme }) {
  const n = t.seances.filter((s) => s.principal).length, autres = t.seances.length - n;
  return (
    <details className="theme-livre">
      <summary><strong>{t.nom}</strong><span className="discret">{[n && pluriel(n, 'séance', 'séances'), autres && `${autres} où il est évoqué`].filter(Boolean).join(', ')}</span></summary>
      {t.sous.map((x) => <UnTheme key={x.nom} c={c} t={x} />)}
      <ul>{[...t.seances].sort((a, b) => Number(b.principal) - Number(a.principal) || a.n - b.n).map((s) => <SeanceClassee key={s.n} c={c} s={s} sous={t.sous} />)}</ul>
    </details>
  );
}
function SeanceClassee({ c, s, sous }: { c: Commun; s: SeanceDuTheme; sous: Theme[] }) {
  const seance = c.index.seances.find((x) => x.n === s.n)!, passages = s.passages.filter((p) => p.genre !== 'titre');
  const dessous = sous.filter((t) => t.seances.some((x) => x.n === s.n)).map((t) => t.nom);
  return (
    <li>
      <Vers c={c} lieu={seance}><strong>Séance {s.n}. {seance.titre}</strong><span className="discret">Page {seance.page}{s.principal ? '' : ', évoqué'}</span></Vers>
      {passages.length > 0 ? <p className="puces-livre">{passages.map((p) => <Vers key={`${p.nom}-${p.lieu.page}-${p.lieu.haut}`} c={c} lieu={p.lieu}>{p.nom}<span className="discret"> p. {p.lieu.page}</span></Vers>)}</p>
        : dessous.length > 0 && <p className="discret">Par : {dessous.join(', ')}</p>}
    </li>
  );
}

function Definitions(c: Commun) {
  const avis = useDivergences(c);
  const [liste, setListe] = useState<'definitions' | 'notions'>('definitions'), [filtre, setFiltre] = useState('');
  const definitions = useMemo(() => c.index.seances.flatMap((s) => s.definitions.map((d) => ({ ...d, n: s.n }))).sort((a, b) => a.terme.localeCompare(b.terme, 'fr') || a.n - b.n), [c.index]), notions = useMemo(() => notionsReunies(c.index), [c.index]);
  const garde = (t: string) => plat(t).replaceAll("'", '').includes(plat(filtre.trim()).replaceAll("'", ''));
  const vues = definitions.filter((d) => garde(d.terme)), entrees = notions.filter((x) => garde(x.nom));
  return (
    <div className="definitions-livre">
      <div className="choix" role="group" aria-label="Liste affichée"><button type="button" aria-pressed={liste === 'definitions'} onClick={() => setListe('definitions')}>Définitions ({definitions.length})</button><button type="button" aria-pressed={liste === 'notions'} onClick={() => setListe('notions')}>Notions ({notions.length})</button></div>
      <input type="search" aria-label="Filtrer la liste" placeholder="Filtrer" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
      {liste === 'definitions'
        ? <ul className="lexique">{vues.map((d) => <li key={`${d.n}-${d.page}-${d.haut}-${d.terme}`}><strong>{d.terme}</strong><p>{d.texte}</p><Vers c={c} lieu={d}>Séance {d.n}, page {d.page}</Vers>{avis(d.terme, [d.n])}</li>)}</ul>
        : <ul className="lexique">{entrees.map((x) => <li key={x.nom}><strong>{x.nom}</strong><p className="puces-livre">{x.seances.map((s) => <Vers key={s.n} c={c} lieu={s.lieu ?? c.index.seances.find((y) => y.n === s.n)!}>Séance {s.n}<span className="discret">{s.lieu ? ` p. ${s.lieu.page}` : ' (début)'}</span></Vers>)}</p>{avis(x.nom, x.seances.map((s) => s.n))}</li>)}</ul>}
      {!(liste === 'definitions' ? vues : entrees).length && <p className="discret">Rien ne correspond.</p>}
    </div>
  );
}

const PAS = 40;
function Recherche(c: Commun) {
  const avis = useDivergences(c);
  const [saisie, setSaisie] = useState(''), [max, setMax] = useState(PAS), q = useDeferredValue(saisie);
  const r = useMemo(() => {
    const passages = chercher(c.index, q).map((x) => ({ ...x, n: seanceA(c.index, x)?.n ?? null }));
    const k = plat(q.trim()).replaceAll("'", ''), dit = (t: string) => ` ${plat(t).replaceAll("'", '')}`.replace(/[-(«"/]/g, ' ').includes(` ${k.replaceAll('-', ' ')}`);
    return { seances: k.length > 1 ? c.index.seances.filter((s) => dit(s.titre)) : [], definitions: k.length > 1 ? c.index.seances.flatMap((s) => s.definitions.filter((d) => dit(d.terme)).map((d) => ({ ...d, n: s.n }))) : [], passages: [...passages.filter((p) => p.n), ...passages.filter((p) => !p.n)] };
  }, [c.index, q]);
  return (
    <div className="recherche-livre">
      <input type="search" aria-label="Chercher dans le livre" placeholder="Un mot, une notion, une définition" value={saisie} onChange={(e) => { setSaisie(e.target.value); setMax(PAS); }} />
      {q.trim().length < 2 ? <p className="discret">Les accents, les majuscules et les apostrophes ne comptent pas.</p> : <>
        <p role="status" className="discret">{r.passages.length ? pluriel(r.passages.length, 'passage', 'passages') : 'Aucun passage trouvé.'}</p>
        {r.seances.length > 0 && <><h4>Séances</h4><ul className="lexique">{r.seances.map((s) => <li key={s.n}><Vers c={c} lieu={s}>Séance {s.n}. {s.titre}</Vers></li>)}</ul></>}
        {r.definitions.length > 0 && <><h4>Définitions</h4><ul className="lexique">{r.definitions.map((d) => <li key={`${d.n}-${d.haut}-${d.terme}`}><strong>{d.terme}</strong><p>{d.texte}</p><Vers c={c} lieu={d}>Séance {d.n}, page {d.page}</Vers>{avis(d.terme, [d.n])}</li>)}</ul></>}
        {r.passages.length > 0 && <><h4>Dans le texte</h4><ul className="lexique">{r.passages.slice(0, max).map((p, i) => <li key={i}><Vers c={c} lieu={p} className="passage-livre"><span>{p.avant}<mark>{p.mot}</mark>{p.apres}</span><span className="discret">{p.n ? `Séance ${p.n}` : 'Hors des séances'}, page {p.page}</span></Vers></li>)}</ul></>}
        {r.passages.length > max && <button type="button" className="bouton" onClick={() => setMax(max + PAS)}>Afficher la suite</button>}
      </>}
    </div>
  );
}
