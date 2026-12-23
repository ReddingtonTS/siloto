import { useEffect, useMemo, useRef, useState } from 'react';
import { ABSENTE, correspond, noterChoix, ordreDesChoix, type Question } from '../../../partage/revisions.ts';
import { pluriel } from '../../../partage/bilans.ts';
import type { ReponseRevision, Resultat, SessionRevision as Session } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';
import { adresseDe } from '../cours/ouvrages.ts';
import { commencer, GENRES, insecable, NIVEAUX, nomDeSession, NOMS_RESULTATS, useRevisions, type Revisions } from './donnees.ts';
import { partirLire, revenir } from './retour.tsx';

const ACCUEIL = '#/religion/revisions';
const ICONES: Record<Resultat, NomIcone> = { reussie: 'valide', partielle: 'moins', aRevoir: 'repeter' };

export default function SessionRevision({ id }: { id: string }) {
  const r = useRevisions(), session = r.sessions?.find((s) => s.id === id);
  useEffect(revenir, []);
  if (r.ouvrage === null || r.altere || (r.sessions && !session)) return <main className="page page-cours page-revisions"><p className="carte">Cette session n'est pas sur cet appareil, ou le livre ne peut plus être lu.</p><a className="bouton" href={ACCUEIL}>Retour aux révisions</a></main>;
  if (!r.pret || !session) return <p role="status" className="attente-revision">Préparation des questions…</p>;
  return <Deroule r={r} session={session} />;
}

function Deroule({ r, session }: { r: Revisions; session: F<Session> }) {
  const { champs } = session, [place, setPlace] = useState(champs.place), [fin, setFin] = useState(!!champs.finieLe), haut = useRef<HTMLHeadingElement>(null);
  const donnees = useMemo(() => new Map(r.reponses!.filter((x) => x.champs.sessionId === session.id).map((x) => [x.champs.question, x])), [r.reponses, session.id]);
  // Une question retirée du carnet depuis le début de la session est laissée de côté.
  const questions = useMemo(() => champs.questions.flatMap((q) => r.q!.parId.get(q) ?? []), [champs.questions, r.q]);
  const total = questions.length, ici = Math.min(place, total - 1), q = questions[ici];
  const aller = (n: number) => { setPlace(n); setFin(false); void saisir('sessionRevision', session.id, 'modifier', { place: n }); };
  const terminer = () => { setFin(true); void saisir('sessionRevision', session.id, 'modifier', { finieLe: champs.finieLe ?? new Date().toISOString() }); };
  useEffect(() => { scrollTo(0, 0); haut.current?.focus({ preventScroll: true }); }, [ici, fin]);
  const faites = questions.filter((x) => donnees.get(x.id)?.champs.resultat).length;
  return (
    <main className="page-cours seance-revision">
      <header>
        <a className="rond" href={ACCUEIL} aria-label="Quitter et reprendre plus tard"><Icone nom="fermer" /></a>
        <h1 ref={haut} tabIndex={-1}>{fin ? 'Résultat' : <>Question {ici + 1}<span> sur {total}</span></>}<small>{nomDeSession(champs)}</small></h1>
        {!fin && q ? <MettreDeCote r={r} q={q} /> : <span className="rond" aria-hidden="true" />}
      </header>
      {!fin && <progress max={total} value={faites} aria-label={`${faites} questions évaluées sur ${total}`} />}
      {fin || !q ? <Resultats r={r} session={session} questions={questions} donnees={donnees} revoir={aller} />
        : <UneQuestion key={q.id} r={r} q={q} session={session.id} donnee={donnees.get(q.id)} />}
      {!fin && q && <nav aria-label="Questions">
        <button type="button" className="bouton" disabled={!ici} onClick={() => aller(ici - 1)}><Icone nom="avant" taille={18} />Précédente</button>
        <button type="button" className="petit" onClick={terminer}>Terminer</button>
        {ici < total - 1 ? <button type="button" className={`bouton${donnees.get(q.id)?.champs.resultat ? ' principal' : ''}`} onClick={() => aller(ici + 1)}>{donnees.has(q.id) ? 'Suivante' : 'Passer'}<Icone nom="apres" taille={18} /></button>
          : <button type="button" className={`bouton${donnees.get(q.id)?.champs.resultat ? ' principal' : ''}`} onClick={terminer}>Voir le résultat</button>}
      </nav>}
    </main>
  );
}

