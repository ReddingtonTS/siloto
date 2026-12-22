import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

/** Toute base PostgreSQL gérée par Drizzle : serveur distant, locale ou embarquée pour les tests. */
export type Base = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Transaction = Parameters<Parameters<Base['transaction']>[0]>[0];

export interface Contexte {
  base: Base;
  config: { origine: string; secretSession: string; codeInstallation: string };
  maintenant: () => Date;
}

export function verifierConfig(c: Contexte['config']): Contexte['config'] {
  if (!URL.canParse(c.origine)) throw new Error('ORIGINE doit être une adresse complète, par exemple https://siloto.exemple.workers.dev');
  if ((c.secretSession ?? '').length < 32) throw new Error('SECRET_SESSION doit contenir au moins 32 caractères');
  if ((c.codeInstallation ?? '').length < 16) throw new Error('CODE_INSTALLATION doit contenir au moins 16 caractères');
  return { ...c, origine: new URL(c.origine).origin };
}
