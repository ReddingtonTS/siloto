import type { BaseLocale } from '../base-locale.ts';
import { empreinte } from '../sans-compte/sauvegarde.ts';

/** Livres et documents : trop lourds pour voyager comme une fiche. Une fiche de transport les décrit, et leurs octets partent en morceaux. */
export interface Colis { id: string; empreinte: string; taille: number; morceaux: number; /** Ce qu'il faut pour remettre la pièce en place. */ plus: Record<string, unknown> }
export const estPiece = (id: string) => /^(livre|fichier|ouvrage|carnet|inventaire):/.test(id);
/** Une fois chiffré et mis en texte, un morceau reste sous la limite d'une ligne de la base en ligne (2 Mo). */
export const MORCEAU = 750_000;

const separer = (id: string) => { const i = id.indexOf(':'); return [id.slice(0, i), id.slice(i + 1)] as const; };
const enOctets = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)), depuisOctets = (o: BufferSource) => JSON.parse(new TextDecoder().decode(o)) as never;

/** Toutes les pièces présentes sur l'appareil. */
export async function pieces(b: BaseLocale): Promise<string[]> {
  const [l, f, o] = await Promise.all([b.livres.toCollection().primaryKeys(), b.fichiers.toCollection().primaryKeys(), b.ouvrages.toArray()]);
  return [...l.map((x) => `livre:${x}`), ...f.map((x) => `fichier:${x}`), ...o.flatMap((x) => [`ouvrage:${x.cle}`, ...(x.carnet ? [`carnet:${x.cle}`] : []), ...(x.inventaire ? [`inventaire:${x.cle}`] : [])])];
}

/** La pièce, prête à partir. `null` : elle n'est plus sur l'appareil. */
export async function emballer(b: BaseLocale, id: string): Promise<{ colis: Colis; octets: Uint8Array } | null> {
  const [genre, cle] = separer(id);
  let octets: Uint8Array<ArrayBuffer>, plus: Record<string, unknown> = {};
  if (genre === 'livre') { const l = await b.livres.get(cle); if (!l) return null; octets = new Uint8Array(l.octets); }
  else if (genre === 'fichier') { const f = await b.fichiers.get(cle); if (!f) return null; octets = new Uint8Array(f.donnees); plus = { iterations: f.iterations, sel: [...f.sel], iv: [...f.iv] }; }
  else {
    const o = await b.ouvrages.get(cle);
    if (!o) return null;
    if (genre === 'ouvrage') { octets = new Uint8Array(o.octets); plus = { titre: o.titre, nomFichier: o.nomFichier, ajouteLe: o.ajouteLe }; }
    else { const v = genre === 'carnet' ? o.carnet : o.inventaire; if (!v) return null; octets = enOctets(v); plus = { edition: v.edition }; }
  }
  return { colis: { id, empreinte: await empreinte(octets), taille: octets.length, morceaux: Math.ceil(octets.length / MORCEAU), plus }, octets };
}

/** Faux si l'appareil a déjà cette pièce, ou mieux. */
export async function estAttendu(b: BaseLocale, c: Colis): Promise<boolean> {
  const [genre, cle] = separer(c.id);
  if (genre === 'livre') return (await b.livres.where('id').equals(cle).count()) === 0;
  if (genre === 'fichier') return (await b.fichiers.where('id').equals(cle).count()) === 0;
  const o = await b.ouvrages.get(cle);
  if (genre === 'ouvrage') return !o;
  return ((genre === 'carnet' ? o?.carnet : o?.inventaire)?.edition ?? 0) < Number(c.plus.edition);
}

/** Un carnet ou un inventaire attend son livre. */
export async function aSaPlace(b: BaseLocale, id: string) {
  const [genre, cle] = separer(id);
  return !/^(carnet|inventaire)$/.test(genre) || (await b.ouvrages.where('cle').equals(cle).count()) > 0;
}

/** Remet la pièce en place, après avoir vérifié qu'aucun octet n'a changé. */
export async function deposer(b: BaseLocale, c: Colis, octets: Uint8Array<ArrayBuffer>): Promise<void> {
  if ((await empreinte(octets)) !== c.empreinte) throw new Error('Une pièce reçue n’est pas identique à l’original.');
  const [genre, cle] = separer(c.id), p = c.plus as never as { iterations: number; sel: number[]; iv: number[]; titre: string; nomFichier: string; ajouteLe: string }, contenu = octets.slice().buffer;
  if (genre === 'livre') await b.livres.put({ id: cle, empreinte: c.empreinte, octets: contenu });
  else if (genre === 'fichier') await b.fichiers.put({ id: cle, iterations: p.iterations, sel: new Uint8Array(p.sel), iv: new Uint8Array(p.iv), donnees: contenu });
  else if (genre === 'ouvrage') await b.ouvrages.put({ cle, titre: p.titre, nomFichier: p.nomFichier, ajouteLe: p.ajouteLe, empreinte: c.empreinte, octets: contenu });
  else await b.ouvrages.update(cle, genre === 'carnet' ? { carnet: depuisOctets(octets) } : { inventaire: depuisOctets(octets) });
}
export async function retirer(b: BaseLocale, id: string) {
  const [genre, cle] = separer(id);
  if (genre === 'livre') await b.livres.delete(cle);
  if (genre === 'fichier') await b.fichiers.delete(cle);
}