function MettreDeCote({ r, q }: { r: Revisions; q: Question }) {
  const la = r.cotes!.filter((c) => c.champs.question === q.id);
  const changer = () => { if (la.length) for (const c of la) void saisir('questionDeCote', c.id, 'supprimer'); else void saisir('questionDeCote', crypto.randomUUID(), 'modifier', { ouvrage: r.cle, question: q.id, creeLe: new Date().toISOString() }); };
  return <button type="button" className="rond" aria-pressed={la.length > 0} aria-label="Mettre de côté" title={la.length ? 'Retirer des questions de côté' : 'Mettre de côté'} onClick={changer}><Icone nom={la.length ? 'signetPose' : 'signet'} /></button>;
}

function UneQuestion({ r, q, session, donnee }: { r: Revisions; q: Question; session: string; donnee: F<ReponseRevision> | undefined }) {
  const [texte, setTexte] = useState(''), [coches, setCoches] = useState<number[]>([]), id = useRef(donnee?.id ?? crypto.randomUUID()), correction = useRef<HTMLElement>(null), envoyee = useRef(false);
  const ordre = useMemo(() => ordreDesChoix(q, session), [q, session]), choix = q.choix, corrigee = !!donnee, libre = !choix;
  const repondre = (sait: boolean) => {
    if (envoyee.current) return;
    envoyee.current = true;
    const reponse = !sait ? null : choix ? coches.map((i) => choix[i]!.texte).join(' ; ') : texte.trim();
    // Une réponse rédigée attend l'avis de la personne : Siloto ne la note pas à sa place.
    const resultat: Resultat | null = !sait ? 'aRevoir' : choix ? noterChoix(q, coches) : q.genre === 'courte' && correspond(q, texte) ? 'reussie' : null;
    void saisir('reponseRevision', id.current, 'modifier', { sessionId: session, ouvrage: r.cle, question: q.id, enonce: q.enonce, genre: q.genre, niveau: q.niveau, notions: q.notions, seances: [...new Set(q.sources.map((s) => s.seance))], reponse, choix: choix && sait ? coches : null, resultat, creeLe: new Date().toISOString() });
  };
  const deja = useRef(corrigee);
  useEffect(() => { if (corrigee && !deja.current) { correction.current?.focus({ preventScroll: true }); correction.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); } }, [corrigee]);
  const prises = corrigee ? donnee.champs.choix ?? [] : coches;
  return (
    <article className="question-revision">
      <section className="carte" aria-label="Question">
        <p className="genre-revision"><span>{GENRES[q.genre]}</span><span>{NIVEAUX[q.niveau - 1]}</span></p>
        <h2>{insecable(q.enonce)}</h2>
        {choix && <fieldset disabled={corrigee}><legend>{corrigee ? 'Pourquoi chaque réponse est juste ou non' : 'Une ou plusieurs réponses possibles'}</legend>
          {ordre.map((i) => { const c = choix[i]!, prise = prises.includes(i); return (
            <label key={i} className="choix-revision" data-etat={corrigee ? (c.juste ? 'juste' : prise ? 'faux' : 'ecarte') : undefined}>
              <input type="checkbox" checked={prise} onChange={() => setCoches(prise ? coches.filter((x) => x !== i) : [...coches, i])} />
              <span><strong>{insecable(c.texte)}</strong>{corrigee && <><em>{c.juste ? (prise ? 'Juste, et vous l\'aviez choisie.' : 'Juste, vous ne l\'aviez pas choisie.') : prise ? 'Inexacte, vous l\'aviez choisie.' : 'Inexacte, vous l\'aviez écartée.'}</em><span>{insecable(c.pourquoi)}</span></>}</span>
            </label>
          ); })}</fieldset>}
        {libre && !corrigee && (q.genre === 'courte'
          ? <label>Votre réponse<input value={texte} maxLength={300} autoComplete="off" onChange={(e) => setTexte(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && texte.trim()) { e.preventDefault(); repondre(true); } }} /></label>
          : <label>Votre réponse<textarea rows={6} value={texte} maxLength={10_000} onChange={(e) => setTexte(e.target.value)} /></label>)}
        {!corrigee && <div className="actions"><button type="button" className="bouton principal" disabled={choix ? !coches.length : !texte.trim()} onClick={() => repondre(true)}>Valider ma réponse</button><button type="button" className="bouton" onClick={() => repondre(false)}>Je ne sais pas</button></div>}
        {corrigee && libre && <div className="ma-reponse"><h3>Votre réponse</h3><p>{donnee.champs.reponse ?? 'Vous avez choisi « Je ne sais pas ».'}</p></div>}
      </section>
      {corrigee && <section ref={correction} tabIndex={-1} className="correction-revision" aria-label="Correction"><Verdict q={q} donnee={donnee} /><Correction q={q} ouvrage={r.cle} session={session} /></section>}
    </article>
  );
}

