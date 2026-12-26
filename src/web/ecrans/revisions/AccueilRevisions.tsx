import { useMemo, useState } from 'react';
import { ABSENTE, aRetravailler, bilan, derniers, estExtraite, evaluees, interroger, tirer, type Question } from '../../../partage/revisions.ts';
import { classer, type Theme } from '../../../partage/themes-cours.ts';
import { plat } from '../../../partage/ouvrage.ts';
import { pluriel } from '../../../partage/bilans.ts';
import { RESULTATS, type ModeRevision, type Resultat } from '../../../partage/types-fiches.ts';
import { Icone } from '../../icones.tsx';
import { useEtroit } from '../../panneaux.tsx';
import { PROTEGEE } from '../../mode.ts';
import { adresseDe, ErreurOuvrage, type OuvragePret } from '../cours/ouvrages.ts';
import { adresseHistorique, commencer, compter, enCours, heure, importerCarnet, insecable, jour, NIVEAUX, nomDeSession, nomOrigine, NOMS_RESULTATS, reponsesDe, useRevisions, type Revisions } from './donnees.ts';

export function AccueilRevisions() {
  const r = useRevisions(), etroit = useEtroit();
  // Sur téléphone, une ligne suffit : la place va aux cartes.
  if (r.ouvrage === null && etroit) return <section className="carte avis-r" aria-label="Réviser mes cours"><a className="fiche" href="#/religion/cours"><span className="tuile"><Icone nom="etude" /></span><span><strong>Réviser mes cours</strong><span className="discret">Ajoutez d'abord votre livre</span></span><Icone nom="apres" /></a></section>;
  if (r.ouvrage === null) return <section className="section" aria-label="Réviser mes cours"><div className="carte"><h2>Réviser mes cours</h2><p>Les questions viennent uniquement de votre livre de cours. Ajoutez-le d'abord dans Mes cours{PROTEGEE ? '.' : ' : il reste sur cet appareil.'}</p><div><a className="bouton principal" href="#/religion/cours"><Icone nom="etude" taille={18} />Ouvrir Mes cours</a></div></div></section>;
  if (r.altere) return <section className="section" aria-label="Réviser mes cours"><div className="carte"><h2>Réviser mes cours</h2><p className="alerte">Votre livre de cours est à importer de nouveau dans Mes cours. Votre historique de révision est conservé.</p></div></section>;
  if (!r.pret || !r.ouvrage) return <p role="status" className="discret">Préparation des questions…</p>;
  return <><Reprise r={r} /><Preparer r={r} ouvrage={r.ouvrage} />{!r.ouvrage.carnet && <AjouterCarnet ouvrage={r.ouvrage} />}<Interroger r={r} ouvrage={r.ouvrage} /><Progression r={r} ouvrage={r.ouvrage} /><DejaTraitees r={r} /><Historique r={r} /></>;
}

function Reprise({ r }: { r: Revisions }) {
  const s = r.sessions!.find((x) => enCours(x, r.reponses!));
  if (!s) return null;
  const faites = reponsesDe(s.id, r.reponses!).length;
  return <a className="carte reprise-revision" href={`#/religion/revisions/session/${s.id}`}><Icone nom="lire" taille={24} /><span><strong>Reprendre votre session</strong><span className="discret">{nomDeSession(s.champs)}, {faites} sur {s.champs.questions.length}</span></span><Icone nom="apres" /></a>;
}

const MODES: [ModeRevision, string, string][] = [
  ['tout', 'Toutes les séances', 'Un mélange de tous vos cours'], ['seance', 'Une séance', 'Choisie dans la liste'], ['theme', 'Un thème', 'Le classement de Mes cours'], ['definitions', 'Les définitions', 'Mot pour mot dans le livre'],
  ['ratees', 'À reprendre', 'À retravailler, en partie, ou les deux'], ['travaillees', 'Déjà traitées', 'Seulement celles déjà évaluées'], ['cote', 'Mises de côté', 'Gardées pour plus tard'],
];
const LONGUEURS = [5, 10, 20] as const;
type Format = 'tous' | 'qcm' | 'courte' | 'redigees';
const FORMATS: [Format, string][] = [['tous', 'Tous'], ['qcm', 'Choix multiples'], ['courte', 'Réponse courte'], ['redigees', 'Réponse libre']];
const auFormat = (f: Format) => (q: Question) => f === 'tous' || (f === 'redigees' ? q.genre !== 'qcm' && q.genre !== 'courte' : q.genre === f);

type Origine = 'toutes' | 'extraites' | 'redigees';
const ORIGINES: [Origine, string][] = [['toutes', 'Toutes'], ['extraites', 'Définitions du cours'], ['redigees', 'Questions rédigées']];
const deOrigine = (o: Origine) => (q: Question) => o === 'toutes' || estExtraite(q) === (o === 'extraites');

