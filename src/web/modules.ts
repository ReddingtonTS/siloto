import type { TypeFiche } from '../partage/types-fiches.ts';
import type { NomIcone } from './icones.tsx';

export type Teinte = 'siloto' | 'salat' | 'religion' | 'finances' | 'sport' | 'famille' | 'projets' | 'calendrier' | 'bilans';
export interface Module { page: string; nom: string; icone: NomIcone; teinte: Teinte; groupe: '' | 'Pilotage' | 'Vie personnelle' | 'Ressources' | 'Organisation'; mot: string }

/** Le menu général : toujours visible sur grand écran, ouvert depuis l'en-tête ailleurs. */
export const MENU: Module[] = [
  { page: '', nom: 'Accueil', icone: 'accueil', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'salat', nom: 'Salat', icone: 'salat', teinte: 'salat', groupe: '', mot: 'Horaires et suivi' },
  { page: 'bilans', nom: 'Bilans', icone: 'barres', teinte: 'bilans', groupe: 'Pilotage', mot: 'Prendre du recul' },
  { page: 'projets', nom: 'Projets', icone: 'couches', teinte: 'projets', groupe: 'Pilotage', mot: 'Étape par étape' },
  { page: 'famille', nom: 'Famille', icone: 'proches', teinte: 'famille', groupe: 'Vie personnelle', mot: 'Liens et foyer' },
  { page: 'sport', nom: 'Sport', icone: 'course', teinte: 'sport', groupe: 'Vie personnelle', mot: 'Sorties, vélos et poids' },
  { page: 'religion', nom: 'Religion', icone: 'dome', teinte: 'religion', groupe: 'Ressources', mot: 'Lire, réciter, réviser' },
  { page: 'finances', nom: 'Finances', icone: 'finances', teinte: 'finances', groupe: 'Ressources', mot: 'Budget et épargne' },
  { page: 'calendrier', nom: 'Planning', icone: 'calendrier', teinte: 'calendrier', groupe: 'Organisation', mot: 'Toutes vos dates' },
  { page: 'recherche', nom: 'Recherche', icone: 'recherche', teinte: 'siloto', groupe: 'Organisation', mot: 'Tout retrouver' },
  { page: 'reglages', nom: 'Réglages', icone: 'roue', teinte: 'siloto', groupe: '', mot: 'Apparence et copies' },
];

/** Barre du bas, sur téléphone et tablette. */
export const BARRE: [page: string, nom: string, icone: NomIcone][] = [['', 'Accueil', 'accueil'], ['calendrier', 'Planning', 'calendrier'], ['bilans', 'Bilans', 'barres'], ['religion/coran', 'Coran', 'livre'], ['reglages', 'Réglages', 'roue']];

/** Teinte d'un module à partir de son adresse, par exemple « religion/coran ». */
export const moduleDe = (page: string) => MENU.find((m) => m.page === page.split('/')[0]) ?? MENU[0]!;

/** Rubriques déplacées ou retirées : un ancien lien, un favori ou une page restée ouverte mène au bon endroit. */
const ANCIENNES: Record<string, string> = { 'religion/dons': 'finances/dons', 'religion/adhkar': 'religion/coran', noter: '', ensemble: '', objectifs: 'calendrier', idees: 'reglages', documents: 'reglages', corps: 'sport' };
export const adresseActuelle = (adresse: string) => ANCIENNES[adresse] ?? ANCIENNES[adresse.split('/')[0]!] ?? adresse;

/** Icône d'un élément : ce qui n'a plus de rubrique garde la sienne. */
const ICONES: Partial<Record<TypeFiche, NomIcone>> = { habitude: 'repeter', objectif: 'papier', idee: 'papier', document: 'papier' };
export const iconeDe = (x: { type: TypeFiche; page: string }) => ICONES[x.type] ?? moduleDe(x.page).icone;

/** Sourate ouverte dans l'espace de mémorisation, qui s'affiche sans aucun menu. 0 : aucune. */
export function sourateOuverte(adresse: string): number {
  const n = Number(/^#?\/?religion\/memorisation\/(\d{1,3})$/.exec(adresse)?.[1] ?? 0);
  return n <= 114 ? n : 0;
}

/** Livre ouvert dans le lecteur de cours, plein écran : « religion/cours/livre/page/millièmes de hauteur ». Sans page : là où la lecture s'est arrêtée. */
export function livreOuvert(adresse: string): { cle: string; page?: number; haut?: number } | null {
  const m = /^#?\/?religion\/cours\/([a-z0-9-]{1,60})(?:\/(\d{1,4})(?:\/(\d{1,4}))?)?$/.exec(adresse);
  return m && { cle: m[1]!, ...(m[2] ? { page: Number(m[2]), haut: Math.min(1, Number(m[3] ?? 0) / 1000) } : {}) };
}

/** Ouvrage de « Ma bibliothèque » ouvert dans le lecteur, plein écran : « religion/bibliotheque/identifiant ». */
export const ouvrageOuvert = (adresse: string) => /^#?\/?religion\/bibliotheque\/([0-9a-f-]{36})$/.exec(adresse)?.[1] ?? null;

/** Session de révision, sans aucun menu : « religion/revisions/session/identifiant » pour répondre, « …/historique/identifiant/place » pour consulter. */
export function revisionOuverte(adresse: string) {
  const [, genre, id, place] = /^#?\/?religion\/revisions\/(session|historique)\/([0-9a-f-]{36})(?:\/(\d{1,4}))?$/.exec(adresse) ?? [];
  return id ? { id, consulter: genre === 'historique', place: place === undefined ? null : Number(place) } : null;
}
