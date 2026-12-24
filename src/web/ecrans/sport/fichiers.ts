import { doublonDe, sportDuFichier, type Sortie } from '../../../partage/sport.ts';
import { jourDe } from '../../../partage/salat.ts';
import type { Activite, Discipline } from '../../../partage/types-fiches.ts';
import { local } from '../../base-locale.ts';
import { marquer, suivi } from '../../compte/suivi.ts';
import { SANS_COMPTE, lancerSynchro, saisir } from '../../etat.ts';
import type { F } from '../../composants.tsx';
import { lireFit } from '../../fit.ts';
import { lireGpx, type Trace } from '../../gpx.ts';
import { ecrire } from '../../sans-compte/fiches.ts';
import { empreinte, LIVRES_MAX, remettre } from '../../sans-compte/sauvegarde.ts';

const FICHIER_MAX = 40_000_000;
/** Place gardée aux fichiers d'origine : les livres et les copies de sauvegarde doivent encore tenir. Au-delà, la sortie est notée sans son fichier. */
const FICHIERS_MAX = 25_000_000;

export interface Lue extends Trace { cle: string; id: string; empreinte: string; nomFichier: string; /** Seulement sur la première sortie du fichier. */ octets?: Uint8Array<ArrayBuffer>; discipline: Discipline | ''; jour: string | null; heure: string | null }

/** Identifiant tiré du fichier : importé sur deux appareils, il donne une seule fiche. */
const idFichier = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;

