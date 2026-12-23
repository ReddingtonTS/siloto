import { useMemo, useState } from 'react';
import { ABSENTE, aRetravailler, bilan, dejaTravaillees, derniers, interroger, tirer, type Question } from '../../../partage/revisions.ts';
import { classer, type Theme } from '../../../partage/themes-cours.ts';
import { pluriel } from '../../../partage/bilans.ts';
import type { ModeRevision, ReponseRevision, SessionRevision } from '../../../partage/types-fiches.ts';
import { Boite, type F } from '../../composants.tsx';
import { Icone } from '../../icones.tsx';
import { adresseDe, ErreurOuvrage, type OuvragePret } from '../cours/ouvrages.ts';
import { commencer, enCours, GENRES, importerCarnet, insecable, NIVEAUX, nomDeSession, NOMS_RESULTATS, useRevisions, type Revisions } from './donnees.ts';

const jour = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }), heure = (d: string) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function AccueilRevisions() {
  const r = useRevisions();
  if (r.ouvrage === null) return <section className="section" aria-label="Réviser mes cours"><div className="carte"><h2>Réviser mes cours</h2><p>Les questions viennent uniquement de votre livre de cours. Ajoutez-le d'abord dans Mes cours : il reste sur cet appareil.</p><div><a className="bouton principal" href="#/religion/cours"><Icone nom="etude" taille={18} />Ouvrir Mes cours</a></div></div></section>;
  if (r.altere) return <section className="section" aria-label="Réviser mes cours"><div className="carte"><h2>Réviser mes cours</h2><p className="alerte">Votre livre de cours est à importer de nouveau dans Mes cours. Votre historique de révision est conservé.</p></div></section>;
  if (!r.pret || !r.ouvrage) return <p role="status" className="discret">Préparation des questions…</p>;
  return <><Reprise r={r} /><Preparer r={r} ouvrage={r.ouvrage} />{!r.ouvrage.carnet && <AjouterCarnet ouvrage={r.ouvrage} />}<Interroger r={r} ouvrage={r.ouvrage} /><Progression r={r} ouvrage={r.ouvrage} /><Historique r={r} /></>;
}

function Reprise({ r }: { r: Revisions }) {
  const s = r.sessions!.find((x) => enCours(x, r.reponses!));
  if (!s) return null;
  const faites = r.reponses!.filter((x) => x.champs.sessionId === s.id).length;
  return <a className="carte reprise-revision" href={`#/religion/revisions/session/${s.id}`}><Icone nom="lire" taille={24} /><span><strong>Reprendre votre session</strong><span className="discret">{nomDeSession(s.champs)}, {faites} sur {s.champs.questions.length}</span></span><Icone nom="apres" /></a>;
}

const MODES: [ModeRevision, string, string][] = [
  ['tout', 'Toutes les séances', 'Un mélange de tous vos cours'], ['seance', 'Une séance', 'Choisie dans la liste'], ['theme', 'Un thème', 'Le classement de Mes cours'], ['definitions', 'Les définitions', 'Mot pour mot dans le livre'],
  ['ratees', 'À retravailler', 'Pas encore réussies'], ['travaillees', 'Déjà travaillées', 'Les notions déjà rencontrées'], ['cote', 'Mises de côté', 'Gardées pour plus tard'],
];
const LONGUEURS = [5, 10, 20] as const;
type Format = 'tous' | 'qcm' | 'courte' | 'redigees';
const FORMATS: [Format, string][] = [['tous', 'Tous'], ['qcm', 'Choix multiples'], ['courte', 'Réponse courte'], ['redigees', 'À rédiger']];
const auFormat = (f: Format) => (q: Question) => f === 'tous' || (f === 'redigees' ? q.genre !== 'qcm' && q.genre !== 'courte' : q.genre === f);

/** Les thèmes du livre et leurs sous-thèmes, dans l'ordre de Mes cours. */
const aplatir = (t: Theme[], retrait = ''): { nom: string; affiche: string }[] => t.flatMap((x) => [{ nom: x.nom, affiche: retrait + x.nom }, ...aplatir(x.sous, `${retrait}\u2003`)]);

