import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { chercherInventaire, questionsParNotion, type Divergence, type Element, type Endroit, type InventairePret, type Notion, type PointAVerifier, type TypeElement } from '../../../partage/inventaire.ts';
import { chercher, plat, seanceA, type Lieu } from '../../../partage/ouvrage.ts';
import type { Question } from '../../../partage/revisions.ts';
import type { ReponseCours } from '../../../partage/types-fiches.ts';
import { visibles, type F } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { commencer, insecable, jour } from '../revisions/donnees.ts';
import { Vers, type Commun } from './Vers.tsx';
import { adresseVue, deplies, type Vue } from './vues.ts';

interface Contexte extends Commun { inv: InventairePret; /** Dans le lecteur : change de vue sans quitter le livre. */ voir?: ((v: Vue) => void) | undefined; /** Séance affichée à côté, dans le lecteur. */ seanceLue?: number | undefined }

const ENTREES: [Vue['o'], string][] = [['themes', 'Thèmes'], ['seances', 'Séances'], ['vocabulaire', 'Vocabulaire'], ['verifier', 'À vérifier']];
const entreeDe = (v: Vue) => (v.o === 'notion' ? 'themes' : v.o === 'seance' ? 'seances' : v.o);

/** Les types d'éléments, réunis comme on les lit. */
const GROUPES: [string, TypeElement[]][] = [
  ['Définitions', ['Définition', 'Définition hors tableau']], ['Règles et conditions', ['Règle', 'Condition ou pilier', 'Obligation', 'Recommandation', 'Interdiction', 'Exception']], ['Avis des écoles', ["Avis d'école"]], ['Méthodes', ['Méthode']],
  ['Explications', ['Explication', 'Notion ou fait']], ['Exemples et analogies', ['Exemple', 'Analogie']], ['Références et citations', ['Référence ou citation']], ['Questions posées dans le cours', ['Question']], ['Suivi du cours', ['Travail ou suite annoncée', 'Organisation et suivi']],
];

/** Lien vers une autre vue du parcours. */
function A({ c, vue, children, ...reste }: { c: Contexte; vue: Vue; children: ReactNode; className?: string; 'aria-current'?: 'page' | undefined }) {
  return <a {...reste} href={adresseVue(c.cle, vue)} onClick={c.voir && ((e) => { e.preventDefault(); c.voir!(vue); })}>{children}</a>;
}
const Ou = ({ c, p }: { c: Contexte; p: Endroit }) => <Vers c={c} lieu={p}>Séance {p.seance}, page {p.page}</Vers>;
const Cite = ({ t, terme }: { t: string; terme?: string | undefined }) => <div className="cite-livre">{terme && <strong>{terme}</strong>}<q>{insecable(t)}</q></div>;

