import { idReglement } from '../../partage/finances.ts';
import { dateDe, decaler, jourDe, lundi } from '../../partage/salat.ts';
import type { Habitude, Pointage } from '../../partage/types-fiches.ts';
import { visibles } from '../composants.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';

const CHAMPS_HABITUDE: Champ[] = [{ cle: 'nom', nom: 'Habitude', genre: 'texte', requis: true }, { cle: 'rythme', nom: 'Rythme', genre: 'choix', choix: [['jour', 'Chaque jour'], ['semaine', 'Chaque semaine']], requis: true }, { cle: 'pause', nom: 'Suspendre pour le moment', genre: 'case' }];

/** Un pointage par habitude et par jour. Pour une habitude hebdomadaire, le jour est le lundi. */
export const pointer = (habitudeId: string, jour: string) => changer('pointage', idReglement(habitudeId, jour), (a) => ({ habitudeId, jour, fait: !a.fait }));

/** Les habitudes déjà créées alimentent le programme du jour et les bilans : elles se cochent et se suspendent ici, dans le Planning. */
export function Habitudes() {
  const habitudes = visibles<Habitude>(useFiches('habitude')).sort((a, b) => Number(!!a.champs.pause) - Number(!!b.champs.pause) || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const pointages = visibles<Pointage>(useFiches('pointage')).filter((p) => p.champs.fait);
  const { rendu, ouvrir } = useEditeur();
  const aujourdhui = jourDe(new Date());
  return (
    <>
      <section className="section" aria-label="Habitudes">
        <Titre nom="Habitudes" action="Ajouter">{() => ouvrir({ type: 'habitude', titre: 'Nouvelle habitude', champs: CHAMPS_HABITUDE })}</Titre>
        {!habitudes.length && <Vide>Aucune habitude pour le moment. Celles de chaque jour se cochent aussi depuis l’accueil.</Vide>}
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
                  <button type="button" key={j} aria-pressed={siens.has(j)} aria-label={semaine ? `Semaine du ${jourLong(j)}` : jourLong(j)} onClick={() => void pointer(h.id, j)}><span>{semaine ? dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' }) : dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2)}</span><i>{siens.has(j) && <Icone nom="coche" taille={18} />}</i></button>
                ))}</div>
              )}
            </article>
          );
        })}</div>
      </section>
      {rendu}
    </>
  );
}
