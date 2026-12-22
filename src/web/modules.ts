import { SANS_COMPTE } from './etat.ts';
import type { NomIcone } from './icones.tsx';

export type Teinte = 'siloto' | 'salat' | 'religion' | 'finances' | 'sport' | 'corps' | 'famille' | 'projets' | 'objectifs' | 'calendrier' | 'documents' | 'idees' | 'bilans';
export interface Module { page: string; nom: string; icone: NomIcone; teinte: Teinte; groupe: '' | 'Au quotidien' | 'Vos proches et vos projets' | 'Garder et retrouver'; mot: string; second?: true }

/** `second` : regroupé sous « Plus » sur téléphone, toujours visible sur grand écran. L'ordre est celui du menu. */
export const MENU: Module[] = [
  { page: '', nom: 'Accueil', icone: 'accueil', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'salat', nom: 'Salat', icone: 'salat', teinte: 'salat', groupe: 'Au quotidien', mot: 'Horaires et suivi' },
  { page: 'noter', nom: 'Noter vite', icone: 'plus', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'sport', nom: 'Sport', icone: 'sport', teinte: 'sport', groupe: 'Au quotidien', mot: 'Sorties et entretien' },
  { page: 'religion', nom: 'Religion', icone: 'livre', teinte: 'religion', groupe: 'Au quotidien', mot: 'Lire, réciter, réviser', second: true },
  { page: 'calendrier', nom: 'Calendrier', icone: 'calendrier', teinte: 'calendrier', groupe: 'Au quotidien', mot: 'Toutes vos dates', second: true },
  { page: 'finances', nom: 'Finances', icone: 'finances', teinte: 'finances', groupe: 'Au quotidien', mot: 'Budget et épargne', second: true },
  { page: 'corps', nom: 'Corps', icone: 'corps', teinte: 'corps', groupe: 'Au quotidien', mot: 'Mesures et sommeil', second: true },
  { page: 'famille', nom: 'Famille', icone: 'famille', teinte: 'famille', groupe: 'Vos proches et vos projets', mot: 'Liens et foyer', second: true },
  { page: 'projets', nom: 'Projets', icone: 'projet', teinte: 'projets', groupe: 'Vos proches et vos projets', mot: 'Étape par étape', second: true },
  { page: 'objectifs', nom: 'Objectifs', icone: 'objectif', teinte: 'objectifs', groupe: 'Vos proches et vos projets', mot: 'Caps et habitudes', second: true },
  { page: 'idees', nom: 'Idées', icone: 'idee', teinte: 'idees', groupe: 'Vos proches et vos projets', mot: 'Vos notes rapides', second: true },
  // Le coffre-fort vit sur l'appareil : la version avec comptes n'envoie pas encore de fichiers.
  ...(SANS_COMPTE ? [{ page: 'documents', nom: 'Documents', icone: 'document', teinte: 'documents', groupe: 'Garder et retrouver', mot: 'Coffre-fort chiffré', second: true } as const] : []),
  { page: 'bilans', nom: 'Bilans', icone: 'bilan', teinte: 'bilans', groupe: 'Garder et retrouver', mot: 'Prendre du recul', second: true },
  { page: 'recherche', nom: 'Recherche', icone: 'recherche', teinte: 'siloto', groupe: 'Garder et retrouver', mot: 'Tout retrouver', second: true },
  { page: 'reglages', nom: 'Réglages', icone: 'reglages', teinte: 'siloto', groupe: 'Garder et retrouver', mot: 'Apparence et copies', second: true },
];

/** Teinte d'un module à partir de son adresse, par exemple « religion/coran ». */
export const moduleDe = (page: string) => MENU.find((m) => m.page === page.split('/')[0]) ?? MENU[0]!;