/** Tout ce qui mène au contenu du livre : thèmes, séances, vocabulaire, points à vérifier, et la recherche, toujours là. */
export function Parcours({ vue, questions, chercherDabord, ...c }: Contexte & { vue: Vue; questions?: readonly Question[] | undefined; chercherDabord?: boolean }) {
  const [saisie, setSaisie] = useState(''), q = useDeferredValue(saisie), champ = useRef<HTMLInputElement>(null), boite = useRef<HTMLDivElement>(null), ici = entreeDe(vue), points = c.inv.divergences.length + c.inv.aVerifier.length;
  // Ouvrir un résultat referme la recherche.
  const cible = adresseVue(c.cle, vue);
  useEffect(() => setSaisie(''), [cible]);
  // À côté des pages, une nouvelle vue commence en haut.
  useLayoutEffect(() => { boite.current?.closest('aside, dialog')?.scrollTo(0, 0); }, [cible]);
  useEffect(() => { if (chercherDabord) champ.current?.focus(); }, [chercherDabord]);
  return (
    <div ref={boite} className="explorer parcours">
      <input ref={champ} type="search" aria-label="Chercher dans vos cours" placeholder="Notion, terme ou mot du livre" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      {q.trim().length > 1 ? <Trouve {...c} q={q} vider={() => setSaisie('')} /> : <>
        <nav className="choix choix-livre" aria-label="Parcourir le livre">{ENTREES.map(([o, nom]) => <A key={o} c={c} vue={{ o } as Vue} aria-current={o === ici ? 'page' : undefined}>{nom}{o === 'verifier' && <small>{points}</small>}</A>)}</nav>
        {vue.o === 'themes' ? (vue.m !== undefined && c.inv.source.matieres[vue.m] ? <Matiere c={c} m={vue.m} /> : <Matieres c={c} />)
          : vue.o === 'notion' ? (c.inv.notions.has(vue.k) ? <UneNotion key={vue.k} c={c} n={c.inv.notions.get(vue.k)!} questions={questions} /> : <p>Cette notion n'est pas dans votre inventaire.</p>)
            : vue.o === 'seances' ? <Seances c={c} /> : vue.o === 'seance' ? <UneSeance key={vue.n} c={c} n={vue.n} /> : vue.o === 'vocabulaire' ? <Vocabulaire c={c} /> : <AVerifier c={c} />}
      </>}
    </div>
  );
}

function Matieres({ c }: { c: Contexte }) {
  const compte = useMemo(() => c.inv.source.matieres.map((_, m) => [...c.inv.notions.values()].filter((n) => n.matiere === m).length), [c.inv]);
  return <ul className="matieres-livre">{c.inv.source.matieres.map((m, i) => <li key={m.nom}><A c={c} vue={{ o: 'themes', m: i }}><strong>{m.nom}</strong><span>{m.themes.map((t) => t.nom).join(', ')}</span><span className="discret">{pluriel(compte[i]!, 'notion', 'notions')}</span></A></li>)}</ul>;
}

function Matiere({ c, m }: { c: Contexte; m: number }) {
  const { nom, themes } = c.inv.source.matieres[m]!;
  return (
    <div className="vue-livre">
      <p className="fil-livre"><A c={c} vue={{ o: 'themes' }}>Toutes les matières</A></p>
      <h3>{nom}</h3>
      <div className="themes-livre">{themes.map((t) => <Pli key={t.nom} id={`${c.cle}/${nom}/${t.nom}`} nom={t.nom} detail={t.sous.length > 1 || t.sous[0]!.nom !== t.nom ? t.sous.map((s) => s.nom).join(', ') : pluriel(t.sous[0]!.notions.length, 'notion', 'notions')} ouvert={themes.length === 1}>
        {t.sous.map((s) => <section key={s.nom}>{(t.sous.length > 1 || s.nom !== t.nom) && <h4>{s.nom}</h4>}<Notions c={c} cles={s.notions.map((n) => n.cle)} /></section>)}
      </Pli>)}</div>
    </div>
  );
}
const Notions = ({ c, cles }: { c: Contexte; cles: readonly string[] }) => <ul className="puces-livre">{cles.map((k) => { const n = c.inv.notions.get(k)!; return <li key={k}><A c={c} vue={{ o: 'notion', k }}>{n.nom}</A></li>; })}</ul>;

function UneNotion({ c, n, questions }: { c: Contexte; n: Notion; questions: readonly Question[] | undefined }) {
  const m = c.inv.source.matieres[n.matiere]!, t = m.themes[n.theme]!, s = t.sous[n.sous]!, seances = [...new Set(n.elements.map((e) => e.seance))].sort((a, b) => a - b), voisines = s.notions.filter((x) => x.cle !== n.cle).map((x) => x.cle);
  const siennes = useMemo(() => (questions ? questionsParNotion(c.inv, questions).get(n.cle) ?? [] : []), [c.inv, questions, n.cle]), divergences = c.inv.divergences.filter((d) => d.notion === n.cle);
  const liees = n.liees.filter((k) => !voisines.includes(k)).slice(0, 12);
  return (
    <article className="vue-livre">
      <p className="fil-livre"><A c={c} vue={{ o: 'themes', m: n.matiere }}>{m.nom}</A><span>{t.nom}</span><span>{s.nom}</span></p>
      <h3>{n.nom}</h3>
      <p className="discret">{pluriel(n.elements.length, 'élément', 'éléments')}, {seances.length > 1 ? 'séances' : 'séance'} {seances.map((x, i) => <span key={x}>{i > 0 && ', '}<A c={c} vue={{ o: 'seance', n: x }}>{x}</A></span>)}</p>
      {siennes.length > 0 && <div><button type="button" className="bouton" onClick={() => void commencer(c.cle, 'theme', siennes.slice(0, 1_000), { cible: n.nom.slice(0, 200) })}><Icone nom="repeter" taille={18} />Réviser cette notion ({pluriel(siennes.length, 'question', 'questions')})</button></div>}
      {divergences.map((d) => <UneDivergence key={d.id} c={c} d={d} />)}
      <Elements c={c} elements={n.elements} />
      {liees.length > 0 && <section><h4>Notions liées</h4><Notions c={c} cles={liees} /></section>}
      {voisines.length > 0 && <section><h4>Dans « {s.nom} »</h4><Notions c={c} cles={voisines} /></section>}
    </article>
  );
}

/** Des éléments par genre. Le texte entre guillemets est celui du livre ; la phrase au-dessus est une description. */
function Elements({ c, elements, notions }: { c: Contexte; elements: readonly Element[]; /** Nomme la notion de chaque élément. */ notions?: boolean }) {
  return <>{GROUPES.map(([nom, types]) => {
    const l = elements.filter((e) => types.includes(e.type));
    return l.length > 0 && <section key={nom}><h4>{nom} <span className="discret">{l.length}</span></h4><ul className="elements-livre">{l.map((e) => <UnElement key={e.id} c={c} e={e} genre={types.length > 1 && e.type !== 'Définition'} notion={notions} />)}</ul></section>;
  })}</>;
}
function UnElement({ c, e, genre, notion }: { c: Contexte; e: Element; genre?: boolean; notion?: boolean | undefined }) {
  const [p, ...autres] = e.passages, reste = autres.filter((x, i) => ![p!, ...autres.slice(0, i)].some((y) => y.page === x.page));
  return (
    <li>
      {genre && <span className="genre-livre">{e.type}</span>}
      <strong>{insecable(e.enonce)}</strong>
      <Cite t={e.definition ?? p!.texte} terme={e.definition ? undefined : p!.terme} />
      <p className="source-livre"><Ou c={c} p={p!} />{reste.length > 0 && <span>Repris page {reste.map((x, i) => <span key={x.page}>{i > 0 && ', '}<Vers c={c} lieu={x}>{x.page}</Vers></span>)}</span>}{notion && <A c={c} vue={{ o: 'notion', k: e.notions[0]! }}>{c.inv.notions.get(e.notions[0]!)!.nom}</A>}</p>
    </li>
  );
}

function Seances({ c }: { c: Contexte }) {
  const ligne = useRef<HTMLLIElement>(null), ici = c.seanceLue;
  useEffect(() => { ligne.current?.scrollIntoView({ block: 'nearest' }); }, [ici]);
  return <ol className="seances-livre" aria-label="Séances">{c.index.seances.map((s) => <li key={s.n} ref={s.n === ici ? ligne : undefined} className={s.n === ici ? 'ici' : undefined}><div className="seance-livre"><A c={c} vue={{ o: 'seance', n: s.n }}><span className="numero-livre" aria-hidden="true">{s.n}</span><span><strong><span className="lu">Séance {s.n} : </span>{s.titre}</strong><span className="discret">{s.date ?? 'Date non renseignée'}, pages {s.page} à {s.finPage}</span></span></A></div></li>)}
    {c.index.annexes.map((a) => <li key={`${a.page}-${a.nom}`}><Vers c={c} lieu={a} className="annexe-livre"><span>{a.nom}</span><span className="discret">p. {a.page}</span></Vers></li>)}</ol>;
}
function UneSeance({ c, n }: { c: Contexte; n: number }) {
  const i = c.index.seances.findIndex((x) => x.n === n), s = c.index.seances[i], elements = useMemo(() => c.inv.elements.filter((e) => e.seance === n), [c.inv, n]);
  if (!s) return <p>Cette séance n'est pas dans le livre.</p>;
  const points = [...c.inv.divergences, ...c.inv.aVerifier].filter((d) => d.passages.some((p) => p.seance === n)), notions = [...new Set(elements.map((e) => e.notions[0]!))];
  return (
    <article className="vue-livre">
      <p className="fil-livre"><A c={c} vue={{ o: 'seances' }}>Toutes les séances</A></p>
      <h3>Séance {s.n}. {insecable(s.titre)}</h3>
      <p className="discret">{s.date ?? 'Date non renseignée'}, pages {s.page} à {s.finPage}</p>
      <div><Vers c={c} lieu={s} className="bouton"><Icone nom="livre" taille={18} />Lire cette séance</Vers></div>
      {s.resume && <section><h4>Résumé du livre</h4><Cite t={s.resume} /></section>}
      {s.sousChapitres.length > 0 && <section><h4>Chapitres</h4><ul className="chapitres-livre">{s.sousChapitres.map((x) => <li key={`${x.page}-${x.haut}`}><Vers c={c} lieu={x}>{x.nom}<span className="discret"> p. {x.page}</span></Vers></li>)}</ul></section>}
      {notions.length > 0 && <section><h4>Notions</h4><Notions c={c} cles={notions} /></section>}
      {points.length > 0 && <section><h4>À vérifier</h4><p>{points.map((d) => d.sujet).join(' ; ')}. <A c={c} vue={{ o: 'verifier' }}>Voir les passages</A></p></section>}
      <Elements c={c} elements={elements} notions />
      <p className="suite-livre">{i > 0 && <A c={c} vue={{ o: 'seance', n: c.index.seances[i - 1]!.n }}>Séance {c.index.seances[i - 1]!.n}</A>}{c.index.seances[i + 1] && <A c={c} vue={{ o: 'seance', n: c.index.seances[i + 1]!.n }}>Séance {c.index.seances[i + 1]!.n}</A>}</p>
    </article>
  );
}

type Mot = InventairePret['source']['vocabulaire'][number];
function UnMot({ c, v }: { c: Contexte; v: Mot }) {
  const formes = v.formes.filter((f) => !plat(v.nom).includes(plat(f))), definies = new Set(v.definitions.map((d) => c.inv.parId.get(d)!.seance)), ailleurs = v.presences.filter((p) => !definies.has(p.seance));
  return (
    <li>
      <strong>{v.nom}</strong>
      {formes.length > 0 && <span className="discret">Aussi écrit : {formes.join(', ')}</span>}
      {v.definitions.map((d) => { const e = c.inv.parId.get(d)!; return <div key={d} className="definition-livre">{plat(e.enonce) !== plat(v.nom) && <em>{e.enonce}</em>}<Cite t={e.definition ?? e.passages[0]!.texte} /><p className="source-livre"><Ou c={c} p={e.passages[0]!} /><A c={c} vue={{ o: 'notion', k: e.notions[0]! }}>{c.inv.notions.get(e.notions[0]!)!.nom}</A></p></div>; })}
      {!v.definitions.length && <p>{v.sens ? `Sans définition dans le livre. D'après le passage : ${v.sens}.` : 'Sans définition dans le livre.'}</p>}
      {ailleurs.length > 0 && <p className="source-livre"><span>Présent {definies.size ? 'aussi ' : ''}en {ailleurs.length > 1 ? 'séances' : 'séance'} {ailleurs.map((p, i) => <span key={p.seance}>{i > 0 && ', '}<Vers c={c} lieu={{ page: p.pages[0]!, haut: 0 }}>{p.seance}</Vers></span>)}</span></p>}
    </li>
  );
}
function Vocabulaire({ c }: { c: Contexte }) {
  const [filtre, setFiltre] = useState(''), f = plat(filtre.trim()).replaceAll("'", ''), l = useMemo(() => [...c.inv.source.vocabulaire].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), [c.inv]);
  const vus = l.filter((v) => [v.nom, ...v.formes].some((x) => plat(x).replaceAll("'", '').includes(f)));
  return (
    <div className="vue-livre">
      <p className="discret">{pluriel(l.length, 'terme', 'termes')}. Un terme défini plusieurs fois garde toutes ses définitions.</p>
      <input type="search" aria-label="Filtrer le vocabulaire" placeholder="Filtrer les termes" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
      <ul className="lexique mots-livre">{vus.map((v) => <UnMot key={v.nom} c={c} v={v} />)}</ul>
      {!vus.length && <p className="discret">Aucun terme ne correspond.</p>}
    </div>
  );
}

