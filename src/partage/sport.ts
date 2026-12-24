import { idFixe, jourDe } from './salat.ts';
import type { Activite, Discipline, Entretien, Mesure, PlanEntretien, Velo } from './types-fiches.ts';

export const ID_REGLAGE_SPORT = idFixe(11, 1);
type A<T> = { id: string; champs: T };

export const estVelo = (s: Discipline | '' | null | undefined): s is 'vtt' | 'veloRoute' => s === 'vtt' || s === 'veloRoute';
/** `null` : aucune valeur connue. Une somme sans donnée n'est pas un zéro. */
const somme = (l: (number | null | undefined)[]): number | null => { const v = l.filter((x) => x != null); return v.length ? v.reduce((t, x) => t + x, 0) : null; };

// Vélos

/** Vélos proposés pour une sortie : ceux de ce genre, et ceux dont le genre n'est pas renseigné. Jamais un vélo de l'autre genre. */
export const velosPour = (velos: A<Velo>[], sport: 'vtt' | 'veloRoute') => velos.filter((v) => !v.champs.genre || v.champs.genre === sport);
/** Le vélo à proposer sans rien deviner : le seul du bon genre, quand aucun autre ne pourrait convenir. */
export function veloCertain(velos: A<Velo>[], sport: Discipline | ''): string | null {
  if (!estVelo(sport)) return null;
  const l = velosPour(velos, sport);
  return l.length === 1 && l[0]!.champs.genre === sport ? l[0]!.id : null;
}

/** Kilométrage : le départ, puis chaque sortie liée, une seule fois. `jusque` : à la fin de ce jour-là. */
export function kilometrage(v: A<Velo>, activites: A<Activite>[], jusque?: string) {
  const sorties = activites.filter((a) => a.champs.veloId === v.id && estVelo(a.champs.sport) && (!jusque || a.champs.jour <= jusque));
  return { totalM: somme([v.champs.departM, ...sorties.map((a) => a.champs.distanceM)]), sorties: sorties.length, sansDistance: sorties.filter((a) => a.champs.distanceM == null).length };
}

export interface Echeance { plan: A<PlanEntretien>; dernier: A<Entretien> | null; /** Kilométrage de la prochaine échéance. `null` : le dernier entretien n'a pas de kilométrage. */ dueM: number | null; /** Négatif : échéance dépassée. Elle le reste tant qu'aucun entretien n'est noté. */ resteM: number | null }
/** Prochaine échéance de chaque entretien suivi : kilométrage du dernier, plus l'intervalle. La plus proche d'abord. */
export function echeances(v: A<Velo>, plans: A<PlanEntretien>[], entretiens: A<Entretien>[], totalM: number | null): Echeance[] {
  return plans.filter((p) => p.champs.veloId === v.id).map((plan): Echeance => {
    const faits = entretiens.filter((e) => e.champs.planId === plan.id && e.champs.veloId === v.id);
    const dernier = faits.sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || (b.champs.compteurM ?? -1) - (a.champs.compteurM ?? -1))[0] ?? null;
    const base = dernier ? dernier.champs.compteurM ?? null : plan.champs.departM ?? 0, dueM = base === null ? null : base + plan.champs.intervalleM;
    return { plan, dernier, dueM, resteM: dueM === null ? null : dueM - (totalM ?? 0) };
  }).sort((a, b) => (a.resteM ?? Infinity) - (b.resteM ?? Infinity) || a.plan.champs.nom.localeCompare(b.plan.champs.nom, 'fr'));
}

// Import

/** Ce qu'un fichier dit d'une sortie. Une donnée absente du fichier reste `null`. */
export interface Sortie { sport: Discipline | ''; jour: string | null; debutLe: string | null; distanceM: number | null; dureeS: number | null; empreinte?: string | null | undefined }

/** Discipline écrite dans le fichier, seulement si elle est claire. Un simple « cycling » ne dit pas quel vélo : la personne choisit. */
export function sportDuFichier(t: string | null | undefined): Discipline | '' {
  if (!t) return '';
  if (/mountain|mtb|vtt|downhill/i.test(t)) return 'vtt';
  if (/road|route/i.test(t) && /cycl|bik|ride|v[ée]lo/i.test(t)) return 'veloRoute';
  if (/cycl|bik|ride|v[ée]lo/i.test(t)) return '';
  if (/soccer|football/i.test(t)) return 'football';
  if (/strength/i.test(t)) return 'renforcement';
  if (/walk|hik|march|rando/i.test(t)) return 'marche';
  return '';
}

/** Un compteur déréglé date parfois ses sorties de 1989 ou du futur : mieux vaut demander la date que d'en garder une fausse. */
export function dateFiable(t: number | null | undefined, maintenant = Date.now()): string | null {
  return t != null && Number.isFinite(t) && t >= Date.UTC(2000, 0, 1) && t <= maintenant + 86_400_000 ? new Date(t).toISOString() : null;
}

const proche = (a: number, b: number, part: number, plancher: number) => Math.abs(a - b) <= Math.max(plancher, Math.max(a, b) * part);
/**
 * Une activité qui ressemble à celle-ci. `certain` : même fichier, ou même départ à une minute près. Sinon : même jour, distance et durée voisines,
 * et rien qui les contredise. Deux sorties du même jour, à des heures différentes, restent deux sorties.
 */
