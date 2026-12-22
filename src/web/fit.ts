import type { Trace } from './gpx.ts';

const entier = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null);

/** Résume un fichier FIT de compteur ou de montre. Une donnée absente du fichier reste « non renseignée ». */
export async function lireFit(contenu: ArrayBuffer): Promise<Trace> {
  const illisible = new Error('Ce fichier ne contient pas d’activité FIT lisible.');
  // Chargé seulement à l'import : le décodeur est volumineux.
  const { default: FitParser } = await import('fit-file-parser');
  let seances;
  try {
    seances = (await new FitParser({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' }).parseAsync(contenu)).sessions ?? [];
  } catch { throw illisible; }
  const s = seances[0];
  if (!s) throw illisible;
  // Certains appareils découpent une sortie en plusieurs parties : une somme n'est faite que si aucune ne manque.
  const total = (k: 'total_distance' | 'total_timer_time' | 'total_ascent') => seances.reduce<number | null>((t, x) => { const v = entier(x[k]); return t === null || v === null ? null : t + v; }, 0);
  const debut = s.start_time ? new Date(s.start_time) : null;
  return {
    distanceM: total('total_distance'), dureeS: total('total_timer_time'), deniveleM: total('total_ascent'),
    debutLe: debut && Number.isFinite(debut.getTime()) ? debut.toISOString() : null, nom: null,
    sport: [s.sport, s.sub_sport].filter((x) => typeof x === 'string').join(' ') || null,
  };
}