const reponsesDuCours = (f: ReturnType<typeof useFiches>, cle: string) => visibles<ReponseCours>(f).filter((x) => x.champs.ouvrage === cle);
/** Ce que la personne note sur un point. Le livre et l'inventaire ne changent pas. */
function Reponse({ cle, point, sujet }: { cle: string; point: string; sujet: string }) {
  const note: F<ReponseCours> | undefined = reponsesDuCours(useFiches('reponseCours'), cle).filter((x) => x.champs.point === point).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe))[0], [ouvert, setOuvert] = useState(false);
  const garder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texte = String(new FormData(e.currentTarget).get('texte') ?? '').trim();
    if (texte) await saisir('reponseCours', note?.id ?? crypto.randomUUID(), 'modifier', { ouvrage: cle, point, sujet, texte, creeLe: new Date().toISOString() });
    else if (note) await saisir('reponseCours', note.id, 'supprimer');
    setOuvert(false);
  };
  if (ouvert) return <form className="reponse-cours" onSubmit={(e) => void garder(e)}><label>Réponse du professeur<textarea name="texte" rows={3} maxLength={5_000} defaultValue={note?.champs.texte ?? ''} autoFocus /></label><div className="actions"><button className="bouton principal">Enregistrer</button><button type="button" className="bouton" onClick={() => setOuvert(false)}>Annuler</button></div></form>;
  return note ? <div className="reponse-cours"><h5>Réponse du professeur, notée par vous le {jour(note.champs.creeLe)}</h5><p>{note.champs.texte}</p><div><button type="button" className="bouton" onClick={() => setOuvert(true)}>Modifier</button></div></div>
    : <div><button type="button" className="bouton" onClick={() => setOuvert(true)}><Icone nom="modifier" taille={17} />Noter la réponse du professeur</button></div>;
}

