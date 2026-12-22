import { SANS_COMPTE } from './etat.ts';
import type { NomIcone } from './icones.tsx';

export type Teinte = 'siloto' | 'salat' | 'religion' | 'finances' | 'sport' | 'corps' | 'famille' | 'projets' | 'objectifs' | 'calendrier' | 'documents' | 'idees' | 'bilans';
export interface Module { page: string; nom: string; icone: NomIcone; teinte: Teinte; groupe: '' | 'Pilotage' | 'Vie personnelle' | 'Ressources' | 'Organisation'; mot: string; second?: true }

/** `second` : regroupé sous « Plus » sur téléphone, toujours visible sur grand écran. L'ordre est celui du menu. */
export const MENU: Module[] = [
  { page: '', nom: 'Accueil', icone: 'accueil', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'salat', nom: 'Salat', icone: 'salat', teinte: 'salat', groupe: '', mot: 'Horaires et suivi' },
  { page: 'noter', nom: 'Noter vite', icone: 'plus', teinte: 'siloto', groupe: '', mot: '' },
  { page: 'bilans', nom: 'Bilans', icone: 'barres', teinte: 'bilans', groupe: 'Pilotage', mot: 'Prendre du recul', second: true },
  { page: 'objectifs', nom: 'Objectifs', icone: 'cible', teinte: 'objectifs', groupe: 'Pilotage', mot: 'Caps et habitudes', second: true },
  { page: 'projets', nom: 'Projets', icone: 'couches', teinte: 'projets', groupe: 'Pilotage', mot: 'Étape par étape', second: true },
  { page: 'famille', nom: 'Famille', icone: 'proches', teinte: 'famille', groupe: 'Vie personnelle', mot: 'Liens et foyer', second: true },
  { page: 'corps', nom: 'Corps', icone: 'corps', teinte: 'corps', groupe: 'Vie personnelle', mot: 'Mesures et sommeil', second: true },
  { page: 'sport', nom: 'Sport', icone: 'course', teinte: 'sport', groupe: 'Vie personnelle', mot: 'Sorties et entretien' },
  { page: 'religion', nom: 'Religion', icone: 'dome', teinte: 'religion', groupe: 'Ressources', mot: 'Lire, réciter, réviser', second: true },
  { page: 'finances', nom: 'Finances', icone: 'finances', teinte: 'finances', groupe: 'Ressources', mot: 'Budget et épargne', second: true },
  // Le coffre-fort vit sur l'appareil : la version avec comptes n'envoie pas encore de fichiers.
  ...(SANS_COMPTE ? [{ page: 'documents', nom: 'Documents', icone: 'papier', teinte: 'documents', groupe: 'Organisation', mot: 'Coffre-fort chiffré', second: true } as const] : []),
  { page: 'idees', nom: 'Idées', icone: 'idee', teinte: 'idees', groupe: 'Organisation', mot: 'Vos notes rapides', second: true },
  { page: 'calendrier', nom: 'Calendrier', icone: 'calendrier', teinte: 'calendrier', groupe: 'Organisation', mot: 'Toutes vos dates', second: true },
  { page: 'recherche', nom: 'Recherche', icone: 'recherche', teinte: 'siloto', groupe: 'Organisation', mot: 'Tout retrouver', second: true },
  { page: 'reglages', nom: 'Réglages', icone: 'roue', teinte: 'siloto', groupe: '', mot: 'Apparence et copies', second: true },
];

/** Teinte d'un module à partir de son adresse, par exemple « religion/coran ». */
export const moduleDe = (page: string) => MENU.find((m) => m.page === page.split('/')[0]) ?? MENU[0]!;