export function doublonDe<T extends A<Activite>>(s: Sortie, activites: T[]): { activite: T; certain: boolean } | null {
  const memeFichier = activites.find((a) => !!s.empreinte && a.champs.empreinte === s.empreinte);
  if (memeFichier) return { activite: memeFichier, certain: true };
  const depart = s.debutLe ? Date.parse(s.debutLe) : null;
  const memeDepart = depart !== null && activites.find((a) => a.champs.debutLe && Math.abs(Date.parse(a.champs.debutLe) - depart) <= 60_000);
  if (memeDepart) return { activite: memeDepart, certain: true };
  const semblable = activites.find(({ champs: a }) => {
    if (!s.jour || a.jour !== s.jour || (s.sport && s.sport !== a.sport)) return false;
    if (!s.sport && !estVelo(a.sport)) return false;
    if (depart !== null && a.debutLe && Math.abs(Date.parse(a.debutLe) - depart) > 900_000) return false;
    const d = s.distanceM != null && a.distanceM != null, t = s.dureeS != null && a.dureeS != null;
    if (d && !proche(s.distanceM!, a.distanceM!, 0.03, 200)) return false;
    // Un fichier peut compter les pauses et l'autre non : à distance égale, la durée ne suffit pas à écarter.
    if (!d && t && !proche(s.dureeS!, a.dureeS!, 0.05, 60)) return false;
    return d || t;
  });
  return semblable ? { activite: semblable, certain: false } : null;
}

// Poids

/** Par date, puis par moment de saisie. */
export const ordrePesees = (a: Mesure, b: Mesure) => a.jour.localeCompare(b.jour) || (a.noteLe ?? '').localeCompare(b.noteLe ?? '');
/** De la plus ancienne à la plus récente. Une fiche sans poids, gardée pour son sommeil, n'est pas une pesée. */
export const pesees = <T extends A<Mesure>>(l: T[]): T[] => l.filter((m) => m.champs.poidsG != null).sort((a, b) => ordrePesees(a.champs, b.champs));

/** Le poids actuel est celui de la dernière pesée. Rien n'est additionné. */
export function suiviPoids(l: A<Mesure>[], objectifG?: number | null) {
  const p = pesees(l), premier = p[0]?.champs.poidsG, actuel = p.at(-1)?.champs.poidsG;
  if (premier == null || actuel == null) return null;
  const part = objectifG == null || objectifG === premier ? null : Math.min(1, Math.max(0, (premier - actuel) / (premier - objectifG)));
  return { actuelG: actuel, premierG: premier, /** Positif : perdus. */ perdusG: premier - actuel, nombre: p.length, part };
}
/** La pesée qui précède celle-ci dans le temps, ou la suivante si c'est la première. */
export function peseeVoisine<T extends A<Mesure>>(l: T[], jour: string, saufId?: string): T | undefined {
  const autres = pesees(l).filter((m) => m.id !== saufId);
  return autres.filter((m) => m.champs.jour <= jour).at(-1) ?? autres[0];
}
/** Écart à faire confirmer : 5 kg, ou 5 % pour un poids plus léger. */
export const poidsInhabituel = (avantG: number, nouveauG: number) => Math.abs(nouveauG - avantG) >= Math.min(5_000, avantG * 0.05);

// Statistiques

export type NomPeriode = 'mois' | 'moisPrecedent' | 'annee' | 'anneePrecedente';
/** Du premier au dernier jour, inclus. */
export function periode(nom: NomPeriode, aujourdhui: string): { debut: string; fin: string } {
  const a = Number(aujourdhui.slice(0, 4)), m = Number(aujourdhui.slice(5, 7)) - 1;
  if (nom === 'annee' || nom === 'anneePrecedente') { const n = nom === 'annee' ? a : a - 1; return { debut: `${n}-01-01`, fin: `${n}-12-31` }; }
  const d = nom === 'mois' ? m : m - 1;
  return { debut: jourDe(new Date(a, d, 1, 12)), fin: jourDe(new Date(a, d + 1, 0, 12)) };
}

export interface Total { nombre: number; distanceM: number | null; sansDistance: number; dureeS: number | null; sansDuree: number }
export const total = (l: A<Activite>[]): Total => ({
  nombre: l.length, distanceM: somme(l.map((a) => a.champs.distanceM)), sansDistance: l.filter((a) => a.champs.distanceM == null).length,
  dureeS: somme(l.map((a) => a.champs.dureeS)), sansDuree: l.filter((a) => a.champs.dureeS == null).length,
});
export function statistiques(activites: A<Activite>[], debut: string, fin: string) {
  const l = activites.filter((a) => a.champs.jour >= debut && a.champs.jour <= fin), de = (f: (s: Discipline) => boolean) => total(l.filter((a) => f(a.champs.sport)));
  const autres = new Map<string, A<Activite>[]>();
  for (const a of l) if (a.champs.sport === 'autre' || a.champs.sport === 'marche') { const n = a.champs.sport === 'marche' ? 'Marche' : a.champs.titre?.trim() || 'Autre activité', cle = [...autres.keys()].find((k) => k.toLowerCase() === n.toLowerCase()) ?? n; autres.set(cle, [...(autres.get(cle) ?? []), a]); }
  return {
    tout: total(l), velo: de(estVelo), vtt: de((s) => s === 'vtt'), veloRoute: de((s) => s === 'veloRoute'), renforcement: de((s) => s === 'renforcement'), football: de((s) => s === 'football'),
    autres: [...autres].map(([nom, x]) => ({ nom, ...total(x) })).sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr')),
  };
}