export function UneDivergence({ c, d, titre }: { c: Commun; d: Divergence; titre?: boolean }) {
  return (
    <section className="divergence-cours" aria-label={d.sujet}>
      <h4>{titre ? d.sujet : `À vérifier : ${d.sujet}`}</h4>
      <p className="discret">{d.nature}. Vérification auprès du professeur nécessaire.</p>
      <ul>{d.passages.map((p, i) => <li key={i}><Cite t={p.texte} terme={p.terme} /><p className="source-livre"><Vers c={c} lieu={p}>{p.libelle}, page {p.page}</Vers></p></li>)}</ul>
      <p><strong>Écart.</strong> {insecable(d.ecart)}</p>
      <p><strong>À demander.</strong> {insecable(d.question)}</p>
      <Reponse cle={c.cle} point={d.id} sujet={d.sujet} />
    </section>
  );
}
function UnPoint({ c, d }: { c: Contexte; d: PointAVerifier }) {
  return <section className="divergence-cours" aria-label={d.sujet}><h4>{insecable(d.sujet)}</h4><p>{insecable(d.raison)}</p><ul>{d.passages.map((p, i) => <li key={i}><Cite t={p.texte} terme={p.terme} /><p className="source-livre"><Ou c={c} p={p} /></p></li>)}</ul><Reponse cle={c.cle} point={d.id} sujet={d.sujet} /></section>;
}

