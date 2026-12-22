import { idReglement } from '../../partage/finances.ts';
import { dateDe, decaler, jourDe } from '../../partage/salat.ts';
import type { Avancee, Etape, Habitude, Objectif, Pointage } from '../../partage/types-fiches.ts';
import { visibles, type F } from '../composants.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { progres } from '../../partage/bilans.ts';
import { Entete } from '../decor.tsx';
import { Anneau } from '../graphiques.tsx';
import { Icone } from '../icones.tsx';
import { Etapes } from './Etapes.tsx';

const HORIZONS = [['3', '3 mois'], ['6', '6 mois'], ['12', '12 mois'], ['libre', 'Libre']] as const;
const STATUTS = [['actif', 'En cours'], ['pause', 'Suspendu'], ['atteint', 'Atteint'], ['clos', 'Clos']] as const;
const champsObjectif = (): Champ[] => [
  { cle: 'nom', nom: 'Objectif', genre: 'texte', requis: true }, { cle: 'horizon', nom: 'Durée', genre: 'choix', choix: HORIZONS, requis: true }, { cle: 'debut', nom: 'Début', genre: 'date', requis: true, defaut: jourDe(new Date()) },
  { cle: 'fin', nom: 'Date visée', genre: 'date' }, { cle: 'cible', nom: 'Valeur à atteindre', genre: 'nombre', aide: 'Facultatif, par exemple 500 avec l’unité km.' }, { cle: 'unite', nom: 'Unité', genre: 'texte' },
  { cle: 'statut', nom: 'Situation', genre: 'choix', choix: STATUTS, requis: true }, { cle: 'note', nom: 'Note', genre: 'long' },
];
const CHAMPS_HABITUDE: Champ[] = [{ cle: 'nom', nom: 'Habitude', genre: 'texte', requis: true }, { cle: 'rythme', nom: 'Rythme', genre: 'choix', choix: [['jour', 'Chaque jour'], ['semaine', 'Chaque semaine']], requis: true }, { cle: 'pause', nom: 'Suspendre pour le moment', genre: 'case' }];

export const lundi = (j: string) => decaler(j, -((dateDe(j).getDay() + 6) % 7));
/** Pour une habitude hebdomadaire, le pointage est rangé au lundi. */
export const casePointage = (h: Habitude, j: string) => (h.rythme === 'semaine' ? lundi(j) : j);
export const pointer = (h: F<Habitude>, j: string) => { const c = casePointage(h.champs, j); void changer('pointage', idReglement(h.id, c), (a) => ({ habitudeId: h.id, jour: c, fait: !a.fait })); };

