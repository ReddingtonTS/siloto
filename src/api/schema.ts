import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { ResultatOperation } from '../partage/protocole.ts';

const date = (nom: string) => timestamp(nom, { withTimezone: true, mode: 'date' });

/** Une seule ligne : Siloto n'a qu'un compte. */
export const compte = pgTable('compte', {
  id: integer('id').primaryKey(),
  nom: text('nom').notNull(),
  identifiantWebauthn: text('identifiant_webauthn').notNull(),
  creeLe: date('cree_le').notNull(),
});

export const clesAcces = pgTable('cles_acces', {
  id: text('id').primaryKey(),
  clePublique: text('cle_publique').notNull(),
  compteur: bigint('compteur', { mode: 'number' }).notNull(),
  transports: jsonb('transports').$type<string[]>().notNull(),
  nom: text('nom').notNull(),
  creeLe: date('cree_le').notNull(),
  utiliseeLe: date('utilisee_le'),
});

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey(),
  empreinte: text('empreinte').notNull().unique(),
  appareil: text('appareil').notNull(),
  creeLe: date('cree_le').notNull(),
  vueLe: date('vue_le').notNull(),
  /** Dernière preuve d'identité, exigée pour les opérations sensibles. */
  prouveeLe: date('prouvee_le').notNull(),
  expireLe: date('expire_le').notNull(),
});

export const codesSecours = pgTable('codes_secours', {
  empreinte: text('empreinte').primaryKey(),
  utiliseLe: date('utilise_le'),
});

export const defisUtilises = pgTable('defis_utilises', {
  empreinte: text('empreinte').primaryKey(),
  expireLe: date('expire_le').notNull(),
});

export const journal = pgTable('journal', {
  id: uuid('id').primaryKey(),
  action: text('action').notNull(),
  detail: text('detail'),
  le: date('le').notNull(),
}, (t) => [index('journal_le').on(t.le)]);

export const etatSynchro = pgTable('etat_synchro', {
  id: integer('id').primaryKey(),
  rev: bigint('rev', { mode: 'number' }).notNull(),
  /** Change après une restauration, pour que les appareils relisent tout. */
  epoque: uuid('epoque').notNull(),
});

export const fiches = pgTable('fiches', {
  id: uuid('id').primaryKey(),
  type: text('type').notNull(),
  champs: jsonb('champs').$type<Record<string, unknown>>().notNull(),
  versions: jsonb('versions').$type<Record<string, number>>().notNull(),
  rev: bigint('rev', { mode: 'number' }).notNull(),
  supprimeLe: date('supprime_le'),
  purgee: boolean('purgee').notNull().default(false),
}, (t) => [index('fiches_rev').on(t.rev), index('fiches_type').on(t.type)]);

export const operations = pgTable('operations', {
  opId: uuid('op_id').primaryKey(),
  resultat: jsonb('resultat').$type<ResultatOperation>().notNull(),
  le: date('le').notNull(),
}, (t) => [index('operations_le').on(t.le)]);
