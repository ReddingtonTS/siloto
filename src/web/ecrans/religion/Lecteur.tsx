import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { nomSourate, SOURATES, sourate } from '../../../partage/coran.ts';
import { aConfirmer, idPage, idSignet, ID_REGLAGE_CORAN, pageReprise, SECONDES_PARCOURUE } from '../../../partage/lecture-coran.ts';
import { nomsPage, PAGES, pageDuVerset, passages } from '../../../partage/mushaf.ts';
import { jourDe } from '../../../partage/salat.ts';
import { TRADUCTIONS, type Lecture, type PageCoran, type Papier, type ReglageCoran, type SignetCoran } from '../../../partage/types-fiches.ts';
import { Boite, visibles } from '../../composants.tsx';
import { OCTETS, pagesGardees, retirerPages, toutGarder } from '../../coran/pages.ts';
import { TRADUCTEURS } from '../../coran/sources.ts';
import { changer, saisir, useFiches } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';
import { derniereLecture } from './Coran.tsx';
import { ConfirmerPages, repondre } from './ConfirmerPages.tsx';
import { PageMushaf } from './PageMushaf.tsx';
import '../../style/lecteur.css';

/** Durée d'affichage à partir de laquelle une page entre dans l'historique : feuilleter vite n'y laisse pas de trace. */
const SECONDES_CONSULTEE = 2;
const ZOOMS = [100, 125, 150, 175, 200, 250, 300];
const NOMS_PAPIER: Record<Papier, string> = { ivoire: 'Ivoire', blanc: 'Blanc', sepia: 'Sépia', nuit: 'Nuit' };
const valide = (n: number) => Number.isInteger(n) && n >= 1 && n <= PAGES;
const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const regler = (r: Partial<ReglageCoran>) => void changer('reglageCoran', ID_REGLAGE_CORAN, () => r);
const mo = (o: number) => `${Math.round(o / 1e6)} Mo`;

export default function Lecteur({ adresse }: { adresse: string | undefined }) {
  const reglages = useFiches('reglageCoran'), lectures = useFiches('lecture'), pages = useFiches('pageCoran');
  if (!reglages || !lectures || !pages) return <div className="lecteur" />;
  const r = visibles<ReglageCoran>(reglages)[0]?.champs ?? {}, repere = derniereLecture(visibles<Lecture>(lectures))[0]?.champs;
  const reprise = pageReprise(visibles<PageCoran>(pages).map((p) => p.champs), r) ?? (repere ? pageDuVerset(repere.sourate, repere.verset) : null);
  return <Livre depart={valide(Number(adresse)) ? Number(adresse) : reprise ?? 1} reprise={reprise} demandee={valide(Number(adresse)) ? Number(adresse) : null} r={r} />;
}