function AVerifier({ c }: { c: Contexte }) {
  const [reste, setReste] = useState(false), { source, divergences, aVerifier } = c.inv, notes = new Set(reponsesDuCours(useFiches('reponseCours'), c.cle).map((x) => x.champs.point)), garde = (d: { id: string }) => !reste || !notes.has(d.id), total = divergences.length + aVerifier.length, faits = [...divergences, ...aVerifier].filter((d) => notes.has(d.id)).length;
  return (
    <div className="vue-livre">
      <p>Les passages sont conservés tels quels et aucun n'est préféré. Notez ici ce que répond votre professeur.</p>
      <div className="choix" role="group" aria-label="Points affichés"><button type="button" aria-pressed={!reste} onClick={() => setReste(false)}>Tous ({total})</button><button type="button" aria-pressed={reste} onClick={() => setReste(true)}>Sans réponse ({total - faits})</button></div>
      {[...new Set(divergences.map((d) => d.nature))].map((nature) => { const l = divergences.filter((d) => d.nature === nature && garde(d)); return l.length > 0 && <Pli key={nature} id={`${c.cle}/${nature}`} nom={nature} n={l.length}>{l.map((d) => <UneDivergence key={d.id} c={c} d={d} titre />)}</Pli>; })}
      {aVerifier.some(garde) && <Pli id={`${c.cle}/incertain`} nom="Points incertains" n={aVerifier.filter(garde).length}>{aVerifier.filter(garde).map((d) => <UnPoint key={d.id} c={c} d={d} />)}</Pli>}
      {source.absents.length > 0 && <Pli id={`${c.cle}/absents`} nom="Annoncé, mais absent du livre" n={source.absents.length}><ul className="lexique">{source.absents.map((x) => <li key={x.sujet}><strong>{insecable(x.sujet)}</strong><p>{insecable(x.constat)}</p><span className="discret">{x.ou}</span></li>)}</ul></Pli>}
      {source.voisins.length > 0 && <Pli id={`${c.cle}/voisins`} nom="Mots voisins à ne pas confondre" n={source.voisins.length}><ul className="lexique">{source.voisins.map((x) => <li key={x.un}><strong>{insecable(x.un)}</strong><strong>{insecable(x.autre)}</strong><p>{insecable(x.difference)}</p></li>)}</ul></Pli>}
      {source.orthographes && <Pli id={`${c.cle}/orthographes`} nom="Orthographes multiples ou douteuses"><p>{insecable(source.orthographes)}</p></Pli>}
    </div>
  );
}
/** Partie à déplier. Elle reste ouverte quand on revient. */
function Pli({ id, nom, n, detail, ouvert = false, children }: { id: string; nom: string; n?: number; detail?: string; ouvert?: boolean; children: ReactNode }) {
  const [depart] = useState(ouvert || deplies.has(id));
  return <details className="theme-livre pli-livre" open={depart} onToggle={(e) => { if (e.currentTarget.open) deplies.add(id); else deplies.delete(id); }}><summary><strong>{nom}{n !== undefined && <span className="discret"> ({n})</span>}</strong>{detail && <span className="discret">{detail}</span>}</summary>{children}</details>;
}