function Verdict({ q, donnee }: { q: Question; donnee: F<ReponseRevision> }) {
  const { resultat, reponse } = donnee.champs, [vus, setVus] = useState<number[]>([]), n = q.points?.length ?? 0;
  const noter = (x: Resultat) => void saisir('reponseRevision', donnee.id, 'modifier', { resultat: x });
  const conseil: Resultat | null = !vus.length ? null : vus.length === n ? 'reussie' : 'partielle';
  if (q.choix || reponse === null) return <p role="status" className="verdict-revision" data-r={resultat}><Icone nom={ICONES[resultat ?? 'aRevoir']} taille={22} /><strong>{reponse === null ? 'À retravailler' : resultat === 'reussie' ? 'Bonne réponse' : resultat === 'partielle' ? 'Réponse en partie juste' : 'Réponse inexacte'}</strong></p>;
  return (
    <div className="carte evaluer-revision">
      <h3 role="status">{q.genre === 'courte' && resultat === 'reussie' ? 'Votre réponse contient les mots attendus' : 'Comparez votre réponse à la correction'}</h3>
      {q.genre === 'courte' && resultat !== 'reussie' && <p className="discret">Votre réponse ne reprend pas les mots attendus. Si le sens est le même, comptez-la comme réussie.</p>}
      {q.points && <ul>{q.points.map((p, i) => <li key={i}><label className="case"><input type="checkbox" checked={vus.includes(i)} onChange={() => setVus(vus.includes(i) ? vus.filter((x) => x !== i) : [...vus, i])} />{insecable(p)}</label></li>)}</ul>}
      <p className="discret">{q.points ? `Cochez ce que contenait votre réponse, puis évaluez-la.${conseil ? ` ${vus.length} sur ${n} : « ${NOMS_RESULTATS[conseil]} » semble convenir.` : ''}` : 'Siloto ne note pas une réponse rédigée : à vous d\'en juger.'}</p>
      <div className="choix" role="group" aria-label="Votre évaluation">{(['reussie', 'partielle', 'aRevoir'] as const).map((x) => <button key={x} type="button" aria-pressed={resultat === x} data-conseil={!resultat && conseil === x ? '' : undefined} onClick={() => noter(x)}>{NOMS_RESULTATS[x]}</button>)}</div>
    </div>
  );
}