function Livre({ depart, reprise, demandee, r }: { depart: number; reprise: number | null; demandee: number | null; r: Partial<ReglageCoran> }) {
  const [page, setPage] = useState(depart), [boite, setBoite] = useState<'index' | 'reglages' | 'confirmer' | null>(null);
  const papier = r.papier ?? 'ivoire', zoom = r.zoom ?? 100;
  const signets = visibles<SignetCoran>(useFiches('signetCoran')), signet = signets.find((s) => s.champs.page === page);
  const jour = jourDe(new Date()), vues = visibles<PageCoran>(useFiches('pageCoran')), ici = vues.find((v) => v.champs.jour === jour && v.champs.page === page)?.champs;
  const aller = useCallback((n: number) => { if (valide(n)) setPage(n); }, []);
  useEffect(() => { if (demandee) setPage(demandee); }, [demandee]);
  useEffect(() => { history.replaceState(history.state, '', `#/lire/${page}`); }, [page]);
  // Les pages parcourues depuis l'ouverture du lecteur : ce sont elles que l'on propose de confirmer en partant.
  const [seance, setSeance] = useState<{ jour: string; page: number }[]>([]);
  useSuivi(page, !boite, useCallback((j: string, p: number) => setSeance((l) => (l.some((x) => x.jour === j && x.page === p) ? l : [...l, { jour: j, page: p }])), []));
  const restantes = seance.filter((x) => vues.some((v) => v.champs.jour === x.jour && v.champs.page === x.page && aConfirmer(v.champs)));
  const partir = () => { location.hash = '#/religion/coran'; };

  const suivante = page < PAGES ? () => aller(page + 1) : undefined, precedente = page > 1 ? () => aller(page - 1) : undefined;
  useEffect(() => {
    if (boite) return;
    // Le Mushaf se lit de droite à gauche : la page suivante est à gauche.
    const f = (e: KeyboardEvent) => { if (e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowLeft' || e.key === 'PageDown') suivante?.(); else if (e.key === 'ArrowRight' || e.key === 'PageUp') precedente?.(); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  const basculerSignet = () => void (signet ? saisir('signetCoran', signet.id, 'supprimer')
    : saisir('signetCoran', idSignet(page), 'modifier', { page, creeLe: new Date().toISOString() }).then(() => saisir('signetCoran', idSignet(page), 'restaurer')));

  return (
    <main className="lecteur" data-papier={papier} style={{ '--zoom': zoom / 100, '--lumiere': (r.luminosite ?? 100) / 100 } as CSSProperties}>
      <header>
        <a className="rond nu" href="#/religion/coran" aria-label="Quitter le lecteur" onClick={(e) => { if (restantes.length) { e.preventDefault(); setBoite('confirmer'); } }}><Icone nom="avant" taille={26} /></a>
        <div><h1>Lecture du Coran</h1><p>{nomsPage(page)}</p></div>
        <button type="button" className="rond nu" aria-pressed={!!signet} aria-label={signet ? `Retirer le signet de la page ${page}` : `Poser un signet à la page ${page}`} onClick={basculerSignet}><Icone nom={signet ? 'signetPose' : 'signet'} taille={26} /></button>
      </header>
      <Pages page={page} aller={aller} r={r} />
      <footer>
        <div className="commandes">
          <button type="button" className="rond nu" aria-label="Aller à une sourate, un verset ou une page" onClick={() => setBoite('index')}><Icone nom="liste" taille={26} /></button>
          <button type="button" className="tourner" disabled={!suivante} onClick={suivante} aria-label="Page suivante"><Icone nom="avant" taille={26} /><small>Suivante</small></button>
          <p aria-live="polite">Page {page} sur {PAGES}</p>
          <button type="button" className="tourner" disabled={!precedente} onClick={precedente} aria-label="Page précédente"><Icone nom="apres" taille={26} /><small>Précédente</small></button>
          <button type="button" className="rond nu" aria-label="Réglages de lecture" onClick={() => setBoite('reglages')}><Icone nom="roue" taille={26} /></button>
        </div>
        <button type="button" className="etat-page" aria-pressed={!!ici?.lue} onClick={() => void repondre([{ jour, page }], !ici?.lue)}>
          <span>{ici?.lue ? 'Page lue, selon vous' : ici?.parcourue ? 'Page parcourue. La marquer comme lue' : 'Marquer cette page comme lue'}</span><Icone nom="valide" taille={24} />
        </button>
      </footer>
      {boite === 'index' && <Index page={page} reprise={reprise} signets={signets.map((s) => s.champs)} aller={(n) => { aller(n); setBoite(null); }} fermer={() => setBoite(null)} />}
      {boite === 'reglages' && <Reglages r={r} fermer={() => setBoite(null)} />}
      {boite === 'confirmer' && <ConfirmerPages pages={restantes} plusTard={partir} fermer={() => setBoite(null)} suite={partir} />}
    </main>
  );
}

/**
 * Note la page comme consultée, puis comme parcourue, selon le temps d'affichage réel. Rien ici ne touche à la reprise :
 * naviguer et chercher restent libres. Le temps s'arrête quand une fenêtre couvre la page.
 */
function useSuivi(page: number, visible: boolean, surParcourue: (jour: string, page: number) => void) {
  const vue = useRef(visible);
  vue.current = visible;
  useEffect(() => {
    let secondes = 0;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible' || !vue.current) return;
      secondes++;
      const parcourue = secondes >= SECONDES_PARCOURUE;
      if (secondes !== SECONDES_CONSULTEE && !parcourue) return;
      const jour = jourDe(new Date());
      // Une fiche déjà à jour n'est pas réécrite : elle garderait une date de modification trompeuse dans les copies.
      void changer('pageCoran', idPage(jour, page), (x) => (x.jour && (!parcourue || x.parcourue) ? null : { ...(x.jour ? {} : { jour, page, creeLe: new Date().toISOString() }), ...(parcourue ? { parcourue: true } : {}) }))
        .then(() => { if (parcourue) surParcourue(jour, page); });
      if (parcourue) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [page, surParcourue]);
}

/** Une page à la fois. Les voisines attendent hors de l'écran, prêtes à glisser. */
function Pages({ page, aller, r }: { page: number; aller: (n: number) => void; r: Partial<ReglageCoran> }) {
  const zone = useRef<HTMLDivElement>(null), piste = useRef<HTMLDivElement>(null);
  const geste = useRef<{ id: number; x: number; y: number; t: number; dx: number; pris: boolean } | null>(null), occupe = useRef(false);
  const bouger = (dx: number, duree = 0) => { const p = piste.current!; p.style.transition = duree ? `transform ${duree}ms cubic-bezier(.2,.8,.25,1)` : 'none'; p.style.transform = dx ? `translate3d(${dx}px,0,0)` : ''; };
  // Agrandie, la page se déplace dans tous les sens : les boutons servent alors à tourner.
  const glisse = () => (r.zoom ?? 100) === 100 && (visualViewport?.scale ?? 1) < 1.02 && !occupe.current;
  const poser = (e: PointerEvent) => { geste.current = e.isPrimary && e.pointerType !== 'mouse' && glisse() ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, pris: false } : null; };
  const tirer = (e: PointerEvent) => {
    const g = geste.current;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.pris) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { geste.current = null; return; }
      if (Math.abs(dx) < 8) return;
      g.pris = true;
      zone.current!.setPointerCapture(e.pointerId);
    }
    const bout = (dx > 0 && page === PAGES) || (dx < 0 && page === 1);
    g.dx = bout ? dx / 4 : dx;
    bouger(g.dx);
  };
  const lacher = (e: PointerEvent) => {
    const g = geste.current;
    geste.current = null;
    if (!g?.pris) return;
    const L = zone.current!.clientWidth, vite = Math.abs(g.dx) / Math.max(1, e.timeStamp - g.t) > 0.45 && Math.abs(g.dx) > 24;
    const cible = e.type !== 'pointercancel' && (Math.abs(g.dx) > L * 0.24 || vite) ? page + Math.sign(g.dx) : page;
    if (cible === page || !valide(cible)) return bouger(0, 220);
    const duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
    occupe.current = true;
    bouger(Math.sign(g.dx) * L, duree);
    setTimeout(() => { occupe.current = false; aller(cible); }, duree);
  };
  // La nouvelle page prend sa place au moment même où la piste revient à zéro.
  const derniere = useRef(page);
  useEffect(() => { zone.current?.querySelector('.volet-page:not([inert])')?.scrollTo(0, 0); }, [page]);
  return (
    <div ref={zone} className="pages" data-agrandie={(r.zoom ?? 100) > 100 || undefined} onPointerDown={poser} onPointerMove={tirer} onPointerUp={lacher} onPointerCancel={lacher}>
      <div ref={(p) => { piste.current = p; if (p && derniere.current !== page) { derniere.current = page; p.style.transition = 'none'; p.style.transform = ''; } }} className="piste">
        {[page - 1, page, page + 1].filter(valide).map((n) => <div key={n} className="case-page" style={{ left: `${(page - n) * 100}%` }}><PageMushaf page={n} actuelle={n === page} traduction={r.traduction ?? null} /></div>)}
      </div>
    </div>
  );
}

function Index({ page, reprise, signets, aller, fermer }: { page: number; reprise: number | null; signets: SignetCoran[]; aller: (n: number) => void; fermer: () => void }) {
  const [partie, setPartie] = useState<'sourates' | 'verset' | 'signets'>('sourates'), [cherche, setCherche] = useState('');
  const [s, setS] = useState(() => passages(page)[0]!.sourate), [erreur, setErreur] = useState('');
  const vues = useMemo(() => { const q = plat(cherche.trim()); return SOURATES.filter((x) => plat(`${x.numero} ${x.nom} ${x.francais}`).includes(q) || x.arabe.includes(cherche.trim())); }, [cherche]);
  const nombre = (e: FormEvent<HTMLFormElement>, k: string) => { e.preventDefault(); return Number(String(new FormData(e.currentTarget).get(k)).trim()); };
  return (
    <Boite titre="Aller à" fermer={fermer}>
      <div className="index-coran">
        {reprise && reprise !== page && <button type="button" className="bouton" onClick={() => aller(reprise)}>Revenir à ma lecture, page {reprise}</button>}
        <div className="choix" role="group" aria-label="Chercher par">{([['sourates', 'Sourate'], ['verset', 'Verset ou page'], ['signets', 'Signets']] as const).map(([k, n]) => <button type="button" key={k} aria-pressed={partie === k} onClick={() => { setPartie(k); setErreur(''); }}>{n}</button>)}</div>
        {partie === 'sourates' && <><input type="search" aria-label="Rechercher une sourate" placeholder="Nom ou numéro" value={cherche} onChange={(e) => setCherche(e.target.value)} />
          <ul className="liste-sourates">{vues.map((x) => { const p = pageDuVerset(x.numero, 1); return <li key={x.numero}><button type="button" className="fiche" onClick={() => aller(p)}><span className="tuile">{x.numero}</span><span><strong>{x.nom}</strong><span className="discret">{x.francais}, page {p}</span></span><span className="arabe" lang="ar" dir="rtl">{x.arabe}</span></button></li>; })}</ul>
          {!vues.length && <p className="discret">Aucune sourate ne correspond.</p>}</>}
        {partie === 'verset' && <>
          <form onSubmit={(e) => { const v = nombre(e, 'verset'); if (Number.isInteger(v) && v >= 1 && v <= sourate(s).versets) aller(pageDuVerset(s, v)); else setErreur(`Indiquez un verset entre 1 et ${sourate(s).versets}.`); }}>
            <label>Sourate<select value={s} onChange={(e) => setS(Number(e.target.value))}>{SOURATES.map((x) => <option key={x.numero} value={x.numero}>{nomSourate(x.numero)}</option>)}</select></label>
            <label>Verset, sur {sourate(s).versets}<input name="verset" inputMode="numeric" required autoComplete="off" /></label>
            <div className="actions"><button className="bouton principal">Aller au verset</button></div>
          </form>
          <form onSubmit={(e) => { const n = nombre(e, 'page'); if (valide(n)) aller(n); else setErreur(`Indiquez une page entre 1 et ${PAGES}.`); }}>
            <label>Page, sur {PAGES}<input name="page" inputMode="numeric" required autoComplete="off" /></label>
            <div className="actions"><button className="bouton principal">Aller à la page</button></div>
          </form>
          {erreur && <p role="alert" className="alerte">{erreur}</p>}</>}
        {partie === 'signets' && (signets.length ? <ul className="liste-sourates">{[...signets].sort((a, b) => a.page - b.page).map((x) => <li key={x.page}><button type="button" className="fiche" onClick={() => aller(x.page)}><span className="tuile">{x.page}</span><span><strong>{nomsPage(x.page)}</strong><span className="discret">Page {x.page}, signet posé le {jourLong(jourDe(new Date(x.creeLe)))}</span></span></button></li>)}</ul>
          : <p className="discret">Aucun signet pour le moment. Le ruban, en haut de la page, en pose un.</p>)}
      </div>
    </Boite>
  );
}

function Reglages({ r, fermer }: { r: Partial<ReglageCoran>; fermer: () => void }) {
  const zoom = r.zoom ?? 100, i = ZOOMS.findIndex((z) => z >= zoom), [lumiere, setLumiere] = useState(r.luminosite ?? 100);
  return (
    <Boite titre="Réglages de lecture" fermer={fermer}>
      <div className="reglages-lecture">
        <div role="group" aria-label="Papier"><h3>Papier</h3><div className="choix teintes-papier">{(Object.keys(NOMS_PAPIER) as Papier[]).map((p) => <button type="button" key={p} data-papier={p} aria-pressed={(r.papier ?? 'ivoire') === p} onClick={() => regler({ papier: p })}><i />{NOMS_PAPIER[p]}</button>)}</div></div>
        <div role="group" aria-label="Agrandissement"><h3>Agrandissement</h3>
          <div className="ligne"><button type="button" className="rond" aria-label="Réduire" disabled={i <= 0} onClick={() => regler({ zoom: ZOOMS[i - 1]! })}><Icone nom="moins" /></button><output>{zoom} %</output><button type="button" className="rond" aria-label="Agrandir" disabled={i >= ZOOMS.length - 1} onClick={() => regler({ zoom: ZOOMS[i + 1]! })}><Icone nom="plus" /></button></div>
          <p className="discret">La page entière est agrandie : les lignes et la pagination ne changent jamais. Au-delà de 100 %, déplacez la page avec le doigt et tournez avec les boutons.</p></div>
        <label>Luminosité de la page<input type="range" min={40} max={100} step={5} value={lumiere} onChange={(e) => { const v = Number(e.target.value); setLumiere(v); regler({ luminosite: v }); }} /></label>
        <label>Traduction française<select value={r.traduction ?? ''} onChange={(e) => regler({ traduction: (e.target.value || null) as ReglageCoran['traduction'] })}><option value="">Aucune</option>{TRADUCTIONS.map((t) => <option key={t} value={t}>{TRADUCTEURS[t].court}</option>)}</select></label>
        {r.traduction && <p className="discret">La traduction s'affiche sous la page. Faites défiler vers le bas pour la lire.</p>}
        <HorsLigne />
        <a className="lien-suite" href="#/reglages/coran">Sources et références coraniques<Icone nom="apres" taille={18} /></a>
      </div>
    </Boite>
  );
}

function HorsLigne() {
  const [gardees, setGardees] = useState<number | null>(null), [cours, setCours] = useState<AbortController | null>(null), [mot, setMot] = useState('');
  useEffect(() => { void pagesGardees().then(setGardees); }, []);
  useEffect(() => () => cours?.abort(), [cours]);
  const garder = () => {
    const c = new AbortController();
    setCours(c); setMot('');
    // La dernière page ouverte peut s'ajouter pendant le téléchargement : le compte exact est relu à la fin.
    toutGarder((n) => setGardees((x) => Math.max(x ?? 0, n)), c.signal).catch((e: unknown) => { if (!c.signal.aborted) setMot(e instanceof Error ? e.message : 'Le téléchargement a été interrompu.'); })
      .finally(() => { setCours(null); void pagesGardees().then(setGardees); });
  };
  return (
    <div role="group" aria-label="Lecture hors ligne"><h3>Lecture hors ligne</h3>
      <p className="discret">{gardees === null ? 'Les pages ouvertes restent sur cet appareil.' : gardees === PAGES ? 'Les 604 pages sont sur cet appareil.' : `${gardees} page${gardees > 1 ? 's' : ''} sur 604 ${gardees > 1 ? 'sont' : 'est'} sur cet appareil. Chaque page ouverte s'y ajoute.`}</p>
      {cours && <progress max={PAGES} value={gardees ?? 0} aria-label="Pages gardées" />}
      {mot && <p role="alert" className="alerte">{mot}</p>}
      <div className="actions">{cours ? <button type="button" className="bouton" onClick={() => cours.abort()}>Arrêter</button> : <>
        {gardees !== PAGES && <button type="button" className="bouton" onClick={garder}>Tout garder ({mo(OCTETS)})</button>}
        {!!gardees && <button type="button" className="bouton" onClick={() => void retirerPages().then(pagesGardees).then(setGardees)}>Retirer les pages gardées</button>}</>}</div>
    </div>
  );
}
