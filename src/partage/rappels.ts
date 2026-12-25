import { tombe } from './agenda.ts';
import { cleAlerte, estFamille, faitsDe, HEURE_DEFAUT, texteAlerte } from './famille.ts';
import { suggestion } from './jeunes.ts';
import { decaler, jourDe } from './salat.ts';
import type { Evenement, RappelJeune, ReglageJeune, Suivi } from './types-fiches.ts';

/** Les rappels à venir, calculés d'avance pour partir même quand Siloto est fermé. Ce sont ceux que la personne a choisis, et aucun autre. */
export type GroupeRappel = 'famille' | 'planning' | 'jeune';
export interface RappelPrevu {
  /** Le même que celui de Siloto ouvert : un rappel ne s'affiche donc qu'une fois. */
  id: string;
  groupe: GroupeRappel;
  quand: number;
  texte: string;
  /** Rubrique ouverte en touchant la notification. */
  adresse: string;
}
/** Deux mois : assez pour une longue absence, sans annoncer au serveur des heures trop lointaines. */
export const JOURS_PREVUS = 60, MAX_PREVUS = 200;

export const idFamille = (cle: string) => `famille ${cle}`;
export const idJeune = (s: { jour: string; heure: string }) => `jeune ${s.jour} ${s.heure}`;

type A<T> = { id: string; champs: T };
export function prevoir(d: { evenements: A<Evenement>[]; suivis: A<Suivi>[]; jeune?: ReglageJeune; ponctuels: RappelJeune[] }, maintenant: Date): RappelPrevu[] {
  const t = maintenant.getTime(), aujourdhui = jourDe(maintenant), dernier = decaler(aujourdhui, JOURS_PREVUS), fin = new Date(`${dernier}T23:59:59`).getTime(), r: RappelPrevu[] = [];
  for (const { id, champs: e } of d.evenements) {
    if (e.pause || e.rappelMinutes == null) continue;
    const faits = faitsDe(id, d.suivis), chez = estFamille(e) ? 'famille' : 'planning';
    for (let j = aujourdhui, bout = decaler(dernier, Math.ceil(e.rappelMinutes / 1440) + 1); j <= bout; j = decaler(j, 1)) {
      if (!tombe(e, j) || faits.has(j)) continue;
      const quand = new Date(`${j}T${e.heure ?? HEURE_DEFAUT}:00`).getTime() - e.rappelMinutes * 60_000;
      // Le texte dit « demain » ou « aujourd'hui » : il se compte depuis le jour où il s'affiche.
      if (quand > t && quand <= fin) r.push({ id: idFamille(cleAlerte(id, e, j)), groupe: chez, quand, texte: texteAlerte(e, j, jourDe(new Date(quand))), adresse: chez === 'famille' ? 'famille' : 'calendrier' });
    }
  }
  for (let j = aujourdhui; j <= dernier; j = decaler(j, 1)) {
    const s = suggestion(d.jeune, new Date(`${j}T23:59:00`), d.ponctuels), quand = s && new Date(`${j}T${s.heure}:00`).getTime();
    if (s && quand! > t) r.push({ id: idJeune(s), groupe: 'jeune', quand: quand!, texte: s.texte, adresse: 'religion/jeunes' });
  }
  return r.sort((a, b) => a.quand - b.quand || a.id.localeCompare(b.id)).slice(0, MAX_PREVUS);
}