export function Objectifs() {
  const objectifs = visibles<Objectif>(useFiches('objectif')), etapes = visibles<Etape>(useFiches('etape')), avancees = visibles<Avancee>(useFiches('avancee'));
  const habitudes = visibles<Habitude>(useFiches('habitude')).sort((a, b) => Number(!!a.champs.pause) - Number(!!b.champs.pause) || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const pointages = visibles<Pointage>(useFiches('pointage')).filter((p) => p.champs.fait);
  const { rendu, ouvrir } = useEditeur();
  const aujourdhui = jourDe(new Date());
  return (
    <main className="page">
      <Entete teinte="objectifs" icone="objectif" titre="Objectifs et habitudes" mot="Un cap, de petits pas, et le droit de faire une pause" />
      <section className="section" aria-label="Habitudes">
        <Titre nom="Habitudes" action="Ajouter">{() => ouvrir({ type: 'habitude', titre: 'Nouvelle habitude', champs: CHAMPS_HABITUDE })}</Titre>
        {!habitudes.length && <Vide>Choisissez une petite habitude. Vous pourrez la suspendre et la reprendre quand vous voulez.</Vide>}
        <div className="grille habitudes">{habitudes.map((h) => {
          const siens = new Set(pointages.filter((p) => p.champs.habitudeId === h.id).map((p) => p.champs.jour));
          const semaine = h.champs.rythme === 'semaine';
          const cases = semaine ? [21, 14, 7, 0].map((n) => decaler(lundi(aujourdhui), -n)) : [6, 5, 4, 3, 2, 1, 0].map((n) => decaler(aujourdhui, -n));
          const limite = decaler(aujourdhui, semaine ? -84 : -29), nombre = [...siens].filter((j) => j >= limite).length;
          return (
            <article className={`carte${h.champs.pause ? ' creuse' : ''}`} key={h.id} aria-label={h.champs.nom}>
              <button type="button" className="fiche" onClick={() => ouvrir({ type: 'habitude', titre: h.champs.nom, champs: CHAMPS_HABITUDE, fiche: h })}><span><strong>{h.champs.nom}</strong><span className="discret">{h.champs.pause ? 'Suspendue' : `${nombre} fois sur ${semaine ? '12 semaines' : '30 jours'}`}</span></span></button>
              {h.champs.pause ? <button type="button" className="bouton" onClick={() => void saisir('habitude', h.id, 'modifier', { pause: false })}>Reprendre</button> : (
                <div className="cases">{cases.map((j) => (
                  <button type="button" key={j} aria-pressed={siens.has(j)} aria-label={semaine ? `Semaine du ${jourLong(j)}` : jourLong(j)} onClick={() => pointer(h, j)}><span>{semaine ? dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' }) : dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2)}</span><i>{siens.has(j) && <Icone nom="coche" taille={18} />}</i></button>
                ))}</div>
              )}
            </article>
          );
        })}</div>
      </section>
      {STATUTS.map(([s, nom]) => {
        const siens = objectifs.filter((o) => o.champs.statut === s);
        if (s !== 'actif' && !siens.length) return null;
        return (
          <section className="section" key={s} aria-label={`Objectifs, ${nom}`}>
            {s === 'actif' ? <Titre nom="Objectifs" action="Ajouter">{() => ouvrir({ type: 'objectif', titre: 'Nouvel objectif', champs: champsObjectif() })}</Titre> : <h2>{nom}</h2>}
            {!siens.length && <Vide>À 3, 6 ou 12 mois, ou sans limite de temps.</Vide>}
            <div className="grille">{siens.map((o) => {
              const releves = avancees.filter((a) => a.champs.objectifId === o.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));
              const unite = o.champs.unite ? ` ${o.champs.unite}` : '', p = progres(o, avancees, etapes);
              return (
                <article className="carte cap" key={o.id} aria-label={o.champs.nom}>
                  <button type="button" className="fiche" onClick={() => ouvrir({ type: 'objectif', titre: o.champs.nom, champs: champsObjectif(), fiche: o })}><Anneau part={p?.part ?? 0} taille={82} trait={9} nom={p ? `${Math.round(p.part * 100)} %` : 'Avancée non renseignée'}>{p ? `${Math.round(p.part * 100)} %` : <Icone nom="objectif" />}</Anneau><span><strong>{o.champs.nom}</strong><span className="discret">{HORIZONS.find(([h]) => h === o.champs.horizon)![1]}{o.champs.fin ? `, visé le ${jourLong(o.champs.fin)}` : ''}</span></span></button>
                  {o.champs.cible != null && <>
                    <p className="discret">{releves[0] ? `${releves[0].champs.valeur.toLocaleString('fr-FR')}${unite} sur ${o.champs.cible.toLocaleString('fr-FR')}${unite}, relevé le ${jourLong(releves[0].champs.jour)}` : `Visé : ${o.champs.cible.toLocaleString('fr-FR')}${unite}. Aucun relevé.`}</p>
                    <button type="button" className="bouton" onClick={() => ouvrir({ type: 'avancee', titre: 'Où en êtes-vous ?', fixe: { objectifId: o.id }, champs: [{ cle: 'valeur', nom: `Valeur atteinte${unite && ` (${unite.trim()})`}`, genre: 'nombre', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: aujourdhui }] })}>Noter où j'en suis</button>
                  </>}
                  <Etapes parentId={o.id} etapes={etapes} ouvrir={ouvrir} />
                </article>
              );
            })}</div>
          </section>
        );
      })}
      {rendu}
    </main>
  );
}
