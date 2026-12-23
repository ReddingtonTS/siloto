import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { idLecture, lignesDePage, pourcentage } from '../../../partage/bibliotheque.ts';
import { chercher, type Lieu, type LigneTexte } from '../../../partage/ouvrage.ts';
import { local } from '../../base-locale.ts';
import { Boite } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { empreinte } from '../../sans-compte/sauvegarde.ts';
import { Page } from '../cours/LecteurCours.tsx';
import { lirePages, type PDFDocumentProxy } from '../cours/pdf.ts';
import { messageLivre, ouvrirLivre, telechargerLivre, useApercu, useLivres, type UnLivre } from './livres.ts';

const LARGE = matchMedia('(min-width: 760px) and (min-height: 480px)');
const surLargeur = (f: () => void) => (LARGE.addEventListener('change', f), () => LARGE.removeEventListener('change', f));
/** 1 : la page occupe toute la largeur. Au-delà, elle se déplace aussi de côté. */
const NIVEAUX = [0.6, 0.8, 1, 1.25, 1.6, 2, 2.6, 3.4], DEPART = 2, ECART = 14, LARGEUR_MAX = 900, HAUT = 12, RETOUR = '#/religion/bibliotheque';

export default function LecteurLivre({ id }: { id: string }) {
  const livres = useLivres(), livre = livres?.find((l) => l.id === id), apercu = useApercu(id);
  if (apercu === null || (livres && !livre)) return <main className="page"><p className="carte">Ce livre n'est pas sur cet appareil, ou ne peut pas être lu.</p><a className="bouton" href={RETOUR}>Retour à Ma bibliothèque</a></main>;
  if (!livre || !apercu) return <p role="status" className="attente-livre">Ouverture du livre…</p>;
  return <Pages livre={livre} formats={apercu.formats} texte={apercu.texte} />;
}

const borner = (l: Lieu, pages: number): Lieu => ({ page: Math.min(pages, Math.max(1, l.page)), haut: Math.min(1, Math.max(0, l.haut)) });

