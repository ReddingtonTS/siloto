import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Contexte } from '../src/api/base.ts';
import * as schema from '../src/api/schema.ts';

export const ORIGINE = 'https://siloto.test';

/** Base migrée une seule fois par fichier de tests, puis copiée : chaque test part d'une base neuve. */
const modele = (async () => {
  const pg = new PGlite();
  await migrate(drizzle(pg, { schema }), { migrationsFolder: 'drizzle' });
  return pg;
})();

export async function nouveauContexte() {
  const base = drizzle((await (await modele).clone()) as PGlite, { schema });
  const horloge = { le: new Date('2026-12-22T08:00:00Z') };
  const ctx: Contexte = {
    base, maintenant: () => horloge.le,
    config: { origine: ORIGINE, secretSession: 'secret-de-test-de-plus-de-32-caracteres', codeInstallation: 'installation-de-test' },
  };
  return { ctx, avancer: (jours: number) => { horloge.le = new Date(horloge.le.getTime() + jours * 86_400_000); } };
}
