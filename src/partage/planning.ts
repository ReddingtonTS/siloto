import { agenda, de, type Ligne, type Toutes } from './agenda.ts';
import { aVenir, direHeure } from './jeunes.ts';
import { decaler, lundi } from './salat.ts';
import type { Echange, Evenement, Habitude, Pointage, Proche, RappelJeune, Recurrent } from './types-fiches.ts';

export const CATEGORIES = ['personnel', 'religion', 'sport', 'famille', 'finances'] as const;
export type Categorie = (typeof CATEGORIES)[number];
export const NOMS_CATEGORIE: Record<Categorie, string> = { personnel: 'Personnel', religion: 'Religion', sport: 'Sport', famille: 'Famille', finances: 'Finances' };

/** Une date d'un module, telle que le Planning l'affiche. Rien n'est enregistré : la fiche d'origine reste seule à faire foi. */
export interface Element extends Ligne {
  categorie: Categorie;
  /** Module où l'élément se modifie. */
  origine: string;
  evenement?: Evenement; recurrent?: Recurrent;
}
/** Une ligne du Planning : un élément, ou plusieurs échéances du même jour réunies à l'affichage seulement. */
export interface Entree { cle: string; jour: string; titre: string; elements: Element[] }

const GENRES: Record<Evenement['genre'], Categorie> = { personnel: 'personnel', rendezVous: 'personnel', famille: 'famille', couple: 'famille', foyer: 'famille', sport: 'sport', coran: 'religion', priere: 'religion' };
const ORIGINES: Record<string, string> = { finances: 'Finances', famille: 'Famille', projets: 'Projets', religion: 'Religion' };
const rang = (e: Ligne) => `${e.jour}${e.heure ?? ''}`;

/** Les dates de tous les modules, bornes comprises, chacune avec sa catégorie. Un rappel de Religion ou de Famille dont le jour est passé n'est plus montré. */
export function planning(t: Toutes, debut: string, fin: string, aujourdhui: string): Element[] {
  const evenements = new Map(de<Evenement>(t, 'evenement').map((e) => [e.id, e.champs])), recurrents = new Map(de<Recurrent>(t, 'recurrent').map((r) => [r.id, r.champs]));
  const l: Element[] = agenda(t, debut, fin).map((x) => {
    const e = x.type === 'evenement' ? evenements.get(x.id) : undefined, r = x.type === 'recurrent' ? recurrents.get(x.id) : undefined;
    return { ...x, categorie: e ? GENRES[e.genre] : x.page === 'finances' ? 'finances' : x.page === 'famille' ? 'famille' : 'personnel', origine: e ? NOMS_CATEGORIE[GENRES[e.genre]] : ORIGINES[x.page] ?? 'Personnel', ...(e && { evenement: e }), ...(r && { recurrent: r }) };
  });
  const ajouter = (x: Omit<Element, 'heure'>) => { if (x.jour >= aujourdhui && x.jour >= debut && x.jour <= fin) l.push({ ...x, heure: null }); };
  for (const x of de<RappelJeune>(t, 'rappelJeune')) for (const { jour, heure } of aVenir([x.champs], aujourdhui)) ajouter({ id: x.id, type: 'rappelJeune', titre: 'Jour de jeûne choisi', detail: `Rappel la veille à ${direHeure(heure)}`, jour, page: 'religion/jeunes', categorie: 'religion', origine: 'Religion' });
  // La même règle que dans Famille : le délai choisi, compté depuis le dernier échange noté.
  const echanges = de<Echange>(t, 'echange');
  for (const { id, champs: p } of de<Proche>(t, 'proche')) if (p.frequenceJours) {
    const dernier = echanges.filter((e) => e.champs.procheId === id).map((e) => e.champs.jour).sort().at(-1);
    ajouter({ id, type: 'echange', titre: `Prendre des nouvelles de ${p.nom}`, detail: 'Rappel choisi', jour: decaler(dernier ?? p.creeLe.slice(0, 10), p.frequenceJours), page: 'famille', categorie: 'famille', origine: 'Famille' });
  }
  return l.sort((a, b) => rang(a).localeCompare(rang(b)) || a.titre.localeCompare(b.titre, 'fr'));
}

