import { dateFiable } from '../partage/sport.ts';
import type { Trace } from './gpx.ts';

const entier = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null);

/** Résume un fichier FIT de compteur ou de montre. Une donnée absente du fichier reste « non renseignée ». */
export async function lireFit(contenu: ArrayBuffer): Promise<Trace[]> {
  const illisible = new Error('Ce fichier ne contient pas d’activité FIT lisible.');
  // Chargé seulement à l'import : le décodeur est volumineux.
  const { default: FitParser } = await import('fit-file-parser');
  let seances;
  try {
    seances = (await new FitParser({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' }).parseAsync(contenu)).sessions ?? [];
  } catch { throw illisible; }
  if (!seances.length) throw illisible;
  // Certains appareils découpent une sortie en plusieurs parties. Un autre sport, lui, est une autre activité : ses kilomètres ne vont pas au vélo.
  const nature = (s: (typeof seances)[number]) => [s.sport, s.sub_sport].filter((x) => typeof x === 'string').join(' ') || null;
  const groupes: (typeof seances)[] = [];
  for (const s of seances) { const g = groupes.at(-1); if (g && nature(g[0]!) === nature(s)) g.push(s); else groupes.push([s]); }
  return groupes.map((g) => {
    // Une somme n'est faite que si aucune partie ne manque.
    const total = (k: 'total_distance' | 'total_timer_time' | 'total_ascent') => g.reduce<number | null>((t, x) => { const v = entier(x[k]); return t === null || v === null ? null : t + v; }, 0);
    const debut = g[0]!.start_time;
    return { distanceM: total('total_distance'), dureeS: total('total_timer_time'), deniveleM: total('total_ascent'), debutLe: dateFiable(debut ? new Date(debut).getTime() : null), nom: null, sport: nature(g[0]!) };
  });
}