function Pages({ livre, formats, texte }: { livre: UnLivre; formats: [number, number][]; texte: boolean }) {
  const { id, champs } = livre, total = formats.length, large = useSyncExternalStore(surLargeur, () => LARGE.matches);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null), [erreur, setErreur] = useState(''), [place, setPlace] = useState(0), [niveau, setNiveau] = useState(DEPART);
  const [ici, setIci] = useState<Lieu>(() => borner(livre.lecture ?? { page: 1, haut: 0 }, total)), [repere, setRepere] = useState<Lieu | null>(null), [recherche, setRecherche] = useState(false), [seul, setSeul] = useState(false);
  const zone = useRef<HTMLDivElement>(null), position = useRef(ici), attente = useRef<ReturnType<typeof setTimeout>>(undefined), textes = useRef<LigneTexte[][] | null>(null);

  useEffect(() => {
    let ouvert: PDFDocumentProxy | null = null, fini = false;
    void (async () => {
      const l = await local.livres.get(id);
      if (!l || (await empreinte(l.octets)) !== champs.empreinte) throw new Error('altéré');
      const d = await ouvrirLivre(l.octets);
      if (fini) void d.loadingTask.destroy(); else { ouvert = d; setPdf(d); }
    })().catch((e: unknown) => { if (!fini) setErreur(e instanceof Error && e.message === 'altéré' ? "Le PDF gardé sur cet appareil n'est plus identique à l'original : il n'est pas affiché. Ajoutez de nouveau le fichier d'origine depuis Ma bibliothèque." : "Le livre n'a pas pu être ouvert. Il n'a pas été modifié."); });
    return () => { fini = true; void ouvert?.loadingTask.destroy(); };
  }, [id, champs.empreinte]);

  // Géométrie : chaque page garde ses proportions d'origine, à la même largeur que les autres.
  const largeur = Math.min(Math.max(place, 200), LARGEUR_MAX) * NIVEAUX[niveau]!;
  const { hauteurs, debuts, fin } = useMemo(() => {
    const h = formats.map(([l, x]) => Math.round((largeur * x) / l)), d: number[] = [];
    let y = 0;
    for (const x of h) { d.push(y); y += x + ECART; }
    return { hauteurs: h, debuts: d, fin: y };
  }, [formats, largeur]);
  const placer = useCallback((l: Lieu) => { zone.current?.scrollTo({ top: debuts[l.page - 1]! + l.haut * hauteurs[l.page - 1]! - HAUT, behavior: 'instant' }); }, [debuts, hauteurs]);
  useLayoutEffect(() => {
    const z = zone.current!, o = new ResizeObserver(() => setPlace(z.clientWidth));
    setPlace(z.clientWidth);
    o.observe(z);
    return () => o.disconnect();
  }, []);
  // Un autre agrandissement, une tablette tournée ou le plein écran gardent l'endroit lu.
  useLayoutEffect(() => { if (place) { placer(position.current); const z = zone.current!; z.scrollLeft = (z.scrollWidth - z.clientWidth) / 2; } }, [place, placer]);

  const garder = useCallback(() => {
    clearTimeout(attente.current);
    attente.current = undefined;
    const { page, haut } = position.current;
    void saisir('lectureOuvrage', idLecture(champs.empreinte), 'modifier', { ouvrage: id, page, haut: Math.round(haut * 1000) / 1000, luLe: new Date().toISOString() });
  }, [id, champs.empreinte]);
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
  const aller = (l: Lieu, montrer = false) => {
    const b = borner(l, total);
    setRecherche(false);
    setRepere(montrer ? b : null);
    bouger(b);
    placer(b);
  };
  useEffect(() => {
    const partir = () => { if (attente.current && document.visibilityState === 'hidden') garder(); };
    document.addEventListener('visibilitychange', partir);
    // Quitter très vite garde aussi la page affichée.
    return () => { document.removeEventListener('visibilitychange', partir); garder(); };
  }, [garder]);

  // Plein écran : les commandes s'effacent partout, et la barre du navigateur aussi quand il le permet (pas sur iPhone).
  const pleinEcran = (oui: boolean) => {
    setSeul(oui);
    if (oui) void document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    const change = () => { if (!document.fullscreenElement) setSeul(false); }, echap = (e: KeyboardEvent) => { if (e.key === 'Escape') setSeul(false); };
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('keydown', echap);
    return () => { document.removeEventListener('fullscreenchange', change); document.removeEventListener('keydown', echap); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);

  const touche = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); aller({ page: ici.page + d, haut: 0 }); }
  };
  const telecharger = () => { setErreur(''); telechargerLivre(livre).catch((e: unknown) => setErreur(messageLivre(e))); };
  const pages = (
    <div className="pages-nav" role="group" aria-label="Pages">
      <button type="button" className="rond" aria-label="Page précédente" disabled={ici.page <= 1} onClick={() => aller({ page: ici.page - 1, haut: 0 })}><Icone nom="avant" /></button>
      <form onSubmit={(e) => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('page')); e.currentTarget.reset(); if (Number.isInteger(n) && n > 0) aller({ page: n, haut: 0 }); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <input key={ici.page} name="page" inputMode="numeric" autoComplete="off" aria-label="Aller à la page" defaultValue={ici.page} onFocus={(e) => e.target.select()} /><span>/ {total}</span></form>
      <button type="button" className="rond" aria-label="Page suivante" disabled={ici.page >= total} onClick={() => aller({ page: ici.page + 1, haut: 0 })}><Icone nom="apres" /></button>
    </div>
  );
  return (
    <main className={`lecteur-livre lecteur-biblio${seul ? ' seul' : ''}`}>
      {!seul && <header>
        <a className="rond" href={RETOUR} aria-label="Retour à Ma bibliothèque"><Icone nom="avant" /></a>
        <h1>{champs.titre}</h1>
        {large && pages}
        <button type="button" className="rond" aria-label="Réduire" disabled={niveau === 0} onClick={() => setNiveau(niveau - 1)}><Icone nom="reduire" /></button>
        <button type="button" className="rond" aria-label="Agrandir" disabled={niveau === NIVEAUX.length - 1} onClick={() => setNiveau(niveau + 1)}><Icone nom="agrandir" /></button>
        {large && <><button type="button" className="rond" aria-label="Rechercher dans le livre" onClick={() => setRecherche(true)}><Icone nom="recherche" /></button>
          <button type="button" className="rond" aria-label="Plein écran" onClick={() => pleinEcran(true)}><Icone nom="pleinEcran" /></button>
          <button type="button" className="rond" aria-label="Télécharger le PDF d'origine" onClick={telecharger}><Icone nom="telecharger" /></button></>}
      </header>}
      <div className="corps-livre">
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        {!pdf && !erreur && <p role="status" className="attente-biblio">Ouverture du livre…</p>}
        <div ref={zone} className="zone-livre" tabIndex={0} role="region" aria-label="Pages du livre" onScroll={defile} onKeyDown={touche}>
          {/* Une hauteur d'écran libre à la fin : la dernière page peut monter en haut, et la position reste juste. */}
          <div style={{ height: `calc(${fin}px + 80dvh)`, width: largeur }}>{formats.map((_, i) => (
            <div key={i} className="page-livre" data-page={i + 1} style={{ top: debuts[i], width: largeur, height: hauteurs[i] }}>
              {pdf && place > 0 && Math.abs(i + 1 - ici.page) <= 2 && <Page pdf={pdf} n={i + 1} largeur={largeur} hauteur={hauteurs[i]!} decalage={0} />}
              {repere?.page === i + 1 && <span className="repere-livre" style={{ top: `${repere.haut * 100}%`, marginTop: 0 }} />}
            </div>
          ))}</div>
        </div>
        {seul ? <button type="button" className="rond quitter-biblio" aria-label="Quitter le plein écran" onClick={() => pleinEcran(false)}><Icone nom="finPleinEcran" /></button> : <>
          <progress className="avance-biblio" max={100} value={pourcentage(ici.page, total)} aria-label="Position dans le livre" />
          {!large && <nav className="seances-nav pages-biblio" aria-label="Navigation dans le livre">{pages}</nav>}
          {!large && <nav className="outils-livre" aria-label="Outils de lecture">
            <button type="button" onClick={() => setRecherche(true)}><Icone nom="recherche" taille={21} />Rechercher</button>
            <button type="button" onClick={() => pleinEcran(true)}><Icone nom="pleinEcran" taille={21} />Plein écran</button>
            <button type="button" onClick={telecharger}><Icone nom="telecharger" taille={21} />Télécharger</button></nav>}</>}
      </div>
      {recherche && <Boite titre="Rechercher dans le livre" fermer={() => setRecherche(false)}>{!texte ? <p>Les pages de ce PDF sont des images numérisées : elles ne contiennent aucun texte à parcourir. La recherche de mots n'y est donc pas possible. Vous pouvez aller directement à une page par son numéro.</p>
        : pdf ? <Recherche pdf={pdf} garde={textes} aller={(l) => aller(l, true)} /> : <p role="status">Ouverture du livre…</p>}</Boite>}
    </main>
  );
}

