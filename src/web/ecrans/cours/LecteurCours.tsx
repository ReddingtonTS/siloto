import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { seanceA, type Divergence, type Lieu } from '../../../partage/ouvrage.ts';
import type { Divergence as Signale } from '../../../partage/inventaire.ts';
import { Boite } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { telecharger } from './Bibliotheque.tsx';
import { AvisDivergence, Explorer, type Onglet } from './Explorer.tsx';
import { divergencesDe, useInventaire, useOuvrage, useReprise, type OuvragePret } from './ouvrages.ts';
import { Parcours, UneDivergence } from './Parcours.tsx';
import { ouvrirPdf, TextLayer, type PDFDocumentProxy } from './pdf.ts';
import { useQuestions } from '../revisions/donnees.ts';
import { derniereVue, retourDuLivre, type Vue } from './vues.ts';

const LARGE = matchMedia('(min-width: 760px) and (min-height: 480px)');
const surLargeur = (f: () => void) => (LARGE.addEventListener('change', f), () => LARGE.removeEventListener('change', f));
/** Jusqu'au deuxième niveau, seules les marges blanches sont rognées. Au-delà, la page se déplace aussi de côté. */
const NIVEAUX = [1, 1.16, 1.4, 1.8, 2.4], ROGNE = 1.16, ECART = 14, LARGEUR_MAX = 900, HAUT = 12;

export default function LecteurCours({ cle, page, haut }: { cle: string; page?: number | undefined; haut?: number | undefined }) {
  const { ouvrage, altere } = useOuvrage(cle), reprise = useReprise(cle);
  if (altere || ouvrage === null) return <main className="page"><p className="carte">Ce livre n'est pas sur cet appareil, ou ne peut plus être lu.</p><a className="bouton" href="#/religion/cours">Retour à Mes cours</a></main>;
  if (!ouvrage || reprise === undefined) return <p role="status" className="attente-livre">Ouverture du livre…</p>;
  const debut = ouvrage.index.annexes.find((a) => a.nom === 'Introduction');
  return <Pages ouvrage={ouvrage} idReprise={reprise?.id} depart={reprise ?? debut ?? { page: 1, haut: 0 }} demande={page ? { page, haut: haut ?? 0 } : null} />;
}

/** Une marque par endroit, même quand plusieurs points s'y rapportent. */
function marquer(points: readonly Signale[]) {
  const l: { page: number; haut: number; points: Signale[] }[] = [];
  for (const d of points) for (const p of d.passages) {
    const ici = l.find((m) => m.page === p.page && Math.abs(m.haut - p.haut) < 0.025);
    if (!ici) l.push({ page: p.page, haut: p.haut, points: [d] });
    else if (!ici.points.includes(d)) ici.points.push(d);
  }
  return l;
}

const borner = (l: Lieu, pages: number): Lieu => ({ page: Math.min(pages, Math.max(1, l.page)), haut: Math.min(1, Math.max(0, l.haut)) });