function Preparer({ r, ouvrage }: { r: Revisions; ouvrage: OuvragePret }) {
  const { questions } = r.q!, [mode, setMode] = useState<ModeRevision>('tout'), [seance, setSeance] = useState(''), [theme, setTheme] = useState(''), [niveau, setNiveau] = useState(0), [format, setFormat] = useState<Format>('tous'), [longueur, setLongueur] = useState(10);
  const reponses = useMemo(() => r.reponses!.map((x) => x.champs), [r.reponses]), dernier = useMemo(() => derniers(reponses), [reponses]);
  const themes = useMemo(() => aplatir(classer(ouvrage.index)).filter((t) => questions.some((q) => q.themes.includes(t.nom))), [ouvrage.index, questions]);
  const base = useMemo(() => {
    const cotes = new Set(r.cotes!.map((c) => c.champs.question));
    const l: Partial<Record<ModeRevision, () => Question[]>> = {
      seance: () => questions.filter((q) => q.sources[0]!.seance === Number(seance) || (q.genre !== 'definition' && q.sources.some((s) => s.seance === Number(seance)))), theme: () => questions.filter((q) => q.themes.includes(theme)), definitions: () => questions.filter((q) => q.genre === 'definition'),
      ratees: () => questions.filter((q) => { const x = dernier.get(q.id)?.resultat; return !!x && x !== 'reussie'; }), travaillees: () => dejaTravaillees(questions, reponses), cote: () => questions.filter((q) => cotes.has(q.id)),
    };
    return l[mode]?.() ?? questions;
  }, [mode, seance, theme, questions, dernier, reponses, r.cotes]);
  const choix = base.filter((q) => (!niveau || q.niveau === niveau) && (mode === 'definitions' || auFormat(format)(q))), attend = (mode === 'seance' && !seance) || (mode === 'theme' && !theme), n = longueur ? Math.min(longueur, choix.length) : choix.length;
  const s = ouvrage.index.seances.find((x) => x.n === Number(seance));
  const vide = mode === 'ratees' ? 'Aucune question à retravailler pour le moment.' : mode === 'travaillees' ? 'Aucune notion travaillée pour le moment. Elles apparaîtront après votre première session.' : mode === 'cote' ? 'Aucune question mise de côté.' : base.length ? 'Aucune question ne correspond à ce niveau et à ce format.' : mode === 'seance' ? 'Aucune question pour cette séance : elle ne contient ni définition, ni notion à réviser.' : 'Aucune question.';
  return (
    <section className="section" aria-label="Réviser mes cours">
      <div className="carte preparer-revision">
        <div><h2>Réviser mes cours</h2><p className="discret">{questions.length} questions, toutes rattachées à un passage de votre livre.</p></div>
        <div className="modes-revision" role="group" aria-label="Que réviser">{MODES.map(([k, nom, mot]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}><strong>{nom}</strong><small>{mot}</small></button>)}</div>
        {mode === 'seance' && <label>Séance<select value={seance} onChange={(e) => setSeance(e.target.value)}><option value="">Choisir une séance</option>{ouvrage.index.seances.map((x) => <option key={x.n} value={x.n}>{x.n}. {x.titre}</option>)}</select></label>}
        {mode === 'theme' && <label>Thème<select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="">Choisir un thème</option>{themes.map((t) => <option key={t.nom} value={t.nom}>{t.affiche}</option>)}</select></label>}
        <div className="reglages-revision">
          <div><h3 id="rev-niveau">Niveau</h3><div className="choix" role="group" aria-labelledby="rev-niveau">{['Tous', ...NIVEAUX].map((x, i) => <button key={x} type="button" aria-pressed={niveau === i} onClick={() => setNiveau(i)}>{x}</button>)}</div></div>
          {mode !== 'definitions' && <div><h3 id="rev-format">Format</h3><div className="choix" role="group" aria-labelledby="rev-format">{FORMATS.map(([k, x]) => <button key={k} type="button" aria-pressed={format === k} onClick={() => setFormat(k)}>{x}</button>)}</div></div>}
          <div><h3 id="rev-longueur">Longueur</h3><div className="choix" role="group" aria-labelledby="rev-longueur">{[...LONGUEURS, 0].map((x) => <button key={x} type="button" aria-pressed={longueur === x} onClick={() => setLongueur(x)}>{x ? `${x} questions` : 'Toutes'}</button>)}</div></div>
        </div>
        <div className="lancer-revision">
          <button type="button" className="bouton principal" disabled={attend || !choix.length} onClick={() => void commencer(r.cle, mode, tirer(choix, reponses, n), { cible: mode === 'seance' ? seance : mode === 'theme' ? theme : null, niveau: niveau || null })}><Icone nom="lire" taille={18} />Commencer</button>
          <p role="status" className="discret">{attend ? (mode === 'seance' ? 'Choisissez une séance.' : 'Choisissez un thème.') : choix.length ? `${pluriel(n, 'question', 'questions')} sur ${pluriel(choix.length, 'disponible', 'disponibles')}${mode === 'seance' && s ? `, séance ${s.n}` : ''}. Vous pouvez arrêter à tout moment.` : vide}</p>
        </div>
      </div>
    </section>
  );
}