/** Le texte vient du PDF, lu sur l'appareil au premier usage. Il n'est ni corrigé ni enregistré. */
function Recherche({ pdf, garde, aller }: { pdf: PDFDocumentProxy; garde: React.RefObject<LigneTexte[][] | null>; aller: (l: Lieu) => void }) {
  const [textes, setTextes] = useState(garde.current), [mot, setMot] = useState(''), [rate, setRate] = useState(false);
  useEffect(() => {
    if (garde.current) return;
    let ici = true;
    lirePages(pdf).then((p) => { garde.current = p.map(lignesDePage); if (ici) setTextes(garde.current); }, () => { if (ici) setRate(true); });
    return () => { ici = false; };
  }, [pdf, garde]);
  const trouves = useMemo(() => (textes ? chercher({ textes }, mot) : []), [textes, mot]), sans = textes?.filter((p) => !p.length).length ?? 0;
  if (rate) return <p role="alert" className="alerte">Le texte de ce PDF n'a pas pu être lu.</p>;
  return (
    <div className="recherche-livre explorer">
      <label>Mot ou expression<input type="search" autoFocus value={mot} autoComplete="off" onChange={(e) => setMot(e.target.value)} /></label>
      {!textes ? <p role="status">Lecture du texte…</p> : mot.trim().length > 1 && <p role="status">{trouves.length ? pluriel(trouves.length, 'passage', 'passages') : 'Aucun passage trouvé.'}</p>}
      <ul className="lexique">{trouves.slice(0, 200).map((t, i) => <li key={i}><button type="button" className="passage-livre passage-biblio" onClick={() => aller(t)}><strong>Page {t.page}</strong><span>{t.avant}<mark>{t.mot}</mark>{t.apres}</span></button></li>)}</ul>
      {trouves.length > 200 && <p className="discret">Seuls les 200 premiers passages sont affichés. Précisez votre recherche.</p>}
      {sans > 0 && <p className="discret">{pluriel(sans, "page ne contient pas de texte et n'est", 'pages ne contiennent pas de texte et ne sont')} pas {sans > 1 ? 'parcourues' : 'parcourue'}.</p>}
    </div>
  );
}
