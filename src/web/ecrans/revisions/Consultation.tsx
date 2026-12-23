import { useEffect, useRef, useState } from 'react';
import { ordreDesChoix, type Question } from '../../../partage/revisions.ts';
import { pluriel } from '../../../partage/bilans.ts';
import type { ReponseRevision, Resultat, SessionRevision as Session } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { Icone } from '../../icones.tsx';
import { Choix, Correction, estEvaluable, Evaluer } from './Correction.tsx';
import { ACCUEIL, adresseHistorique, commencer, compter, enCours, GENRES, heure, insecable, jour, nomDeSession, nomOrigine, NOMS_RESULTATS, reponsesDe, type Revisions } from './donnees.ts';

interface Ligne { place: number; id: string; q: Question | undefined; donnee: F<ReponseRevision> | undefined }
type Filtre = Resultat | 'attente' | 'sans' | null;
const filtreDe = (l: Ligne): Filtre => (l.donnee ? l.donnee.champs.resultat ?? 'attente' : 'sans');

/** Une session et tout ce qui y a été répondu. L'ouvrir n'enregistre rien : seul « Modifier mon évaluation » change une réponse. */
export function Consultation({ r, session, place }: { r: Revisions; session: F<Session>; place: number | null }) {
  const { champs } = session, donnees = new Map(reponsesDe(session.id, r.reponses!).map((x) => [x.champs.question, x])), [ouverte, setOuverte] = useState(place), [filtre, setFiltre] = useState<Filtre>(null), titre = useRef<HTMLHeadingElement>(null), liste = useRef<HTMLUListElement>(null);
  // Une question retirée du carnet garde son énoncé et sa réponse, enregistrés avec elle.
  const lignes = champs.questions.map((id, i): Ligne => ({ place: i, id, q: r.q!.parId.get(id), donnee: donnees.get(id) })).filter((l) => l.q || l.donnee);
  const c = compter([...donnees.values()]), evaluees = c.reussie + c.partielle + c.aRevoir, questionsDe = (...f: Filtre[]) => lignes.filter((l) => l.q && f.includes(filtreDe(l))).map((l) => l.q!), n = (f: Filtre) => lignes.filter((l) => filtreDe(l) === f).length;
  const rates = questionsDe('aRevoir'), partielles = questionsDe('partielle'), sans = questionsDe('sans'), erreurs = [...rates, ...partielles], suite = enCours(session, r.reponses!);
  useEffect(() => {
    const l = place === null ? null : liste.current?.querySelector(`[data-place="${place}"]`);
    if (l) l.scrollIntoView({ block: 'start', behavior: 'instant' }); else { scrollTo(0, 0); titre.current?.focus({ preventScroll: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // L'adresse suit la question ouverte : le retour du navigateur ramène au même endroit.
  const basculer = (l: Ligne) => { const x = ouverte === l.place ? null : l.place; setOuverte(x); history.replaceState(null, '', adresseHistorique(session.id, x ?? undefined)); };
  const reprendre = (l: Question[], cible: string) => void commencer(r.cle, 'reprise', l, { cible });
  const FILTRES: [Filtre, string][] = [['reussie', 'Réussies'], ['partielle', 'En partie'], ['aRevoir', 'À retravailler'], ['attente', 'Non évaluées'], ['sans', 'Sans réponse']];
  return (
    <main className="page-cours seance-revision consultation-revision">
      <header><a className="rond" href={ACCUEIL} aria-label="Retour aux révisions"><Icone nom="fermer" /></a><h1 ref={titre} tabIndex={-1}>Session du {jour(champs.creeLe)}<small>{nomDeSession(champs)}</small></h1><span className="rond" aria-hidden="true" /></header>
      <div className="resultat-revision">
        <section className="carte" aria-label="Résultat de la session">
          {evaluees ? <><p className="chiffre grand">{c.reussie}<span className="unite"> sur {evaluees}</span></p><p>{pluriel(c.reussie, 'réponse réussie', 'réponses réussies')} parmi celles que vous avez évaluées.</p></> : <p>Aucune réponse évaluée dans cette session.</p>}
          <dl>{FILTRES.filter(([k]) => k !== 'attente' || n('attente')).map(([k, nom]) => <div key={k}><dt>{nom}</dt><dd>{n(k)}</dd></div>)}</dl>
          {sans.length > 0 && <p className="discret">Une question sans réponse ne compte ni comme réussie, ni comme ratée.</p>}
          <p className="discret">Commencée le {jour(champs.creeLe)} à {heure(champs.creeLe)}{suite ? ', en cours' : ''}. La consulter ne change aucun résultat.</p>
          <div className="actions">
            {suite && <a className="bouton principal" href={`${ACCUEIL}/session/${session.id}`}><Icone nom="lire" taille={18} />Reprendre la session</a>}
            {erreurs.length > 0 && <button type="button" className={`bouton${suite ? '' : ' principal'}`} onClick={() => reprendre(erreurs, rates.length && partielles.length ? 'À retravailler et en partie' : rates.length ? 'À retravailler' : 'En partie')}><Icone nom="repeter" taille={18} />Reprendre {erreurs.length > 1 ? `les ${erreurs.length} questions` : 'la question'} à revoir</button>}
            {rates.length > 0 && partielles.length > 0 && <><button type="button" className="bouton" onClick={() => reprendre(rates, 'À retravailler')}>Seulement à retravailler ({rates.length})</button><button type="button" className="bouton" onClick={() => reprendre(partielles, 'En partie')}>Seulement en partie ({partielles.length})</button></>}
            {!suite && sans.length > 0 && <button type="button" className="bouton" onClick={() => reprendre(sans, 'Questions sans réponse')}>Répondre {sans.length > 1 ? `aux ${sans.length} questions` : 'à la question'} sans réponse</button>}
            <a className="bouton" href={ACCUEIL}>Retour aux révisions</a>
          </div>
        </section>
        <section className="section" aria-label="Questions de la session">
          <h2>Questions de la session</h2>
          <div className="choix" role="group" aria-label="Afficher"><button type="button" aria-pressed={!filtre} onClick={() => setFiltre(null)}>Toutes ({lignes.length})</button>{FILTRES.filter(([k]) => n(k)).map(([k, nom]) => <button key={k} type="button" aria-pressed={filtre === k} onClick={() => { setFiltre(k); setOuverte(null); }}>{nom} ({n(k)})</button>)}</div>
          {/* La question ouverte reste affichée quand sa nouvelle évaluation la fait sortir du filtre. */}
          <ul className="questions-session" ref={liste}>{lignes.filter((l) => !filtre || filtreDe(l) === filtre || l.place === ouverte).map((l) => <UneLigne key={l.id} r={r} l={l} session={session.id} ouverte={l.place === ouverte} basculer={() => basculer(l)} />)}</ul>
        </section>
      </div>
    </main>
  );
}

function UneLigne({ r, l, session, ouverte, basculer }: { r: Revisions; l: Ligne; session: string; ouverte: boolean; basculer: () => void }) {
  const { q, donnee } = l, d = donnee?.champs, genre = q?.genre ?? d!.genre, seances = q ? [...new Set(q.sources.map((s) => s.seance))] : d!.seances, resultat = d?.resultat ?? undefined, corps = `corps-${l.place}`;
  return (
    <li className="carte" data-place={l.place}>
      <h3><button type="button" className="fiche" aria-expanded={ouverte} aria-controls={corps} onClick={basculer}><span><span className="discret">{nomOrigine({ genre })}{genre === 'definition' ? '' : `, ${GENRES[genre].toLowerCase()}`}, {seances.length > 1 ? 'séances' : 'séance'} {seances.join(', ')}</span><span className="enonce">{insecable(d?.enonce ?? q!.enonce)}</span><span className="pastille" data-r={resultat}>{!d ? 'Sans réponse' : resultat ? NOMS_RESULTATS[resultat] : 'Non évaluée'}</span></span><Icone nom="apres" taille={18} /></button></h3>
      {ouverte && <div id={corps} className="corps-question">{!d ? <p>Vous n'avez pas répondu à cette question pendant cette session. Sa correction s'affichera quand vous y aurez répondu.</p>
        : <><Reponse r={r} q={q} donnee={donnee!} session={session} />{q ? <Correction q={q} ouvrage={r.cle} retour={adresseHistorique(session, l.place)} /> : <p className="discret">Cette question n'est plus dans le carnet. Votre réponse et votre évaluation sont conservées.</p>}</>}</div>}
    </li>
  );
}

function Reponse({ r, q, donnee, session }: { r: Revisions; q: Question | undefined; donnee: F<ReponseRevision>; session: string }) {
  const d = donnee.champs, [change, setChange] = useState(false), evaluable = !!q && estEvaluable(d.genre, d.reponse);
  const suivante = r.reponses!.findLast((x) => x.champs.question === d.question && x.champs.resultat && x.champs.creeLe > d.creeLe);
  return (
    <>
      {q?.choix && d.choix ? <div className="question-revision"><Choix q={q} ordre={ordreDesChoix(q, session)} prises={d.choix} /></div> : <div className="ma-reponse"><h4>Votre réponse</h4><p>{d.reponse ?? 'Vous avez choisi « Je ne sais pas ».'}</p></div>}
      <div className="evaluation-revision">
        <p role="status">{d.resultat ? <>{evaluable ? 'Votre évaluation' : d.reponse === null ? 'Évaluation' : 'Notée par Siloto'} : <strong data-r={d.resultat}>{NOMS_RESULTATS[d.resultat]}</strong></> : 'Vous n\'avez pas encore évalué cette réponse.'}</p>
        {evaluable && <button type="button" className="bouton" aria-expanded={change} onClick={() => setChange(!change)}>{change ? 'Annuler' : d.resultat ? 'Modifier mon évaluation' : 'Évaluer ma réponse'}</button>}
        {suivante && <p className="discret">Vous avez répondu de nouveau à cette question le {jour(suivante.champs.creeLe)} : « {NOMS_RESULTATS[suivante.champs.resultat!]} ». Votre progression suit cette réponse plus récente. <a href={adresseHistorique(suivante.champs.sessionId, r.sessions!.find((s) => s.id === suivante.champs.sessionId)?.champs.questions.indexOf(d.question))}>La voir</a></p>}
      </div>
      {change && evaluable && <Evaluer q={q!} donnee={donnee} apres={() => setChange(false)} />}
    </>
  );
}