const PAS = 30;
function Trouve({ q, vider, ...c }: Contexte & { q: string; vider: () => void }) {
  const [max, setMax] = useState(PAS), r = useMemo(() => chercherInventaire(c.inv, q), [c.inv, q]), passages = useMemo(() => chercher(c.index, q).map((x) => ({ ...x, n: seanceA(c.index, x)?.n ?? null })).sort((a, b) => Number(!a.n) - Number(!b.n)), [c.index, q]);
  const rien = !r.notions.length && !r.vocabulaire.length && !r.elements.length && !passages.length;
  // La vue ouverte peut déjà être celle du résultat : la recherche se referme quand même.
  return (
    <div className="vue-livre resultats-livre" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) vider(); }}>
      <p role="status" className="discret">{rien ? 'Rien ne correspond dans vos cours.' : [r.notions.length && pluriel(r.notions.length, 'notion', 'notions'), r.vocabulaire.length && pluriel(r.vocabulaire.length, 'terme', 'termes'), r.elements.length && pluriel(r.elements.length, 'élément', 'éléments'), passages.length && `${pluriel(passages.length, 'passage', 'passages')} du livre`].filter(Boolean).join(', ')}</p>
      {r.notions.length > 0 && <section><h4>Notions</h4><Notions c={c} cles={r.notions.slice(0, max).map((n) => n.cle)} /></section>}
      {r.vocabulaire.length > 0 && <Pli id={`${c.cle}/trouves`} nom="Vocabulaire" n={r.vocabulaire.length}><ul className="lexique mots-livre">{r.vocabulaire.slice(0, max).map((v) => <UnMot key={v.nom} c={c} v={v} />)}</ul></Pli>}
      {r.elements.length > 0 && <section><h4>Éléments du cours</h4><ul className="elements-livre">{r.elements.slice(0, max).map((e) => <UnElement key={e.id} c={c} e={e} genre notion />)}</ul></section>}
      {passages.length > 0 && <section><h4>Dans le texte du livre</h4><ul className="lexique">{passages.slice(0, max).map((p, i) => <li key={i}><Vers c={c} lieu={p as Lieu} className="passage-livre"><span>{p.avant}<mark>{p.mot}</mark>{p.apres}</span><span className="discret">{p.n ? `Séance ${p.n}` : 'Hors des séances'}, page {p.page}</span></Vers></li>)}</ul></section>}
      {Math.max(r.elements.length, passages.length) > max && <button type="button" className="bouton" onClick={() => setMax(max + PAS)}>Afficher la suite</button>}
    </div>
  );
}