/** Les thèmes du livre et leurs sous-thèmes, dans l'ordre de Mes cours. */
const aplatir = (t: Theme[], retrait = ''): { nom: string; affiche: string }[] => t.flatMap((x) => [{ nom: x.nom, affiche: retrait + x.nom }, ...aplatir(x.sous, `${retrait}\u2003`)]);

const nomReprise = (l: readonly Resultat[]) => (['aRevoir', 'partielle'] as const).filter((x) => l.includes(x)).map((x, i) => (i ? NOMS_RESULTATS[x].toLowerCase() : NOMS_RESULTATS[x])).join(' et ');

function Preparer({ r, ouvrage }: { r: Revisions; ouvrage: OuvragePret }) {
  const { questions } = r.q!, [mode, setMode] = useState<ModeRevision>('tout'), [seance, setSeance] = useState(''), [theme, setTheme] = useState(''), [niveau, setNiveau] = useState(0), [format, setFormat] = useState<Format>('tous'), [longueur, setLongueur] = useState(10), [origine, setOrigine] = useState<Origine>('toutes'), [reprises, setReprises] = useState<Resultat[]>(['aRevoir', 'partielle']);
  const reponses = useMemo(() => r.reponses!.map((x) => x.champs), [r.reponses]), dernier = useMemo(() => derniers(reponses), [reponses]);
  const themes = useMemo(() => aplatir(classer(ouvrage.index)).filter((t) => questions.some((q) => q.themes.includes(t.nom))), [ouvrage.index, questions]);
  const base = useMemo(() => {
    const cotes = new Set(r.cotes!.map((c) => c.champs.question));
    const l: Partial<Record<ModeRevision, () => Question[]>> = {
      seance: () => questions.filter((q) => q.sources[0]!.seance === Number(seance) || (q.genre !== 'definition' && q.sources.some((s) => s.seance === Number(seance)))), theme: () => questions.filter((q) => q.themes.includes(theme)), definitions: () => questions.filter((q) => q.genre === 'definition'),
      ratees: () => evaluees(questions, dernier, reprises), travaillees: () => evaluees(questions, dernier), cote: () => questions.filter((q) => cotes.has(q.id)),
    };
    return l[mode]?.() ?? questions;
  }, [mode, seance, theme, questions, dernier, reprises, r.cotes]);
  const choix = base.filter((q) => (!niveau || q.niveau === niveau) && (mode === 'definitions' || (auFormat(format)(q) && deOrigine(origine)(q)))), attend = (mode === 'seance' && !seance) || (mode === 'theme' && !theme), n = longueur ? Math.min(longueur, choix.length) : choix.length;
  const s = ouvrage.index.seances.find((x) => x.n === Number(seance));
  const vide = base.length ? 'Aucune question ne correspond à ces réglages.' : mode === 'ratees' ? (reprises.length ? `Aucune question « ${nomReprise(reprises)} » pour le moment.` : 'Choisissez au moins une évaluation.') : mode === 'travaillees' ? 'Aucune question évaluée pour le moment. Elles apparaîtront après votre première session.' : mode === 'cote' ? 'Aucune question mise de côté.' : mode === 'seance' ? 'Aucune question pour cette séance : elle ne contient ni définition, ni notion à réviser.' : 'Aucune question.';
  return (
    <section className="section" aria-label="Réviser mes cours">
      <div className="carte preparer-revision">
        <div><h2>Réviser mes cours</h2><p className="discret">{questions.length} questions, toutes rattachées à un passage de votre livre : {pluriel(questions.filter(estExtraite).length, 'définition extraite', 'définitions extraites')} du cours et {pluriel(questions.filter((q) => !estExtraite(q)).length, 'question rédigée', 'questions rédigées')} à partir des séances.</p></div>
        <div className="modes-revision" role="group" aria-label="Que réviser">{MODES.map(([k, nom, mot]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}><strong>{nom}</strong><small>{mot}</small></button>)}</div>
        {mode === 'seance' && <label>Séance<select value={seance} onChange={(e) => setSeance(e.target.value)}><option value="">Choisir une séance</option>{ouvrage.index.seances.map((x) => <option key={x.n} value={x.n}>{x.n}. {x.titre}</option>)}</select></label>}
        {mode === 'theme' && <label>Thème<select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="">Choisir un thème</option>{themes.map((t) => <option key={t.nom} value={t.nom}>{t.affiche}</option>)}</select></label>}
        {mode === 'ratees' && <div><h3 id="rev-reprise">Votre dernière évaluation</h3><div className="choix" role="group" aria-labelledby="rev-reprise">{(['aRevoir', 'partielle'] as const).map((x) => <button key={x} type="button" aria-pressed={reprises.includes(x)} onClick={() => setReprises(reprises.includes(x) ? reprises.filter((y) => y !== x) : [...reprises, x])}>{NOMS_RESULTATS[x]} ({evaluees(questions, dernier, [x]).length})</button>)}</div><p className="discret">Choisissez l'une, l'autre ou les deux. Aucune question jamais posée n'y est ajoutée.</p></div>}
        <div className="reglages-revision">
          {mode !== 'definitions' && <div><h3 id="rev-origine">Origine</h3><div className="choix" role="group" aria-labelledby="rev-origine">{ORIGINES.map(([k, x]) => <button key={k} type="button" aria-pressed={origine === k} onClick={() => setOrigine(k)}>{x}</button>)}</div></div>}
          <div><h3 id="rev-niveau">Niveau</h3><div className="choix" role="group" aria-labelledby="rev-niveau">{['Tous', ...NIVEAUX].map((x, i) => <button key={x} type="button" aria-pressed={niveau === i} onClick={() => setNiveau(i)}>{x}</button>)}</div></div>
          {mode !== 'definitions' && <div><h3 id="rev-format">Format</h3><div className="choix" role="group" aria-labelledby="rev-format">{FORMATS.map(([k, x]) => <button key={k} type="button" aria-pressed={format === k} onClick={() => setFormat(k)}>{x}</button>)}</div></div>}
          <div><h3 id="rev-longueur">Longueur</h3><div className="choix" role="group" aria-labelledby="rev-longueur">{[...LONGUEURS, 0].map((x) => <button key={x} type="button" aria-pressed={longueur === x} onClick={() => setLongueur(x)}>{x ? `${x} questions` : 'Toutes'}</button>)}</div></div>
        </div>
        <div className="lancer-revision">
          <button type="button" className="bouton principal" disabled={attend || !choix.length} onClick={() => void commencer(r.cle, mode, tirer(choix, reponses, n), { cible: mode === 'seance' ? seance : mode === 'theme' ? theme : mode === 'ratees' ? nomReprise(reprises) : mode === 'travaillees' ? 'Questions déjà traitées' : null, niveau: niveau || null })}><Icone nom="lire" taille={18} />Commencer</button>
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
      {!simple && <><h2>Ajouter le carnet de questions</h2><p>Sans lui, seules les définitions du livre peuvent être révisées. Il apporte les choix multiples, les comparaisons, les réflexions et les synthèses. Comme votre livre, il est personnel : il {PROTEGEE ? 'rejoint vos autres appareils, chiffré avant de partir, et figure' : 'reste sur cet appareil et'} dans vos copies de sauvegarde.</p></>}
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
          <dl className="origines-revision">{([['Définitions du cours', true], ['Questions rédigées', false]] as const).map(([nom, e]) => { const x = bilan(questions.filter((q) => estExtraite(q) === e), dernier); return x.total > 0 && <div key={nom}><dt>{nom}</dt><dd>{x.posees ? `${pluriel(x.reussie, 'réussie', 'réussies')} sur ${pluriel(x.posees, 'évaluée', 'évaluées')}, ` : 'aucune évaluée, '}{x.total} au total</dd></div>; })}</dl>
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

const phrase = (c: ReturnType<typeof compter>) => { const n = c.reussie + c.partielle + c.aRevoir; return n ? `${pluriel(c.reussie, 'réussie', 'réussies')} sur ${pluriel(n, 'évaluée', 'évaluées')}` : 'aucune réponse évaluée'; };

function Evolution({ r }: { r: Revisions }) {
  const l = r.sessions!.map((s) => ({ s, c: compter(reponsesDe(s.id, r.reponses!)) })).filter(({ c }) => c.reussie + c.partielle + c.aRevoir).slice(0, 12).reverse();
  if (l.length < 2) return <p className="discret">L'évolution s'affichera à partir de deux sessions.</p>;
  return (
    <figure className="evolution-revision"><figcaption>Évolution de vos {l.length} dernières sessions</figcaption>
      <ol>{l.map(({ s, c }) => { const n = c.reussie + c.partielle + c.aRevoir; return <li key={s.id} title={`${jour(s.champs.creeLe)} : ${phrase(c)}`}><span className="colonne" aria-hidden="true">{(['aRevoir', 'partielle', 'reussie'] as const).map((k) => c[k] > 0 && <i key={k} data-r={k} style={{ height: `${(c[k] / n) * 100}%` }} />)}</span><small aria-hidden="true">{c.reussie}/{n}</small><span className="lu">{jour(s.champs.creeLe)} : {phrase(c)}</span></li>; })}</ol>
      <p className="discret">Part des réponses réussies, en partie et à retravailler dans chaque session, de la plus ancienne à la plus récente. Des sessions de niveaux différents ne se comparent pas directement.</p></figure>
  );
}

/** Une ligne par question évaluée, avec sa dernière évaluation. Elle mène à la réponse, dans sa session. */
function DejaTraitees({ r }: { r: Revisions }) {
  const [filtre, setFiltre] = useState<Resultat | null>(null), [origine, setOrigine] = useState<Origine>('toutes'), [cherche, setCherche] = useState(''), [max, setMax] = useState(6);
  const { questions } = r.q!, dernier = useMemo(() => derniers(r.reponses!.map((x) => x.champs)), [r.reponses]), traitees = useMemo(() => evaluees(questions, dernier).sort((a, b) => dernier.get(b.id)!.creeLe.localeCompare(dernier.get(a.id)!.creeLe)), [questions, dernier]);
  if (!traitees.length) return null;
  const voulu = plat(cherche.trim()), l = evaluees(traitees, dernier, filtre ? [filtre] : undefined).filter((q) => deOrigine(origine)(q) && (!voulu || plat([q.enonce, ...q.notions].join(' ')).includes(voulu)));
  const lien = (q: Question) => { const s = dernier.get(q.id)!.sessionId; return adresseHistorique(s, r.sessions!.find((x) => x.id === s)?.champs.questions.indexOf(q.id)); };
  return (
    <section className="section" aria-label="Questions déjà traitées"><h2>Questions déjà traitées</h2>
      <div className="carte traitees-revision">
        <div className="choix" role="group" aria-label="Évaluation"><button type="button" aria-pressed={!filtre} onClick={() => setFiltre(null)}>Toutes ({traitees.length})</button>{RESULTATS.map((x) => <button key={x} type="button" aria-pressed={filtre === x} onClick={() => setFiltre(x)}>{NOMS_RESULTATS[x]} ({evaluees(traitees, dernier, [x]).length})</button>)}</div>
        <div className="outils-traitees"><input type="search" aria-label="Chercher dans ces questions" placeholder="Un mot ou une notion" value={cherche} onChange={(e) => setCherche(e.target.value)} /><select aria-label="Origine des questions" value={origine} onChange={(e) => setOrigine(e.target.value as Origine)}>{ORIGINES.map(([k, x]) => <option key={k} value={k}>{k === 'toutes' ? 'Toutes origines' : x}</option>)}</select></div>
        {!l.length ? <p role="status">Aucune question ne correspond.</p> : <>
          <ul>{l.slice(0, max).map((q) => { const d = dernier.get(q.id)!; return <li key={q.id}><a className="fiche" href={lien(q)}><span><strong>{insecable(q.enonce)}</strong><span className="discret">{nomOrigine(q)}, {[...new Set(q.sources.map((s) => `séance ${s.seance}`))].join(', ')}, le {jour(d.creeLe)}</span><span className="pastille" data-r={d.resultat ?? undefined}>{NOMS_RESULTATS[d.resultat!]}</span></span><Icone nom="apres" taille={18} /></a></li>; })}</ul>
          <div className="actions"><button type="button" className="bouton principal" onClick={() => void commencer(r.cle, 'travaillees', tirer(l, [], l.length), { cible: filtre ? `Reprise : ${NOMS_RESULTATS[filtre]}` : 'Questions déjà traitées' })}><Icone nom="repeter" taille={18} />Reprendre {l.length > 1 ? `ces ${l.length} questions` : 'cette question'}</button>{l.length > max && <button type="button" className="bouton" onClick={() => setMax(max + 20)}>Voir la suite</button>}</div></>}
      </div>
    </section>
  );
}

function Historique({ r }: { r: Revisions }) {
  const [max, setMax] = useState(5), l = r.sessions!;
  if (!l.length) return null;
  return (
    <section className="section" aria-label="Sessions réalisées"><h2>Sessions réalisées</h2>
      <ul className="carte">{l.slice(0, max).map((x) => <li key={x.id}><a className="fiche" href={adresseHistorique(x.id)}><span><strong>{nomDeSession(x.champs)}</strong><span className="discret">{jour(x.champs.creeLe)} à {heure(x.champs.creeLe)}, {phrase(compter(reponsesDe(x.id, r.reponses!)))}{enCours(x, r.reponses!) ? ', en cours' : ''}</span></span><Icone nom="apres" taille={18} /></a></li>)}</ul>
      {l.length > max && <div><button type="button" className="bouton" onClick={() => setMax(max + 20)}>Voir les sessions précédentes</button></div>}
    </section>
  );
}