export function AjouterCarnet({ ouvrage, simple = false }: { ouvrage: OuvragePret; simple?: boolean }) {
  const [retour, setRetour] = useState(''), [erreur, setErreur] = useState('');
  const choisir = async (f: File | undefined) => {
    if (!f) return;
    setRetour(''); setErreur('');
    try { setRetour(`${await importerCarnet(f, ouvrage)} questions ajoutées, chacune vérifiée dans votre livre.`); } catch (e) { setErreur(e instanceof ErreurOuvrage ? e.message : "Ce carnet n'a pas pu être enregistré. Rien n'a été modifié."); }
  };
  return (
    <section className={simple ? undefined : 'section'} aria-label="Carnet de questions"><div className={simple ? 'carnet-revision' : 'carte carnet-revision'}>
      {!simple && <><h2>Ajouter le carnet de questions</h2><p>Sans lui, seules les définitions du livre peuvent être révisées. Il apporte les choix multiples, les comparaisons, les réflexions et les synthèses. Comme votre livre, il est personnel : il reste sur cet appareil et dans vos copies de sauvegarde.</p></>}
      <label>{simple ? 'Remplacer par une autre édition' : 'Fichier du carnet'}<input type="file" accept="application/json,.json" onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {retour && <p role="status">{retour}</p>}{erreur && <p role="alert" className="alerte">{erreur}</p>}
    </div></section>
  );
}

function Interroger({ r, ouvrage }: { r: Revisions; ouvrage: OuvragePret }) {
  const [saisie, setSaisie] = useState(''), [demande, setDemande] = useState(''), t = useMemo(() => (demande ? interroger(ouvrage.index, demande) : null), [ouvrage.index, demande]);
  const poser = (x: string) => { setSaisie(x); setDemande(x.trim()); };
  return (
    <section className="section" aria-label="Interroger mes cours"><div className="carte interroger-revision">
      <div><h2>Interroger mes cours</h2><p className="discret">Siloto montre les passages de vos cours. Il ne rédige aucune réponse et n'utilise pas Internet.</p></div>
      <form onSubmit={(e) => { e.preventDefault(); poser(saisie); }}><input type="search" aria-label="Votre question" placeholder="Votre question ou un mot" value={saisie} onChange={(e) => setSaisie(e.target.value)} /><button type="submit" className="bouton principal" disabled={saisie.trim().length < 2}>Chercher</button></form>
      {t && <div role="status">
        {t.passages.length ? <p>{pluriel(t.passages.length, 'passage trouvé', 'passages trouvés')}.</p>
          : t.absents.length || !t.presents.length ? <><p className="absente-revision">{ABSENTE}</p>{t.absents.length > 0 && <p className="discret">{t.absents.length > 1 ? 'Ces mots ne sont écrits' : "Ce mot n'est écrit"} dans aucune séance : {t.absents.map((x) => `« ${x} »`).join(', ')}.{t.presents.length > 0 ? ' Le sujet peut être traité avec d\'autres mots.' : ''}</p>}</>
            : <p>Aucun passage ne réunit tous ces mots. Cherchez-les un par un pour vérifier.</p>}
        {!t.passages.length && t.presents.length > 0 && <p className="puces-revision">{t.presents.map((x) => <button key={x} type="button" className="bouton" onClick={() => poser(x)}>Chercher « {x} »</button>)}</p>}
      </div>}
      {t && t.passages.length > 0 && <ul className="sources-revision">{t.passages.slice(0, 12).map((p, i) => <li key={i}><blockquote>{insecable(p.extrait)}</blockquote><a href={adresseDe(r.cle, p)}>Séance {p.seance}, page {p.page}<Icone nom="apres" taille={16} /></a></li>)}</ul>}
      {t && t.passages.length > 12 && <p className="discret">Les 12 premiers passages sont montrés. Précisez votre question pour les autres.</p>}
    </div></section>
  );
}

