import { useEffect, useMemo, useRef, useState } from 'react';
import { correspond, estExtraite, noterChoix, ordreDesChoix, type Question } from '../../../partage/revisions.ts';
import type { ReponseRevision, Resultat, SessionRevision as Session } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { Consultation } from './Consultation.tsx';
import { Choix, Correction, Verdict } from './Correction.tsx';
import { ACCUEIL, GENRES, insecable, NIVEAUX, nomDeSession, nomOrigine, reponsesDe, useRevisions, type Revisions } from './donnees.ts';
import { revenir } from './retour.tsx';

/** Une session en cours se poursuit. Une session finie, ou ouverte depuis l'historique, se consulte. */
export default function SessionRevision({ id, consulter, place }: { id: string; consulter: boolean; place: number | null }) {
  const r = useRevisions(), session = r.sessions?.find((s) => s.id === id);
  useEffect(revenir, []);
  if (r.ouvrage === null || r.altere || (r.sessions && !session)) return <main className="page page-vert page-cours page-revisions"><p className="carte">Cette session n'est pas sur cet appareil, ou le livre ne peut plus être lu.</p><a className="bouton" href={ACCUEIL}>Retour aux révisions</a></main>;
  if (!r.pret || !session) return <p role="status" className="attente-revision">Préparation des questions…</p>;
  return consulter || session.champs.finieLe ? <Consultation r={r} session={session} place={place} /> : <Deroule r={r} session={session} />;
}

function Deroule({ r, session }: { r: Revisions; session: F<Session> }) {
  const { champs } = session, [place, setPlace] = useState(champs.place), haut = useRef<HTMLHeadingElement>(null);
  const donnees = useMemo(() => new Map(reponsesDe(session.id, r.reponses!).map((x) => [x.champs.question, x])), [r.reponses, session.id]);
  // Une question retirée du carnet depuis le début de la session est laissée de côté.
  const questions = useMemo(() => champs.questions.flatMap((q) => r.q!.parId.get(q) ?? []), [champs.questions, r.q]);
  const total = questions.length, ici = Math.min(place, total - 1), q = questions[ici];
  const aller = (n: number) => { setPlace(n); void saisir('sessionRevision', session.id, 'modifier', { place: n }); };
  const terminer = () => void saisir('sessionRevision', session.id, 'modifier', { finieLe: new Date().toISOString() });
  useEffect(() => { scrollTo(0, 0); haut.current?.focus({ preventScroll: true }); }, [ici]);
  const faites = questions.filter((x) => donnees.get(x.id)?.champs.resultat).length;
  return (
    <main className="page-cours seance-revision">
      <header>
        <a className="rond" href={ACCUEIL} aria-label="Quitter et reprendre plus tard"><Icone nom="fermer" /></a>
        <h1 ref={haut} tabIndex={-1}>Question {ici + 1}<span> sur {total}</span><small>{nomDeSession(champs)}</small></h1>
        {q ? <MettreDeCote r={r} q={q} /> : <span className="rond" aria-hidden="true" />}
      </header>
      <progress max={total} value={faites} aria-label={`${faites} questions évaluées sur ${total}`} />
      {q ? <UneQuestion key={q.id} r={r} q={q} session={session.id} donnee={donnees.get(q.id)} /> : <p className="attente-revision">Les questions de cette session ne sont plus dans le carnet.</p>}
      {q && <nav aria-label="Questions">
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
        <p className="genre-revision"><span>{GENRES[q.genre]}</span>{!estExtraite(q) && <span>{nomOrigine(q)}</span>}<span>{NIVEAUX[q.niveau - 1]}</span></p>
        <h2>{insecable(q.enonce)}</h2>
        {choix && <Choix q={q} ordre={ordre} prises={prises} cocher={corrigee ? undefined : (i) => setCoches(coches.includes(i) ? coches.filter((x) => x !== i) : [...coches, i])} />}
        {libre && !corrigee && (q.genre === 'courte'
          ? <label>Votre réponse<input value={texte} maxLength={300} autoComplete="off" onChange={(e) => setTexte(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && texte.trim()) { e.preventDefault(); repondre(true); } }} /></label>
          : <label>Votre réponse<textarea rows={6} value={texte} maxLength={10_000} onChange={(e) => setTexte(e.target.value)} /></label>)}
        {!corrigee && <div className="actions"><button type="button" className="bouton principal" disabled={choix ? !coches.length : !texte.trim()} onClick={() => repondre(true)}>Valider ma réponse</button><button type="button" className="bouton" onClick={() => repondre(false)}>Je ne sais pas</button></div>}
        {corrigee && libre && <div className="ma-reponse"><h3>Votre réponse</h3><p>{donnee.champs.reponse ?? 'Vous avez choisi « Je ne sais pas ».'}</p></div>}
      </section>
      {corrigee && <section ref={correction} tabIndex={-1} className="correction-revision" aria-label="Correction"><Verdict q={q} donnee={donnee} /><Correction q={q} ouvrage={r.cle} retour={`${ACCUEIL}/session/${session}`} /></section>}
    </article>
  );
}