/** Lit les fichiers choisis, sans rien enregistrer. */
export async function lireSorties(fichiers: File[]): Promise<{ lues: Lue[]; refus: { nom: string; raison: string }[] }> {
  const lues: Lue[] = [], refus: { nom: string; raison: string }[] = [], vus = new Set<string>();
  for (const f of fichiers) {
    try {
      if (f.size > FICHIER_MAX) throw new Error('Ce fichier est trop volumineux.');
      const octets = new Uint8Array(await f.arrayBuffer()), h = await empreinte(octets);
      if (vus.has(h)) throw new Error('Ce fichier est identique à un autre fichier choisi.');
      vus.add(h);
      const traces = /\.fit$/i.test(f.name) ? await lireFit(octets.slice().buffer) : lireGpx(new TextDecoder().decode(octets));
      for (const [i, t] of traces.entries()) {
        const e = i ? `${h}-${i}` : h, d = t.debutLe ? new Date(t.debutLe) : null;
        lues.push({
          ...t, cle: e, empreinte: e, id: idFichier(i ? await empreinte(new TextEncoder().encode(e)) : h), nomFichier: f.name.slice(-300), ...(i ? {} : { octets }),
          discipline: sportDuFichier(t.sport), jour: d && jourDe(d), heure: d && `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        });
      }
    } catch (e) { refus.push({ nom: f.name, raison: e instanceof Error ? e.message : 'Fichier illisible.' }); }
  }
  return { lues: lues.sort((a, b) => (a.debutLe ?? '9').localeCompare(b.debutLe ?? '9')), refus };
}

export const enSortie = (l: Lue): Sortie => ({ sport: l.discipline, jour: l.jour, debutLe: l.debutLe, distanceM: l.distanceM, dureeS: l.dureeS, empreinte: l.empreinte });

/** Doublon parmi les activités notées, ou parmi les autres sorties du même envoi, placées avant elle. */
export function doublonDansLot(l: Lue, avant: Lue[], activites: F<Activite>[]) {
  const deja = doublonDe(enSortie(l), activites);
  if (deja) return deja;
  return doublonDe(enSortie(l), avant.filter((x) => x.jour).map((x): F<Activite> => ({ id: x.id, champs: { sport: x.discipline || (l.discipline || 'vtt'), jour: x.jour!, titre: x.nom, distanceM: x.distanceM, dureeS: x.dureeS, debutLe: x.debutLe, empreinte: x.empreinte, creeLe: '' } })));
}

async function serrer(o: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  if (!('CompressionStream' in globalThis)) return o.slice().buffer;
  return new Response(new Blob([o]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}

/** Enregistre toutes les sorties choisies, ou aucune. Rend le nombre de fichiers d'origine qui n'ont pas pu être gardés faute de place. */
export async function enregistrerSorties(l: { lue: Lue; jour: string; veloId: string | null; sport: Discipline }[], creeLe: string): Promise<number> {
  const pieces = new Map<string, { empreinte: string; octets: ArrayBuffer }>();
  let ecartes = 0;
  if (SANS_COMPTE) {
    let sport = 0, tout = 0;
    const sorties = new Set((await local.fiches.where('type').equals('activite').primaryKeys()) as string[]);
    await local.livres.each((x) => { tout += x.octets.byteLength; if (sorties.has(x.id)) sport += x.octets.byteLength; });
    await local.ouvrages.each((x) => { tout += x.octets.byteLength; });
    for (const { lue } of l) {
      if (!lue.octets) continue;
      const octets = await serrer(lue.octets);
      if (sport + octets.byteLength > FICHIERS_MAX || tout + octets.byteLength > LIVRES_MAX) { ecartes++; continue; }
      sport += octets.byteLength; tout += octets.byteLength;
      pieces.set(lue.id, { empreinte: await empreinte(octets), octets });
    }
  }
  const champs = ({ lue, jour, veloId, sport }: (typeof l)[number]) => ({
    sport, jour, heure: jour === lue.jour ? lue.heure : null, titre: lue.nom, distanceM: lue.distanceM, dureeS: lue.dureeS, deniveleM: lue.deniveleM, veloId, debutLe: lue.debutLe,
    empreinte: lue.empreinte, fichierNom: lue.nomFichier, fichierOctets: pieces.has(lue.id) ? lue.octets!.length : null, creeLe,
  });
  if (!SANS_COMPTE) { for (const x of l) await saisir('activite', x.lue.id, 'modifier', champs(x)); return 0; }
  await local.transaction('rw', [local.fiches, local.livres, ...suivi(local)], async () => {
    for (const x of l) {
      await ecrire(local, 'activite', x.lue.id, 'modifier', champs(x));
      // Une sortie importée, supprimée, puis importée de nouveau quitte la corbeille au lieu d'exister deux fois.
      await ecrire(local, 'activite', x.lue.id, 'restaurer');
      const p = pieces.get(x.lue.id);
      if (p && !(await local.livres.get(x.lue.id))) { await local.livres.put({ id: x.lue.id, ...p }); await marquer(local, [`livre:${x.lue.id}`]); }
    }
  });
  void lancerSynchro();
  return ecartes;
}

/** Rend le fichier d'origine, à l'octet près. Faux s'il n'est pas sur cet appareil. */
export async function rendreFichier(a: F<Activite>): Promise<boolean> {
  const p = await local.livres.get(a.id);
  if (!p) return false;
  const o = new Uint8Array(p.octets), serre = o[0] === 0x1f && o[1] === 0x8b;
  const clair = serre ? await new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : p.octets;
  await remettre(a.champs.fichierNom ?? 'sortie', clair, 'application/octet-stream');
  return true;
}

/** Réduit une photographie sur l'appareil : elle voyage avec la fiche du vélo, copies comprises. */
export async function reduirePhoto(f: File): Promise<string> {
  const image = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Cette image ne peut pas être lue. Choisissez une photographie JPEG ou PNG.'); });
  for (const [cote, qualite] of [[560, 0.8], [420, 0.7], [320, 0.6]] as const) {
    const r = Math.min(1, cote / Math.max(image.width, image.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(image.width * r)); c.height = Math.max(1, Math.round(image.height * r));
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(image, 0, 0, c.width, c.height);
    const t = c.toDataURL('image/jpeg', qualite);
    if (t.length <= 150_000) return t;
  }
  throw new Error('Cette image est trop détaillée pour être gardée. Choisissez-en une autre.');
}
