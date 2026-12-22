import { z } from 'zod';
import { TYPES_FICHES, type Champs, type TypeFiche } from './types-fiches.ts';

export const OPERATIONS_PAR_ENVOI = 50;
export const JOURS_CORBEILLE = 30;

const nomChamp = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,40}$/);

export const schemaOperation = z.strictObject({
  opId: z.uuid(),
  ficheId: z.uuid(),
  type: z.enum(TYPES_FICHES),
  action: z.enum(['modifier', 'supprimer', 'restaurer']),
  champs: z.record(nomChamp, z.unknown()).default({}),
  /** Version de chaque champ connue par l'appareil au moment de la saisie. */
  base: z.record(nomChamp, z.number().int().nonnegative()).default({}),
});

export const schemaSynchro = z.strictObject({
  epoque: z.uuid().nullable(),
  curseur: z.number().int().nonnegative(),
  operations: z.array(schemaOperation).max(OPERATIONS_PAR_ENVOI),
});

export type Operation = z.infer<typeof schemaOperation>;
export type DemandeSynchro = z.infer<typeof schemaSynchro>;

export interface FicheServeur {
  id: string;
  type: TypeFiche;
  champs: Champs;
  versions: Record<string, number>;
  rev: number;
  supprimeLe: string | null;
  /** Vrai quand la fiche a quitté la corbeille : l'appareil doit l'oublier. */
  purgee: boolean;
}

export interface ConflitChamp {
  champ: string;
  valeurAppareil: unknown;
  valeurServeur: unknown;
}

export interface ResultatOperation {
  opId: string;
  statut: 'ok' | 'conflit' | 'refus';
  /** Nouvelle version des champs effectivement appliqués. */
  versions: Record<string, number>;
  conflits: ConflitChamp[];
  raison?: string;
}

export interface ReponseSynchro {
  epoque: string;
  /** L'appareil doit relire toutes les données (serveur restauré). */
  reinitialiser: boolean;
  curseur: number;
  suite: boolean;
  resultats: ResultatOperation[];
  fiches: FicheServeur[];
}
