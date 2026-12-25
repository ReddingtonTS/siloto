import { rang, sourate, SOURATES } from './coran.ts';
import { decaler, idFixe } from './salat.ts';
import type { EtatVerset, Sourate, VersetMemo } from './types-fiches.ts';

export const ID_REGLAGE_MEMO = idFixe(8, 1);
export const idSourate = (n: number) => idFixe(1, n);
/** Une seule fiche par verset, la même sur tous les appareils : un verset ne peut pas être compté deux fois. */
export const idVerset = (s: number, verset: number) => idFixe(7, rang(s, verset));

/* ---------- Progression ---------- */

export type EtatSourate = NonNullable<Sourate['etat']>;
export interface Progression {
  numero: number; total: number; memorises: number; enCours: number; aReviser: number;
  /** Aucun verset n'a d'état : seul compte alors ce qui avait été noté pour la sourate entière. */
  parVerset: boolean;
  etat: EtatSourate | null;
  revueLe: string | null;
}

/** Tout vient des versets enregistrés. La note de l'ancien suivi (`sourate`) ne sert que si aucun verset n'est renseigné. */
export function progression(numero: number, versets: VersetMemo[], note?: Sourate): Progression {
  const total = sourate(numero).versets, uniques = new Map(versets.filter((v) => v.sourate === numero && v.verset <= total && v.etat).map((v) => [v.verset, v]));
  const compter = (e: EtatVerset) => [...uniques.values()].filter((v) => v.etat === e).length;
  const memorises = compter('memorise'), enCours = compter('enCours'), aReviser = compter('aReviser'), parVerset = uniques.size > 0;
  // Reprendre l'ancien suivi n'est pas réviser : sans jour d'apprentissage connu, aucune date n'est déduite.
  const revues = [note?.revueLe, ...[...uniques.values()].filter((v) => v.etat === 'memorise' && v.memoriseLe).map((v) => v.le)].filter((x): x is string => !!x).sort();
  return {
    numero, total, memorises, enCours, aReviser, parVerset, revueLe: revues.at(-1) ?? null,
    etat: !parVerset ? note?.etat ?? null : aReviser ? 'aRevoir' : memorises === total ? 'memorisee' : 'enCours',
  };
}

export function progressions(versets: VersetMemo[], notes: Sourate[]): Progression[] {
  const par = Map.groupBy(versets, (v) => v.sourate), n = new Map(notes.map((x) => [x.numero, x]));
  return SOURATES.map((s) => progression(s.numero, par.get(s.numero) ?? [], n.get(s.numero)));
}

/** Versets maîtrisés : ceux enregistrés un par un. Une sourate notée entière dans l'ancien suivi compte une fois, tant qu'aucun de ses versets n'est renseigné. */
export const versetsMaitrises = (l: Progression[]) => l.reduce((t, p) => t + (p.parVerset ? p.memorises : p.etat === 'memorisee' ? p.total : 0), 0);
export const sourates = (l: Progression[], etat: EtatSourate) => l.filter((p) => p.etat === etat);
/** « À réviser » d'abord, puis les sourates sues dont la dernière révision date de trente jours ou n'est pas notée. */
export const aReviser = (l: Progression[], jour: string) => l.filter((p) => p.etat === 'aRevoir' || (p.etat === 'memorisee' && (!p.revueLe || p.revueLe <= decaler(jour, -30))))
  .sort((a, b) => Number(b.etat === 'aRevoir') - Number(a.etat === 'aRevoir') || (a.revueLe ?? '').localeCompare(b.revueLe ?? ''));

/** Part sue d'une sourate, en pour cent. Les versets renseignés décident ; sinon, ce qui avait été noté pour la sourate entière. `null` : rien ne permet de le dire. Une sourate incomplète n'affiche jamais 100, une sourate entamée jamais 0. */
export function avancement(p: Progression, note?: Sourate): number | null {
  const part = (sus: number) => (sus >= p.total ? 100 : sus ? Math.min(99, Math.max(1, Math.round((100 * sus) / p.total))) : 0);
  if (p.parVerset) return part(p.memorises);
  return p.etat === 'memorisee' ? 100 : note?.versets != null && p.etat ? part(note.versets) : p.etat === 'aRevoir' ? 100 : null;
}

