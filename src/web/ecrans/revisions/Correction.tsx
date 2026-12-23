import { useState } from 'react';
import { ABSENTE, estExtraite, type Question } from '../../../partage/revisions.ts';
import type { ReponseRevision, Resultat } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';
import { adresseDe } from '../cours/ouvrages.ts';
import { insecable, NOMS_RESULTATS } from './donnees.ts';
import { partirLire } from './retour.tsx';

const ICONES: Record<Resultat, NomIcone> = { reussie: 'valide', partielle: 'moins', aRevoir: 'repeter' };

/** Les choix d'une question. Sans `cocher`, la correction de chacun est montrée. */
export function Choix({ q, ordre, prises, cocher }: { q: Question; ordre: number[]; prises: number[]; cocher?: (i: number) => void }) {
  const choix = q.choix!, corrigee = !cocher;
  return (
    <fieldset disabled={corrigee}><legend>{corrigee ? 'Pourquoi chaque réponse est juste ou non' : 'Une ou plusieurs réponses possibles'}</legend>
      {ordre.map((i) => { const c = choix[i]!, prise = prises.includes(i); return (
        <label key={i} className="choix-revision" data-etat={corrigee ? (c.juste ? 'juste' : prise ? 'faux' : 'ecarte') : undefined}>
          <input type="checkbox" checked={prise} onChange={() => cocher?.(i)} />
          <span><strong>{insecable(c.texte)}</strong>{corrigee && <><em>{c.juste ? (prise ? 'Juste, et vous l\'aviez choisie.' : 'Juste, vous ne l\'aviez pas choisie.') : prise ? 'Inexacte, vous l\'aviez choisie.' : 'Inexacte, vous l\'aviez écartée.'}</em><span>{insecable(c.pourquoi)}</span></>}</span>
        </label>
      ); })}</fieldset>
  );
}

/** Une réponse écrite s'évalue, et se réévalue, par la personne. Un choix multiple est noté par Siloto, et « Je ne sais pas » reste à retravailler. */
export const estEvaluable = (genre: ReponseRevision['genre'], reponse: string | null) => genre !== 'qcm' && reponse !== null;

export function Verdict({ q, donnee }: { q: Question; donnee: F<ReponseRevision> }) {
  const { resultat, reponse } = donnee.champs;
  if (estEvaluable(q.genre, reponse)) return <Evaluer q={q} donnee={donnee} />;
  return <p role="status" className="verdict-revision" data-r={resultat}><Icone nom={ICONES[resultat ?? 'aRevoir']} taille={22} /><strong>{reponse === null ? 'À retravailler' : resultat === 'reussie' ? 'Bonne réponse' : resultat === 'partielle' ? 'Réponse en partie juste' : 'Réponse inexacte'}</strong></p>;
}

/** Change l'évaluation de la réponse déjà enregistrée. Aucune autre réponse n'est créée. */
export function Evaluer({ q, donnee, apres }: { q: Question; donnee: F<ReponseRevision>; apres?: () => void }) {
  const { resultat } = donnee.champs, [vus, setVus] = useState<number[]>([]), n = q.points?.length ?? 0;
  const noter = (x: Resultat) => { void saisir('reponseRevision', donnee.id, 'modifier', { resultat: x }); apres?.(); };
  const conseil: Resultat | null = !vus.length ? null : vus.length === n ? 'reussie' : 'partielle';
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

export function Correction({ q, ouvrage, retour }: { q: Question; ouvrage: string; retour: string }) {
  const seances = [...new Set(q.sources.map((s) => s.seance))], extraite = estExtraite(q);
  return (
    <div className="carte correction">
      <div><h3>Réponse attendue</h3><p className={q.attendu === ABSENTE ? 'absente-revision' : 'attendu'}>{insecable(q.attendu)}</p>
        <p className="origine-revision"><Icone nom={extraite ? 'livre' : 'modifier'} taille={16} /><span>{extraite ? `Définition extraite de la séance ${seances[0]}, mot pour mot.` : `Question et correction rédigées à partir ${seances.length > 1 ? `des séances ${seances.join(', ')}` : `de la séance ${seances[0]}`}. Ce n'est pas une citation : seuls les passages ci-dessous reprennent les mots du cours.`}</span></p></div>
      <div><h3>Explication</h3><p>{insecable(q.explication)}</p></div>
      {q.divergence && <div className="note-revision" role="note"><Icone nom="info" taille={18} /><div><h3>Vos cours ne disent pas tous la même chose</h3><p>{insecable(q.divergence)}</p></div></div>}
      {q.lecture && <div className="note-revision lecture" role="note"><Icone nom="lien" taille={18} /><div><h3>Mise en relation, non écrite telle quelle dans le cours</h3><p>{insecable(q.lecture)}</p></div></div>}
      <div><h3>{q.absente ? 'Où le sujet est évoqué' : seances.length > 1 ? `Dans vos cours : séances ${seances.join(', ')}` : 'Dans votre cours'}</h3>
        <ul className="sources-revision">{q.sources.map((s, i) => <li key={i}><blockquote>{insecable(s.extrait)}</blockquote><a href={adresseDe(ouvrage, s)} onClick={() => void partirLire(retour, ouvrage)}>Séance {s.seance}, page {s.page}<Icone nom="apres" taille={16} /></a></li>)}</ul></div>
    </div>
  );
}