function Progression({ r, ouvrage }: { r: Revisions; ouvrage: OuvragePret }) {
  const { questions, refusees } = r.q!, dernier = useMemo(() => derniers(r.reponses!.map((x) => x.champs)), [r.reponses]), b = bilan(questions, dernier), notions = useMemo(() => aRetravailler(questions, dernier), [questions, dernier]);
  const [toutes, setToutes] = useState(false), pc = (n: number) => `${(n / b.total) * 100}%`, carnet = ouvrage.carnet;
  return (
    <section className="section" aria-label="Votre progression">
      <h2>Votre progression</h2>
      <div className="carte">
        {!b.posees ? <p>Aucune question évaluée pour le moment. Vos résultats apparaîtront ici après votre première session.</p> : <>
          <div className="barre-revision" aria-hidden="true"><i data-r="reussie" style={{ width: pc(b.reussie) }} /><i data-r="partielle" style={{ width: pc(b.partielle) }} /><i data-r="aRevoir" style={{ width: pc(b.aRevoir) }} /></div>
          <dl className="legende-revision"><div data-r="reussie"><dt>Réussies</dt><dd>{b.reussie}</dd></div><div data-r="partielle"><dt>En partie</dt><dd>{b.partielle}</dd></div><div data-r="aRevoir"><dt>À retravailler</dt><dd>{b.aRevoir}</dd></div><div data-r="jamais"><dt>Pas encore posées</dt><dd>{b.jamais}</dd></div></dl>
          <p className="discret">D'après votre dernière réponse à chaque question. Une question pas encore posée ne compte ni comme acquise, ni comme ratée.</p>
          <Evolution r={r} />
        </>}
      </div>
      {notions.length > 0 && <div className="carte"><h3>Notions à retravailler</h3>
        <p className="puces-revision">{(toutes ? notions : notions.slice(0, 12)).map((n) => <button key={n.nom} type="button" className="bouton" onClick={() => void commencer(r.cle, 'reprise', tirer(n.questions, [], n.questions.length), { cible: n.nom })}>{n.nom}{n.questions.length > 1 ? ` (${n.questions.length})` : ''}</button>)}</p>
        {notions.length > 12 && !toutes && <div><button type="button" className="petit" onClick={() => setToutes(true)}>Voir les {notions.length} notions</button></div>}</div>}
      <details className="carte"><summary>Par séance</summary><ul className="par-seance">{ouvrage.index.seances.map((s) => { const x = bilan(questions.filter((q) => q.sources[0]!.seance === s.n), dernier); return <li key={s.n}><span><strong>{s.n}. {s.titre}</strong><span className="discret">{!x.total ? 'Aucune question' : !x.posees ? `Pas encore commencée, ${pluriel(x.total, 'question', 'questions')}` : `${pluriel(x.posees, 'question posée', 'questions posées')} sur ${x.total}, ${pluriel(x.reussie, 'réussie', 'réussies')}`}</span></span></li>; })}</ul></details>
      <details className="carte"><summary>D'où viennent les questions</summary>
        <p>{pluriel(questions.filter((q) => q.genre === 'definition').length, 'question vient', 'questions viennent')} des définitions du livre, mot pour mot.{carnet ? ` ${questions.filter((q) => q.genre !== 'definition').length} viennent du carnet, édition ${carnet.edition}. Elles ont été rédigées à partir de vos seules séances. À chaque ouverture, Siloto vérifie que leurs extraits sont écrits dans le livre, à la page indiquée.` : ''}</p>
        {refusees.length > 0 && <p className="alerte">{pluriel(refusees.length, 'question est écartée', 'questions sont écartées')} : un extrait n'a pas été retrouvé dans le livre.</p>}
        <p>Les réponses rédigées ne sont jamais notées par Siloto : c'est vous qui les évaluez.</p>
        {carnet && <AjouterCarnet ouvrage={ouvrage} simple />}</details>
    </section>
  );
}

const compter = (l: F<ReponseRevision>[]) => ({ reussie: l.filter((x) => x.champs.resultat === 'reussie').length, partielle: l.filter((x) => x.champs.resultat === 'partielle').length, aRevoir: l.filter((x) => x.champs.resultat === 'aRevoir').length });
const phrase = (c: ReturnType<typeof compter>) => { const n = c.reussie + c.partielle + c.aRevoir; return n ? `${pluriel(c.reussie, 'réussie', 'réussies')} sur ${pluriel(n, 'évaluée', 'évaluées')}` : 'aucune réponse évaluée'; };

function Evolution({ r }: { r: Revisions }) {
  const l = r.sessions!.map((s) => ({ s, c: compter(r.reponses!.filter((x) => x.champs.sessionId === s.id)) })).filter(({ c }) => c.reussie + c.partielle + c.aRevoir).slice(0, 12).reverse();
  if (l.length < 2) return <p className="discret">L'évolution s'affichera à partir de deux sessions.</p>;
  return (
    <figure className="evolution-revision"><figcaption>Évolution de vos {l.length} dernières sessions</figcaption>
      <ol>{l.map(({ s, c }) => { const n = c.reussie + c.partielle + c.aRevoir; return <li key={s.id} title={`${jour(s.champs.creeLe)} : ${phrase(c)}`}><span className="colonne" aria-hidden="true">{(['aRevoir', 'partielle', 'reussie'] as const).map((k) => c[k] > 0 && <i key={k} data-r={k} style={{ height: `${(c[k] / n) * 100}%` }} />)}</span><small aria-hidden="true">{c.reussie}/{n}</small><span className="lu">{jour(s.champs.creeLe)} : {phrase(c)}</span></li>; })}</ol>
      <p className="discret">Part des réponses réussies, en partie et à retravailler dans chaque session, de la plus ancienne à la plus récente. Des sessions de niveaux différents ne se comparent pas directement.</p></figure>
  );
}

function Historique({ r }: { r: Revisions }) {
  const [max, setMax] = useState(5), [id, setId] = useState<string | null>(null), l = r.sessions!, s = l.find((x) => x.id === id);
  if (!l.length) return null;
  const de = (x: F<SessionRevision>) => r.reponses!.filter((y) => y.champs.sessionId === x.id);
  return (
    <section className="section" aria-label="Sessions réalisées"><h2>Sessions réalisées</h2>
      <ul className="carte">{l.slice(0, max).map((x) => <li key={x.id}><button type="button" className="fiche" onClick={() => setId(x.id)}><span><strong>{nomDeSession(x.champs)}</strong><span className="discret">{jour(x.champs.creeLe)} à {heure(x.champs.creeLe)}, {phrase(compter(de(x)))}{enCours(x, r.reponses!) ? ', en cours' : ''}</span></span><Icone nom="apres" taille={18} /></button></li>)}</ul>
      {l.length > max && <div><button type="button" className="bouton" onClick={() => setMax(max + 20)}>Voir les sessions précédentes</button></div>}
      {s && <Boite titre={nomDeSession(s.champs)} fermer={() => setId(null)}><div className="section page-cours historique-revision">
        <p className="discret">{jour(s.champs.creeLe)} à {heure(s.champs.creeLe)}, {pluriel(s.champs.questions.length, 'question', 'questions')}</p>
        {!de(s).length ? <p>Aucune réponse dans cette session.</p> : <ul>{de(s).map((x) => <li key={x.id}><p className="discret">{GENRES[x.champs.genre]}, {x.champs.seances.length > 1 ? 'séances' : 'séance'} {x.champs.seances.join(', ')}</p><strong>{insecable(x.champs.enonce)}</strong><p className="donnee">{x.champs.reponse ?? 'Je ne sais pas'}</p><p className="pastille" data-r={x.champs.resultat ?? undefined}>{x.champs.resultat ? NOMS_RESULTATS[x.champs.resultat] : 'Non évaluée'}</p></li>)}</ul>}
        <div><a className="bouton principal" href={`#/religion/revisions/session/${s.id}`}>{enCours(s, r.reponses!) ? 'Reprendre la session' : 'Revoir avec les corrections'}</a></div>
      </div></Boite>}
    </section>
  );
}