/** Ce qui sera écrit pour un verset confirmé. `ancienSuivi` : le jour où il a été appris est inconnu et n'est pas inventé. */
export function confirmer(s: number, verset: number, etat: EtatVerset | null, avant: VersetMemo | undefined, jour: string, ancienSuivi = false): VersetMemo {
  return { sourate: s, verset, etat, le: jour, memoriseLe: etat !== 'memorise' ? null : avant?.etat === 'memorise' ? avant.memoriseLe ?? null : ancienSuivi ? null : jour };
}

/* ---------- Écoute : quel verset vient ensuite ---------- */

export interface Plan { de: number; a: number; total: number; mode: 'verset' | 'plage'; /** 0 : sans fin. */ fois: number; /** Après la sélection, continuer jusqu'à la fin de la sourate. */ continuer: boolean }
export interface Position { verset: number; /** Passage en cours, à partir de 1. */ tour: number; /** Au-delà de la sélection. */ apres?: boolean }
export type Pas = Position & { /** Il faut revenir en arrière dans l'enregistrement. */ saut: boolean };

/** Ce qui suit la fin du verset en cours. `null` : la lecture est finie. */
export function pasSuivant(p: Plan, ici: Position): Pas | null {
  if (ici.apres) return ici.verset < p.total ? { verset: ici.verset + 1, tour: 1, apres: true, saut: false } : null;
  const encore = p.fois === 0 || ici.tour < p.fois;
  if (p.mode === 'verset' && encore) return { verset: ici.verset, tour: ici.tour + 1, saut: true };
  if (ici.verset < p.a) return { verset: ici.verset + 1, tour: p.mode === 'verset' ? 1 : ici.tour, saut: false };
  if (p.mode === 'plage' && encore) return { verset: p.de, tour: ici.tour + 1, saut: true };
  return p.continuer && p.a < p.total ? { verset: p.a + 1, tour: 1, apres: true, saut: false } : null;
}

/** Début et fin de chaque verset dans l'enregistrement, en millisecondes. Le verset 1 est à l'indice 0. */
export type Minutage = readonly (readonly [debut: number, fin: number])[];

/**
 * Lit les minutages publiés par la source et ne les accepte que complets : chaque verset une fois, dans l'ordre, sans chevauchement.
 * Rien n'est complété ni estimé. `null` : inutilisables.
 */
export function lireMinutage(recu: unknown, total: number): Minutage | null {
  if (!Array.isArray(recu)) return null;
  const l: [number, number][] = [];
  for (const x of recu as { ayah?: unknown; start_time?: unknown; end_time?: unknown }[]) {
    // La ligne 0 couvre ce qui est récité avant le premier verset.
    if (x?.ayah === 0) continue;
    if (x?.ayah !== l.length + 1 || !Number.isFinite(x.start_time) || !Number.isFinite(x.end_time)) return null;
    const debut = x.start_time as number, fin = x.end_time as number, avant = l.at(-1);
    if (debut < 0 || fin <= debut || (avant && (debut <= avant[0] || debut < avant[1] - 50))) return null;
    l.push([debut, fin]);
  }
  return l.length === total ? l : null;
}

/**
 * Découpe un verset pour la mise en page, aux espaces seulement : un signe de pause ou de prosternation reste avec le mot qu'il suit.
 * Remis bout à bout avec une espace, les morceaux redonnent exactement le texte de la source.
 */
export function morceaux(texte: string): string[] {
  const l: string[] = [];
  for (const mot of texte.split(' ')) if (l.length && /^[\u06D6-\u06DC\u06E9]/.test(mot)) l[l.length - 1] += ` ${mot}`; else l.push(mot);
  return l;
}
