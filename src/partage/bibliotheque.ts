import type { LigneTexte, PageLue } from './ouvrage.ts';
import type { CategorieLivre } from './types-fiches.ts';

/** Rangement de « Ma bibliothèque » : nom complet, puis nom court des filtres. */
export const CATEGORIES: readonly (readonly [CategorieLivre, string, string])[] = [['hadith', 'Hadith', 'Hadith'], ['sira', 'Sîra', 'Sîra'], ['prophetes', 'Histoires des prophètes', 'Prophètes'], ['autre', 'Autres ouvrages', 'Autres']];
export const nomCategorie = (c: CategorieLivre) => CATEGORIES.find(([k]) => k === c)![1];

const uuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
/** Les identifiants viennent du fichier : le même PDF ajouté sur deux appareils donne le même livre et la même position, donc aucun doublon après une copie reprise. */
export const idLivre = (empreinte: string) => uuid(empreinte);
export const idLecture = (empreinte: string) => uuid(empreinte.slice(32));

/** Part du livre située avant la fin de la page consultée. 100 % seulement à la dernière page. */
export const pourcentage = (page: number, pages: number) => (page >= pages ? 100 : Math.max(1, Math.floor((page / pages) * 100)));

/** Les lignes d'une page, avec leur hauteur de 0 à 1, pour la recherche. */
export function lignesDePage({ hauteur, fragments }: PageLue): LigneTexte[] {
  const r: LigneTexte[] = [];
  let y = Number.NaN;
  for (const f of fragments) {
    if (Math.abs(f.y - y) < 2 && r.length) r.at(-1)!.t += f.texte;
    else if (f.texte.trim()) { r.push({ t: f.texte, haut: Math.min(1, Math.max(0, 1 - (f.y + f.corps) / hauteur)) }); y = f.y; }
    if (f.fin) y = Number.NaN;
  }
  return r.map((l) => ({ t: l.t.replace(/\s+/g, ' ').trim(), haut: l.haut })).filter((l) => l.t);
}

export const taille = (octets: number) => (octets < 1_000_000 ? `${Math.max(1, Math.round(octets / 1000))} Ko` : `${(octets / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
