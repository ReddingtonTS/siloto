import type { Etape, Projet } from './types-fiches.ts';

type A<T> = { id: string; champs: T };

/** Les étapes datées d'abord, par date. Les autres suivent, dans l'ordre où la personne les a écrites. */
export const etapesDe = <T extends A<Etape>>(id: string, l: T[]): T[] => l.filter((e) => e.champs.parentId === id).sort((a, b) => (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe));

/** `null` sans étape : un projet sans étape n'est pas « à 0 % », rien n'y est simplement noté. */
export function avancement(etapes: A<Etape>[]): { faites: number; total: number; part: number } | null {
  if (!etapes.length) return null;
  const faites = etapes.filter((e) => e.champs.faite).length;
  return { faites, total: etapes.length, part: Math.floor((faites / etapes.length) * 100) };
}
export const prochaine = <T extends A<Etape>>(siennes: T[]): T | undefined => siennes.find((e) => !e.champs.faite);

/** Par date la plus proche, du projet ou de sa prochaine étape. Sans date, le plus récent d'abord. */
export function ranger<T extends A<Projet>>(l: T[], etapes: A<Etape>[]): T[] {
  const date = new Map(l.map((p) => [p.id, [p.champs.fin, prochaine(etapesDe(p.id, etapes))?.champs.jour].filter(Boolean).sort()[0] ?? '9']));
  return [...l].sort((a, b) => date.get(a.id)!.localeCompare(date.get(b.id)!) || b.champs.creeLe.localeCompare(a.champs.creeLe));
}