export function Correction({ q, ouvrage, session }: { q: Question; ouvrage: string; session: string }) {
  const seances = [...new Set(q.sources.map((s) => s.seance))];
  return (
    <div className="carte correction">
      <div><h3>Réponse attendue</h3><p className={q.attendu === ABSENTE ? 'absente-revision' : 'attendu'}>{insecable(q.attendu)}</p></div>
      <div><h3>Explication</h3><p>{insecable(q.explication)}</p></div>
      {q.divergence && <div className="note-revision" role="note"><Icone nom="info" taille={18} /><div><h3>Vos cours ne disent pas tous la même chose</h3><p>{insecable(q.divergence)}</p></div></div>}
      {q.lecture && <div className="note-revision lecture" role="note"><Icone nom="lien" taille={18} /><div><h3>Mise en relation, non écrite telle quelle dans le cours</h3><p>{insecable(q.lecture)}</p></div></div>}
      <div><h3>{q.absente ? 'Où le sujet est évoqué' : seances.length > 1 ? `Dans vos cours : séances ${seances.join(', ')}` : 'Dans votre cours'}</h3>
        <ul className="sources-revision">{q.sources.map((s, i) => <li key={i}><blockquote>{insecable(s.extrait)}</blockquote><a href={adresseDe(ouvrage, s)} onClick={() => void partirLire(session, ouvrage)}>Séance {s.seance}, page {s.page}<Icone nom="apres" taille={16} /></a></li>)}</ul></div>
    </div>
  );
}

function Resultats({ r, session, questions, donnees, revoir }: { r: Revisions; session: F<Session>; questions: Question[]; donnees: Map<string, F<ReponseRevision>>; revoir: (n: number) => void }) {
  const par = (x: Resultat) => questions.filter((q) => donnees.get(q.id)?.champs.resultat === x), reussies = par('reussie'), partielles = par('partielle'), rates = par('aRevoir'), evaluees = reussies.length + partielles.length + rates.length;
  const attente = questions.filter((q) => donnees.has(q.id) && !donnees.get(q.id)!.champs.resultat), sans = questions.filter((q) => !donnees.has(q.id)), erreurs = [...rates, ...partielles];
  const Ligne = ({ q }: { q: Question }) => <li><button type="button" className="fiche" onClick={() => revoir(questions.indexOf(q))}><span><strong>{insecable(q.enonce)}</strong><span className="discret">{GENRES[q.genre]}, {[...new Set(q.sources.map((s) => `séance ${s.seance}`))].join(', ')}</span></span><Icone nom="apres" taille={18} /></button></li>;
  const Groupe = ({ nom, l }: { nom: string; l: Question[] }) => (l.length ? <section className="section"><h2>{nom}</h2><ul className="carte">{l.map((q) => <Ligne key={q.id} q={q} />)}</ul></section> : null);
  return (
    <div className="resultat-revision">
      <section className="carte" aria-label="Résultat de la session">
        {evaluees ? <><p className="chiffre grand">{reussies.length}<span className="unite"> sur {evaluees}</span></p><p>{pluriel(reussies.length, 'réponse réussie', 'réponses réussies')} parmi celles que vous avez évaluées.</p></> : <p>Aucune réponse évaluée dans cette session.</p>}
        <dl><div><dt>Réussies</dt><dd>{reussies.length}</dd></div><div><dt>En partie</dt><dd>{partielles.length}</dd></div><div><dt>À retravailler</dt><dd>{rates.length}</dd></div><div><dt>Sans réponse</dt><dd>{sans.length}</dd></div></dl>
        {sans.length > 0 && <p className="discret">Une question sans réponse ne compte ni comme réussie, ni comme ratée.</p>}
        <div className="actions">
          {erreurs.length > 0 && <button type="button" className="bouton principal" onClick={() => void commencer(r.cle, 'reprise', erreurs)}><Icone nom="repeter" taille={18} />Reprendre {erreurs.length > 1 ? `les ${erreurs.length} questions` : 'la question'} à revoir</button>}
          <a className="bouton" href={ACCUEIL}>Retour aux révisions</a>
        </div>
      </section>
      <Groupe nom="À retravailler" l={rates} /><Groupe nom="Réussies en partie" l={partielles} /><Groupe nom="À évaluer" l={attente} /><Groupe nom="Réussies" l={reussies} /><Groupe nom="Sans réponse" l={sans} />
      <p className="discret">{session.champs.questions.length > questions.length ? 'Une question de cette session n\'est plus dans le carnet. ' : ''}Touchez une question pour la revoir avec sa correction.</p>
    </div>
  );
}
