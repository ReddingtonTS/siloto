import type { Champs, TypeFiche } from '../../partage/types-fiches.ts';
import { verifierFiche } from '../../partage/types-fiches.ts';
import { reunirPages } from '../sans-compte/sauvegarde.ts';

/** Une fiche telle qu'elle voyage. */
export interface Version { type: TypeFiche; champs: Champs; supprimeLe: string | null; modifieLe: string }
/** Deux valeurs pour la même information. `champ` vide : les deux versions entières ne se réunissent pas. */
export interface Desaccord { champ: string | null; ici: unknown; la: unknown }

/** L'ordre des clés ne compte pas : deux appareils ne les écrivent pas toujours pareil. */
const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, stable(x)])) : v);
export const pareil = (a: unknown, b: unknown) => a === b || JSON.stringify(stable(a ?? null)) === JSON.stringify(stable(b ?? null));

/**
 * Réunit la fiche d'ici et celle de l'autre appareil, à partir de la dernière version connue des deux (`base`).
 * Un champ changé d'un seul côté est repris. Changé des deux côtés, le plus récent s'affiche et l'autre est signalé : rien ne se perd sans le dire.
 */
export function reunir(base: Version | undefined, ici: Version, la: Version): { version: Version; desaccords: Desaccord[] } {
  const recent = ici.modifieLe >= la.modifieLe ? ici : la, ancien = recent === ici ? la : ici;
  const modifieLe = recent.modifieLe;
  // Une fiche modifiée d'un côté et mise à la corbeille de l'autre est gardée : la jeter de nouveau est plus simple que la retrouver.
  const change = (v: Version) => !!base && !!base.supprimeLe !== !!v.supprimeLe;
  const supprimeLe = !ici.supprimeLe === !la.supprimeLe ? recent.supprimeLe
    : !base ? null
    : change(ici) ? (ici.supprimeLe && !pareil(la.champs, base.champs) ? null : ici.supprimeLe)
    : la.supprimeLe && !pareil(ici.champs, base.champs) ? null : la.supprimeLe;
  if (ici.type === 'pageCoran' && la.type === 'pageCoran') return { version: { type: ici.type, champs: reunirPages(ancien.champs, recent.champs), supprimeLe, modifieLe }, desaccords: [] };
  const champs: Champs = {}, desaccords: Desaccord[] = [];
  for (const k of new Set([...Object.keys(la.champs), ...Object.keys(ici.champs)])) {
    const i = ici.champs[k], l = la.champs[k], b = base?.champs[k];
    if (pareil(i, l)) champs[k] = i ?? l;
    else if (base ? pareil(i, b) : i == null) champs[k] = l;
    else if (base ? pareil(l, b) : l == null) champs[k] = i;
    else {
      champs[k] = recent.champs[k];
      // La date de création n'est pas une information saisie : la plus ancienne est la bonne.
      if (k === 'creeLe') champs[k] = [i, l].map(String).sort()[0];
      else desaccords.push({ champ: k, ici: i, la: l });
    }
    if (champs[k] === undefined) delete champs[k];
  }
  if (verifierFiche(ici.type, champs).ok) return { version: { type: ici.type, champs, supprimeLe, modifieLe }, desaccords };
  // Mélangées, les deux versions n'auraient plus de sens : la plus récente est gardée entière, l'autre est signalée entière.
  return { version: { type: recent.type, champs: recent.champs, supprimeLe, modifieLe }, desaccords: [{ champ: null, ici: ici.champs, la: la.champs }] };
}
