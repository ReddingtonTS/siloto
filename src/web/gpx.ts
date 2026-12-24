import { dateFiable } from '../partage/sport.ts';

export interface Point { lat: number; lon: number; alt: number | null; le: number | null }
export interface Trace { distanceM: number | null; dureeS: number | null; deniveleM: number | null; debutLe: string | null; nom: string | null; sport: string | null }

const rad = (d: number) => (d * Math.PI) / 180;
function ecart(a: Point, b: Point) {
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Résume un parcours. Une donnée absente du fichier reste « non renseignée ». */
export function resumer(segments: Point[][]): Omit<Trace, 'nom' | 'sport'> {
  let distance = 0, montee = 0, altitudes = 0;
  for (const s of segments) {
    let bas: number | null = null;
    s.forEach((p, i) => {
      if (i) distance += ecart(s[i - 1]!, p);
      if (p.alt === null) return;
      altitudes++;
      // Seuil de 3 m : sans lui, les petites erreurs du GPS s'additionnent en faux dénivelé.
      if (bas === null || p.alt < bas) bas = p.alt;
      else if (p.alt - bas >= 3) { montee += p.alt - bas; bas = p.alt; }
    });
  }
  const temps = segments.flat().map((p) => p.le).filter((t) => t !== null);
  const debut = temps.length ? temps.reduce((a, b) => Math.min(a, b)) : null;
  const fin = temps.reduce((a, b) => Math.max(a, b), 0);
  return {
    distanceM: Math.round(distance),
    dureeS: debut !== null && fin > debut ? Math.round((fin - debut) / 1000) : null,
    deniveleM: altitudes > 1 ? Math.round(montee) : null,
    debutLe: dateFiable(debut),
  };
}

/** Deux pistes séparées de moins d'une heure sont une même sortie, coupée par l'appareil. */
const COUPURE = 3_600_000;

/** Les sorties d'un fichier GPX : une par piste, dans l'ordre du fichier. */
export function lireGpx(texte: string): Trace[] {
  const doc = new DOMParser().parseFromString(texte, 'application/xml');
  const tous = (e: Document | Element, n: string) => [...e.getElementsByTagNameNS('*', n)];
  const illisible = new Error('Ce fichier ne contient pas de parcours GPX lisible.');
  if (tous(doc, 'parsererror').length) throw illisible;
  const pistes: { segments: Point[][]; nom: string | null; sport: string | null; fin: number | null }[] = [];
  for (const piste of tous(doc, 'trk')) {
    const segments = tous(piste, 'trkseg').map((s) => tous(s, 'trkpt').flatMap((p): Point[] => {
      const lat = parseFloat(p.getAttribute('lat') ?? ''), lon = parseFloat(p.getAttribute('lon') ?? '');
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
      const alt = parseFloat(tous(p, 'ele')[0]?.textContent ?? ''), le = Date.parse(tous(p, 'time')[0]?.textContent ?? '');
      return [{ lat, lon, alt: Number.isFinite(alt) ? alt : null, le: Number.isFinite(le) ? le : null }];
    })).filter((s) => s.length > 1);
    if (!segments.length) continue;
    const enfant = (n: string) => [...piste.children].find((e) => e.localName === n)?.textContent?.trim() || null;
    const temps = segments.flat().flatMap((p) => p.le ?? []), debut = temps.reduce((a, b) => Math.min(a, b), Infinity), fin = temps.length ? temps.reduce((a, b) => Math.max(a, b)) : null;
    const avant = pistes.at(-1), sport = enfant('type');
    if (avant?.fin != null && debut >= avant.fin && debut - avant.fin <= COUPURE && avant.sport === sport) { avant.segments.push(...segments); avant.fin = fin; }
    else pistes.push({ segments, nom: enfant('name')?.slice(0, 200) ?? null, sport, fin });
  }
  if (!pistes.length) throw illisible;
  return pistes.map((p) => ({ ...resumer(p.segments), nom: p.nom, sport: p.sport }));
}
