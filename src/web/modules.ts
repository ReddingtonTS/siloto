import { SANS_COMPTE } from './etat.ts';
import type { NomIcone } from './icones.tsx';

export type Teinte = 'siloto' | 'salat' | 'religion' | 'finances' | 'sport' | 'corps' | 'famille' | 'projets' | 'objectifs' | 'calendrier' | 'documents' | 'idees' | 'bilans';
export interface Module { page: string; nom: string; icone: NomIcone; teinte: Teinte; groupe: '' | 'Pilotage' | 'Vie personnelle' | 'Ressources' | 'Organisation'; mot: string }

/** Le menu général : toujours visible sur grand écran, ouvert depuis l'en-tête ailleurs. */
export const MENU: Module[] = [
  { page: '', nom: 'Accueil', icone: 'accueil', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'salat', nom: 'Salat', icone: 'salat', teinte: 'salat', groupe: '', mot: 'Horaires et suivi' },
  { page: 'noter', nom: 'Noter vite', icone: 'plus', teinte: 'siloto', groupe: '', mot: 'Une idée au vol' },
  { page: 'ensemble', nom: "Vue d'ensemble", icone: 'menu', teinte: 'siloto', groupe: 'Pilotage', mot: 'Vos espaces réunis' },
  { page: 'bilans', nom: 'Bilans', icone: 'barres', teinte: 'bilans', groupe: 'Pilotage', mot: 'Prendre du recul' },
  { page: 'objectifs', nom: 'Objectifs', icone: 'cible', teinte: 'objectifs', groupe: 'Pilotage', mot: 'Caps et habitudes' },
  { page: 'projets', nom: 'Projets', icone: 'couches', teinte: 'projets', groupe: 'Pilotage', mot: 'Étape par étape' },
  { page: 'famille', nom: 'Famille', icone: 'proches', teinte: 'famille', groupe: 'Vie personnelle', mot: 'Liens et foyer' },
  { page: 'corps', nom: 'Corps', icone: 'corps', teinte: 'corps', groupe: 'Vie personnelle', mot: 'Mesures et sommeil' },
  { page: 'sport', nom: 'Sport', icone: 'course', teinte: 'sport', groupe: 'Vie personnelle', mot: 'Sorties et entretien' },
  { page: 'religion', nom: 'Religion', icone: 'dome', teinte: 'religion', groupe: 'Ressources', mot: 'Lire, réciter, réviser' },
  { page: 'finances', nom: 'Finances', icone: 'finances', teinte: 'finances', groupe: 'Ressources', mot: 'Budget et épargne' },
  // Le coffre-fort vit sur l'appareil : la version avec comptes n'envoie pas encore de fichiers.
  ...(SANS_COMPTE ? [{ page: 'documents', nom: 'Documents', icone: 'papier', teinte: 'documents', groupe: 'Organisation', mot: 'Coffre-fort chiffré' } as const] : []),
  { page: 'idees', nom: 'Idées', icone: 'idee', teinte: 'idees', groupe: 'Organisation', mot: 'Vos notes rapides' },
  { page: 'calendrier', nom: 'Planning', icone: 'calendrier', teinte: 'calendrier', groupe: 'Organisation', mot: 'Toutes vos dates' },
  { page: 'recherche', nom: 'Recherche', icone: 'recherche', teinte: 'siloto', groupe: 'Organisation', mot: 'Tout retrouver' },
  { page: 'reglages', nom: 'Réglages', icone: 'roue', teinte: 'siloto', groupe: '', mot: 'Apparence et copies' },
];

/** Barre du bas, sur téléphone et tablette. */
export const BARRE: [page: string, nom: string, icone: NomIcone][] = [['', 'Accueil', 'accueil'], ['calendrier', 'Planning', 'calendrier'], ['bilans', 'Bilans', 'barres'], ['religion/coran', 'Coran', 'livre'], ['reglages', 'Réglages', 'roue']];

/** Teinte d'un module à partir de son adresse, par exemple « religion/coran ». */
export const moduleDe = (page: string) => MENU.find((m) => m.page === page.split('/')[0]) ?? MENU[0]!;

/** Rubriques déplacées ou retirées : un ancien lien, un favori ou une page restée ouverte mène au bon endroit. */
const ANCIENNES: Record<string, string> = { 'religion/dons': 'finances/dons', 'religion/adhkar': 'religion/coran' };
export const adresseActuelle = (adresse: string) => ANCIENNES[adresse] ?? adresse;

/** Sourate ouverte dans l'espace de mémorisation, qui s'affiche sans aucun menu. 0 : aucune. */
export function sourateOuverte(adresse: string): number {
  const n = Number(/^#?\/?religion\/memorisation\/(\d{1,3})$/.exec(adresse)?.[1] ?? 0);
  return n <= 114 ? n : 0;
}