/** Réunit les échéances d'un même jour en une ligne, versements et paiements à part. Les fiches ne sont pas touchées. */
export function regrouper(l: Element[]): Entree[] {
  const r = new Map<string, Entree>();
  for (const x of l) {
    const cle = x.recurrent ? `${x.jour} ${x.recurrent.genre === 'revenu' ? 'versements' : 'echeances'}` : `${x.jour} ${x.type} ${x.id}`, deja = r.get(cle);
    if (deja) deja.elements.push(x); else r.set(cle, { cle, jour: x.jour, titre: x.titre, elements: [x] });
  }
  for (const e of r.values()) if (e.elements.length > 1) {
    const nom = e.elements[0]!.recurrent!.genre === 'revenu' ? 'Versements habituels' : e.elements.every((x) => x.recurrent!.frequence === 'mensuel') ? 'Échéances mensuelles' : 'Échéances';
    e.titre = `${nom} (${e.elements.length} opérations)`;
  }
  return [...r.values()];
}

/** Total des montants connus, et nombre de montants non renseignés : ils ne valent pas zéro. */
export function montants(l: Element[]): { total: number | null; inconnus: number } {
  const connus = l.flatMap((x) => x.recurrent?.montantCentimes ?? []);
  return { total: connus.length ? connus.reduce((s, n) => s + n, 0) : null, inconnus: l.length - connus.length };
}

/** Ce qui revient chaque jour noierait les listes : il se voit en touchant une date. */
export const quotidien = (x: Element) => x.evenement?.repetition === 'jour' && (x.evenement.tousLes ?? 1) === 1;

/** `duJour` : l'habitude se coche pour aujourd'hui, et non pour la semaine entière. */
export interface Semaine { id: string; nom: string; fait: boolean; fois: number; sur: number; jour: string; duJour: boolean }
/** Les jours cochés d'une habitude, dans la semaine de ce jour, du lundi au dimanche. Un jour compte une fois. */
export function foisSemaine(pointages: { champs: Pointage }[], habitudeId: string, jour: string): number {
  const debut = lundi(jour), fin = decaler(debut, 6);
  return new Set(pointages.filter(({ champs: p }) => p.fait && p.habitudeId === habitudeId && p.jour >= debut && p.jour <= fin).map((p) => p.champs.jour)).size;
}
/** Le nombre de jours choisi, ou `null` pour une habitude de chaque jour ou de chaque semaine. */
export const objectifSouple = (h: Habitude) => (h.rythme === 'jour' && h.foisParSemaine && h.foisParSemaine < 7 ? h.foisParSemaine : null);
/** Les habitudes de la semaine en cours, lues dans les pointages qui alimentent aussi l'accueil. Un jour compte une fois. */
export function habitudesSemaine(t: Toutes, aujourdhui: string): Semaine[] {
  const debut = lundi(aujourdhui), faits = de<Pointage>(t, 'pointage').filter((p) => p.champs.fait);
  return de<Habitude>(t, 'habitude').filter((h) => !h.champs.pause).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)).map(({ id, champs: h }) => {
    const hebdo = h.rythme === 'semaine', jours = new Set(faits.filter((p) => p.champs.habitudeId === id).map((p) => p.champs.jour)), jour = hebdo ? debut : aujourdhui;
    return { id, nom: h.nom, jour, fait: jours.has(jour), fois: hebdo ? Number(jours.has(debut)) : foisSemaine(faits, id, aujourdhui), sur: hebdo ? 1 : objectifSouple(h) ?? 7, duJour: !hebdo };
  });
}
