import { decaler, idFixe, jourDe } from './salat.ts';
import type { Evenement, Jeune, ReglageJeune } from './types-fiches.ts';

export const ID_REGLAGE_JEUNE = idFixe(9, 1);
export const HEURE_RAPPEL = '22:00';

export type CleRappel = 'dimanche' | 'mercredi';
/** `quand` : numéro du jour, comme `Date.getDay()`. Les textes sont ceux demandés : une suggestion, jamais une obligation. */
export const RAPPELS: readonly { cle: CleRappel; quand: number; nom: string; pour: string; texte: string }[] = [
  { cle: 'dimanche', quand: 0, nom: 'Dimanche', pour: 'lundi', texte: '🌙 Demain, lundi : si tu le souhaites, tu peux prévoir un jeûne volontaire.' },
  { cle: 'mercredi', quand: 3, nom: 'Mercredi', pour: 'jeudi', texte: 'Petit rappel : demain, jeudi, peut être une occasion de jeûner si tu le souhaites.' },
];

export const heureDe = (r: ReglageJeune | undefined, cle: CleRappel) => r?.[`${cle}Heure`] ?? HEURE_RAPPEL;
/** « 22:00 » devient « 22 h », « 21:30 » devient « 21 h 30 ». */
export const direHeure = (h: string) => `${Number(h.slice(0, 2))} h${h.slice(3, 5) === '00' ? '' : ` ${h.slice(3, 5)}`}`;

/** La suggestion à montrer maintenant : de l'heure choisie jusqu'à minuit. Passé minuit, elle n'a plus de sens et disparaît. */
export function suggestion(r: ReglageJeune | undefined, maintenant: Date): { cle: CleRappel; jour: string; texte: string } | null {
  if (!r || r.pause) return null;
  const x = RAPPELS.find((y) => y.quand === maintenant.getDay());
  if (!x || !r[x.cle]) return null;
  const ici = `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`;
  return ici >= heureDe(r, x.cle) ? { cle: x.cle, jour: jourDe(maintenant), texte: x.texte } : null;
}

/** Les rappels actifs, en événements hebdomadaires pour l'agenda du téléphone. */
export function evenementsRappels(r: ReglageJeune, maintenant: Date): { id: string; champs: Evenement }[] {
  const aujourdhui = jourDe(maintenant);
  return RAPPELS.filter((x) => r[x.cle]).map((x) => ({
    id: idFixe(9, 2 + x.quand),
    champs: { titre: x.texte, jour: decaler(aujourdhui, (x.quand - maintenant.getDay() + 7) % 7), heure: heureDe(r, x.cle), genre: 'personnel', repetition: 'semaine', rappelMinutes: 0, creeLe: maintenant.toISOString() },
  }));
}

/** Jeûnes volontaires par mois (AAAA-MM). Un mois sans jeûne enregistré est absent : ce n'est pas zéro. */
export function parMois(jeunes: Pick<Jeune, 'jour' | 'genre'>[]): Map<string, number> {
  const jours = [...new Set(jeunes.filter((j) => j.genre === 'volontaire').map((j) => j.jour))].sort(), m = new Map<string, number>();
  for (const j of jours) m.set(j.slice(0, 7), (m.get(j.slice(0, 7)) ?? 0) + 1);
  return m;
}
export const totalAnnee = (mois: Map<string, number>, annee: string) => [...mois].reduce((t, [m, n]) => (m.startsWith(annee) ? t + n : t), 0);