function Pages({ ouvrage, idReprise, depart, demande }: { ouvrage: OuvragePret; idReprise: string | undefined; depart: Lieu; demande: Lieu | null }) {
  const { index, cle } = ouvrage, total = index.formats.length, large = useSyncExternalStore(surLargeur, () => LARGE.matches);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null), [erreur, setErreur] = useState(''), [place, setPlace] = useState(0), [niveau, setNiveau] = useState(large ? 0 : 1);
  const [ici, setIci] = useState<Lieu>(() => borner(demande ?? depart, total)), [repere, setRepere] = useState<Lieu | null>(demande), [boite, setBoite] = useState<Onglet | null>(null), [avis, setAvis] = useState<Divergence | null>(null);
  const inv = useInventaire(ouvrage), q = useQuestions(ouvrage), [vue, setVue] = useState<Vue>(() => derniereVue(cle) ?? { o: 'seances' }), [aVoir, setAVoir] = useState<Signale[] | null>(null);
  const signales = useMemo(() => (inv ? [] : divergencesDe(cle, index)), [inv, cle, index]), marques = useMemo(() => (inv ? marquer(inv.divergences) : []), [inv]);
  const zone = useRef<HTMLDivElement>(null), position = useRef(ici), id = useRef(idReprise ?? crypto.randomUUID()), attente = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let ouvert: PDFDocumentProxy | null = null, fini = false;
    ouvrirPdf(ouvrage.octets).then((d) => { if (fini) void d.loadingTask.destroy(); else { ouvert = d; setPdf(d); } }, () => setErreur("Le livre n'a pas pu être ouvert. Il n'a pas été modifié : vous pouvez toujours télécharger le PDF d'origine."));
    return () => { fini = true; void ouvert?.loadingTask.destroy(); };
    // Le contenu d'un livre ne change jamais : son empreinte suffit à le reconnaître.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvrage.empreinte]);

  // Géométrie : chaque page garde ses proportions d'origine, à la même largeur que les autres.
  const zoom = NIVEAUX[niveau]!, largeur = Math.min(Math.max(place, 200), LARGEUR_MAX) * zoom, coque = zoom <= ROGNE ? Math.min(place, largeur) : largeur;
  const { hauteurs, debuts, fin } = useMemo(() => {
    const h = index.formats.map(([l, x]) => Math.round((largeur * x) / l)), d: number[] = [];
    let y = 0;
    for (const x of h) { d.push(y); y += x + ECART; }
    return { hauteurs: h, debuts: d, fin: y };
  }, [index, largeur]);

  const placer = useCallback((l: Lieu) => { zone.current?.scrollTo({ top: debuts[l.page - 1]! + l.haut * hauteurs[l.page - 1]! - HAUT, behavior: 'instant' }); }, [debuts, hauteurs]);
  useLayoutEffect(() => {
    const z = zone.current!, o = new ResizeObserver(() => setPlace(z.clientWidth));
    setPlace(z.clientWidth);
    o.observe(z);
    return () => o.disconnect();
  }, []);
  // Un autre agrandissement ou une tablette tournée gardent l'endroit lu.
  useLayoutEffect(() => { if (place) { placer(position.current); const z = zone.current!; z.scrollLeft = (z.scrollWidth - z.clientWidth) / 2; } }, [place, placer]);

  const garder = useCallback(() => {
    clearTimeout(attente.current);
    const { page, haut } = position.current;
    void saisir('lectureOuvrage', id.current, 'modifier', { ouvrage: cle, page, haut: Math.round(haut * 1000) / 1000, luLe: new Date().toISOString() });
  }, [cle]);
  const bouger = (l: Lieu) => {
    position.current = l;
    setIci(l);
    clearTimeout(attente.current);
    attente.current = setTimeout(garder, 700);
  };
  const defile = () => {
    if (!place) return;
    const y = zone.current!.scrollTop + HAUT + 1, i = Math.max(0, debuts.findLastIndex((d) => d <= y));
    bouger({ page: i + 1, haut: Math.min(1, (y - debuts[i]!) / hauteurs[i]!) });
  };
  const aller = (l: Lieu, montrer = true) => {
    const b = borner(l, total);
    setBoite(null);
    setAvis(null);
    setAVoir(null);
    setRepere(montrer ? b : null);
    bouger(b);
    placer(b);
  };
  // Une adresse précise sert une fois : ensuite, rouvrir ou recharger mène là où la lecture s'est arrêtée.
  const vise = demande ? `${demande.page}/${demande.haut}` : null;
  useEffect(() => {
    if (!demande) return;
    aller(demande);
    history.replaceState(history.state, '', `#/religion/cours/${cle}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vise]);
  useEffect(() => {
    const partir = () => { if (attente.current && document.visibilityState === 'hidden') garder(); };
    document.addEventListener('visibilitychange', partir);
    return () => { document.removeEventListener('visibilitychange', partir); garder(); };
  }, [garder]);

  const seance = seanceA(index, { page: ici.page, haut: Math.min(1, ici.haut + 0.05) }), rang = seance ? index.seances.indexOf(seance) : -1;
  const suivante = seance ? index.seances[rang + 1] : index.seances.find((s) => s.page >= ici.page), precedente = seance ? index.seances[rang - 1] : [...index.seances].reverse().find((s) => s.page < ici.page);
  const nom = seance ? seance.titre : (index.annexes.findLast((a) => a.page < ici.page || (a.page === ici.page && a.haut <= ici.haut + 0.05))?.nom ?? 'Avant la première séance');
  const touche = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); aller({ page: ici.page + d, haut: 0 }, false); }
  };
  const explorer = (depart: Onglet) => inv ? <Parcours index={index} cle={cle} inv={inv} vue={vue} voir={setVue} aller={aller} seanceLue={seance?.n} questions={q?.questions} chercherDabord={depart === 'recherche'} /> : <Explorer index={index} cle={cle} ici={{ page: ici.page, haut: Math.min(1, ici.haut + 0.05) }} aller={aller} depart={depart} />;
  const pages = (
    <div className="pages-nav" role="group" aria-label="Pages">
      <button type="button" className="rond" aria-label="Page précédente" disabled={ici.page <= 1} onClick={() => aller({ page: ici.page - 1, haut: 0 }, false)}><Icone nom="avant" /></button>
      <form onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('page')); if (Number.isInteger(n) && n > 0) aller({ page: n, haut: 0 }, false); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <input key={ici.page} name="page" inputMode="numeric" aria-label="Aller à la page" defaultValue={ici.page} onFocus={(e) => e.target.select()} /><span>/ {total}</span></form>
      <button type="button" className="rond" aria-label="Page suivante" disabled={ici.page >= total} onClick={() => aller({ page: ici.page + 1, haut: 0 }, false)}><Icone nom="apres" /></button>
    </div>
  );
  return (
    <main className="lecteur-livre">
      <header>
        <a className="rond" href={retourDuLivre(cle)} aria-label="Retour à Mes cours"><Icone nom="avant" /></a>
        <h1><span>{seance ? `Séance ${seance.n}` : ouvrage.titre}</span>{nom}</h1>
        {large && pages}
        <button type="button" className="rond" aria-label="Réduire" disabled={niveau === 0} onClick={() => setNiveau(niveau - 1)}><Icone nom="reduire" /></button>
        <button type="button" className="rond" aria-label="Agrandir" disabled={niveau === NIVEAUX.length - 1} onClick={() => setNiveau(niveau + 1)}><Icone nom="agrandir" /></button>
        {large && <button type="button" className="rond" aria-label="Télécharger le PDF d'origine" onClick={() => void telecharger(ouvrage).catch((e: unknown) => setErreur(e instanceof Error ? e.message : ''))}><Icone nom="telecharger" /></button>}
      </header>
      {large && <aside aria-label="Sommaire du livre">{explorer('sommaire')}</aside>}
      <div className="corps-livre">
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <div ref={zone} className="zone-livre" tabIndex={0} role="region" aria-label="Pages du livre" onScroll={defile} onKeyDown={touche}>
          {/* Une hauteur d'écran libre à la fin : la dernière page peut monter en haut, et la position reste juste. */}
          <div style={{ height: `calc(${fin}px + 80dvh)`, width: coque }}>{index.formats.map((_, i) => (
            <div key={i} className="page-livre" data-page={i + 1} style={{ top: debuts[i], width: coque, height: hauteurs[i] }}>
              {pdf && place > 0 && Math.abs(i + 1 - ici.page) <= 2 && <Page pdf={pdf} n={i + 1} largeur={largeur} hauteur={hauteurs[i]!} decalage={(coque - largeur) / 2} />}
              {/* Posé dans la marge, par-dessus la page affichée : le PDF n'est pas touché. */}
              {signales.flatMap((d) => d.passages.filter((p) => p.page === i + 1).map((p) => <button key={`${d.sur}-${p.haut}`} type="button" className="marque-livre" style={{ top: `${p.haut * 100}%`, left: (coque - largeur) / 2 + largeur * 0.9 }} aria-label={`Divergence entre les séances ${d.seances.join(' et ')}`} onClick={() => setAvis(d)}><Icone nom="info" taille={15} /></button>))}
              {marques.filter((m) => m.page === i + 1).map((m) => <button key={m.haut} type="button" className="marque-livre" style={{ top: `${m.haut * 100}%`, left: Math.min((coque - largeur) / 2 + largeur * 0.9, coque - 22) }} aria-label={`À vérifier : ${m.points.map((d) => d.sujet).join(' ; ')}`} onClick={() => setAVoir(m.points)}><Icone nom="info" taille={15} /></button>)}
              {repere?.page === i + 1 && <span className="repere-livre" style={{ top: `${repere.haut * 100}%` }} />}
            </div>
          ))}</div>
        </div>
        <nav className="seances-nav" aria-label="Séances">
          <button type="button" disabled={!precedente} onClick={() => precedente && aller(precedente, false)}><Icone nom="avant" taille={18} />{precedente ? `Séance ${precedente.n}` : 'Début'}</button>
          {!large && pages}
          <button type="button" disabled={!suivante} onClick={() => suivante && aller(suivante, false)}>{suivante ? `Séance ${suivante.n}` : 'Fin'}<Icone nom="apres" taille={18} /></button>
        </nav>
        {!large && <nav className="outils-livre" aria-label="Outils de lecture">{([['sommaire', 'Sommaire', 'liste'], ['themes', 'Thèmes', 'couches'], ['definitions', inv ? 'Vocabulaire' : 'Définitions', 'papier'], ['recherche', 'Recherche', 'recherche']] as const).map(([k, t, i]) => <button key={k} type="button" onClick={() => { if (k !== 'recherche') setVue({ o: k === 'sommaire' ? 'seances' : k === 'themes' ? 'themes' : 'vocabulaire' }); setBoite(k); }}><Icone nom={i} taille={21} />{t}</button>)}</nav>}
      </div>
      {avis && <Boite titre="Divergence dans le livre" fermer={() => setAvis(null)}><AvisDivergence d={avis} index={index} cle={cle} aller={aller} /><p className="discret">Les deux passages sont conservés tels quels. Siloto n'en choisit aucun.</p></Boite>}
      {aVoir && <Boite titre="À vérifier" fermer={() => setAVoir(null)}><div className="explorer">{aVoir.map((d) => <UneDivergence key={d.id} c={{ index, cle, aller }} d={d} titre />)}</div></Boite>}
      {boite && !large && <Boite titre="Parcourir le livre" fermer={() => setBoite(null)}>{explorer(boite)}</Boite>}
    </main>
  );
}

/** Une page, dessinée par pdf.js à partir du PDF d'origine. Une couche de texte invisible la rend sélectionnable et lisible par un lecteur d'écran. */
export const Page = memo(function Page({ pdf, n, largeur, hauteur, decalage }: { pdf: PDFDocumentProxy; n: number; largeur: number; hauteur: number; decalage: number }) {
  const toile = useRef<HTMLCanvasElement>(null), texte = useRef<HTMLDivElement>(null), [rate, setRate] = useState(false);
  useEffect(() => {
    let fini = false, arreter = () => {};
    void (async () => {
      const page = await pdf.getPage(n);
      if (fini) return;
      const echelle = largeur / page.getViewport({ scale: 1 }).width, vue = page.getViewport({ scale: echelle });
      // Net sur les écrans fins, sans dépasser la mémoire qu'une tablette accorde à une image.
      const finesse = Math.min(devicePixelRatio || 1, 3, Math.sqrt(12e6 / (vue.width * vue.height))), c = toile.current!;
      c.width = Math.round(vue.width * finesse); c.height = Math.round(vue.height * finesse);
      const dessin = page.render({ canvas: c, viewport: page.getViewport({ scale: echelle * finesse }) });
      texte.current!.style.setProperty('--total-scale-factor', String(echelle));
      const couche = new TextLayer({ textContentSource: page.streamTextContent(), container: texte.current!, viewport: vue });
      arreter = () => { dessin.cancel(); couche.cancel(); };
      await Promise.all([dessin.promise, couche.render()]);
    })().catch(() => { if (!fini) setRate(true); });
    const t = texte.current;
    return () => { fini = true; arreter(); t?.replaceChildren(); };
  }, [pdf, n, largeur]);
  return (
    <div className="feuille-livre" style={{ width: largeur, height: hauteur, left: decalage }}>
      <canvas ref={toile} aria-hidden="true" />
      <div ref={texte} className="texte-livre" />
      {rate && <p role="alert" className="alerte">La page {n} n'a pas pu être affichée.</p>}
    </div>
  );
});
