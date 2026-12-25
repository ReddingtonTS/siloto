import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { etatCoffre } from '../../../partage/finances.ts';
import { comptes, etapesDe, themeDe } from '../../../partage/projets.ts';
import type { Coffre, Projet } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { Icone } from '../../icones.tsx';
import { Avancement, Badge, cocher, court, Couverture, ICONES, nomEpargne, sommeCourte, type Tout } from './commun.tsx';

const ETROIT = matchMedia('(max-width: 619px)');
export const useEtroit = () => useSyncExternalStore((f) => { ETROIT.addEventListener('change', f); return () => ETROIT.removeEventListener('change', f); }, () => ETROIT.matches);

/** L'épargne associée, telle que Finances la donne à cet instant. Elle mène à son détail. */
export const EncartEpargne = ({ coffre, tout }: { coffre: F<Coffre>; tout: Tout }) => <a href={`#/finances/epargne/${coffre.id}`}><Icone nom="epargne" taille={28} /><span><small>{nomEpargne(coffre)}</small><b>{sommeCourte(etatCoffre(coffre, tout.mouvements).montant ?? 0)}</b>{coffre.champs.objectifCentimes ? <em> / {sommeCourte(coffre.champs.objectifCentimes)}</em> : null}</span><Icone nom="apres" taille={18} /></a>;

/** Ce que la personne prévoit et ce qu'elle a mis de côté, l'un à part de l'autre. */
export function Sommes({ p, tout }: { p: F<Projet>; tout: Tout }) {
  const { budget, coffre, epargne, depense } = comptes(p, tout.coffres, tout.mouvements), aLaMain = !coffre && epargne !== null;
  if (!coffre && budget === null) return null;
  return (
    <div className="sommes-pr">
      {coffre && <EncartEpargne coffre={coffre} tout={tout} />}
      {budget !== null && <a href={`#/projets/${p.id}`}><Icone nom="pieces" taille={28} /><span>{aLaMain ? <><small>Budget : mis de côté</small><b>{sommeCourte(epargne)}</b><em> / {sommeCourte(budget)}</em></> : <><small>Budget cible</small><b>{sommeCourte(budget)}</b></>}{depense !== null && <em> · {sommeCourte(depense)} dépensés</em>}</span><Icone nom="apres" taille={18} /></a>}
    </div>
  );
}

export interface Prise { saisir: (e: PointerEvent<HTMLButtonElement>) => void; clavier: (e: KeyboardEvent) => void }
export function Carte({ p, tout, prise, enMain, ranger, monter, descendre }: { p: F<Projet>; tout: Tout; prise: Prise | null; enMain: boolean; ranger: boolean; monter?: (() => void) | undefined; descendre?: (() => void) | undefined }) {
  const c = p.champs, siennes = etapesDe(p.id, tout.etapes), [ouvert, setOuvert] = useState(false), etroit = useEtroit(), limite = etroit ? Infinity : 6, fiche = `#/projets/${p.id}`;
  // Une seule étape de trop : autant la montrer que d'ajouter un bouton à sa place.
  const coupe = siennes.length > limite + 1, vues = coupe && !ouvert ? siennes.slice(0, limite) : siennes;
  // Sur téléphone, toutes les étapes sont là et défilent dans la carte. La liste s'ouvre à la première étape à faire. Un fondu signale celles qui restent au-dessus ou dessous.
  const liste = useRef<HTMLUListElement>(null);
  const reste = () => { const l = liste.current; l?.toggleAttribute('data-suite', l.scrollHeight - l.clientHeight - l.scrollTop > 4); l?.toggleAttribute('data-avant', l.scrollTop > 4); };
  useEffect(() => { const l = liste.current, i = siennes.findIndex((e) => !e.champs.faite); if (etroit && l && i > 0) l.scrollTop = (l.children[i] as HTMLElement).offsetTop - (l.children[0] as HTMLElement).offsetTop - 14; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [etroit]);
  useEffect(() => { const l = liste.current; if (!etroit || !l) return; const o = new ResizeObserver(reste); o.observe(l); reste(); return () => { o.disconnect(); l.removeAttribute('data-suite'); l.removeAttribute('data-avant'); }; }, [etroit, siennes.length]);
  const quand = etroit && c.statut === 'avenir' && (c.debut ? `Début : ${court(c.debut)}` : c.fin && `Échéance : ${court(c.fin)}`);
  return (
    <article className={`carte-pr${enMain ? ' en-main' : ''}`} aria-label={c.nom} data-projet={p.id}>
      <div className="couverture-pr"><a href={fiche} tabIndex={-1} aria-hidden="true" draggable={false}><Couverture p={p} /></a><Badge statut={c.statut} />
        {prise && <button type="button" className="poignee-pr" aria-label={`Déplacer ${c.nom}`} onPointerDown={prise.saisir} onKeyDown={prise.clavier}><Icone nom="poignee" /></button>}
        <button type="button" className="menu-pr" aria-label={`Options, ${c.nom}`} onClick={() => tout.ouvrir({ quoi: 'options', p })}><Icone nom="suite" /></button></div>
      {ranger && <div className="ranger-pr"><button type="button" className="bouton" aria-label={`Déplacer ${c.nom} vers le haut`} disabled={!monter} onClick={monter}><Icone nom="monte" />Vers le haut</button><button type="button" className="bouton" aria-label={`Déplacer ${c.nom} vers le bas`} disabled={!descendre} onClick={descendre}><Icone nom="descend" />Vers le bas</button></div>}
      <div className="corps-pr">
        <div className="nom-pr"><span><Icone nom={ICONES[themeDe(c)]} taille={26} /></span><h3><a href={fiche}>{c.nom}</a>{quand && <small>{quand}</small>}</h3></div>
        {c.description && <p className="resume-pr">{c.description}</p>}
        <Avancement etapes={siennes} />
        {siennes.length > 0 ? <ul ref={liste} onScroll={etroit ? reste : undefined} className="etapes-pr" aria-label={`Étapes, ${c.nom}`}>{vues.map((e) => { const s = e.champs.sousTaches ?? []; return (
          <li key={e.id}><label><input type="checkbox" checked={!!e.champs.faite} onChange={() => cocher(e.id)} aria-label={e.champs.titre} /><span>{e.champs.titre}{(e.champs.jour && !e.champs.faite || s.length > 0) && <small>{[e.champs.jour && !e.champs.faite && court(e.champs.jour), s.length > 0 && `${s.filter((x) => x.faite).length} sur ${s.length} sous-tâche${s.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</small>}</span></label></li>
        ); })}</ul> : c.statut !== 'termine' && <a className="lien-pr" href={fiche}><Icone nom="plus" taille={18} />Ajouter les étapes</a>}
        {coupe && <button type="button" className="lien-pr" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Voir moins' : `Voir toutes les étapes (${siennes.length})`}<Icone nom={ouvert ? 'haut' : 'bas'} taille={18} /></button>}
        <Sommes p={p} tout={tout} />
      </div>
    </article>
  );
}
