import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { creerApplication } from './application.ts';
import { verifierConfig } from './base.ts';
import { entretenir } from './modules/synchro.ts';
import * as schema from './schema.ts';

interface Env { DATABASE_URL: string; ORIGINE: string; SECRET_SESSION: string; CODE_INSTALLATION: string }
interface Execution { waitUntil(p: Promise<unknown>): void }

/** Un client par requête : un Worker ne peut pas partager une connexion entre deux requêtes. */
async function avecBase<T>(env: Env, x: Execution, faire: (base: ReturnType<typeof ouvrir>) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 3 });
  try {
    return await faire(ouvrir(pool));
  } finally {
    x.waitUntil(pool.end());
  }
}
const ouvrir = (pool: pg.Pool) => drizzle(pool, { schema });

export default {
  fetch(requete: Request, env: Env, x: Execution) {
    const config = verifierConfig({ origine: env.ORIGINE, secretSession: env.SECRET_SESSION, codeInstallation: env.CODE_INSTALLATION });
    return avecBase(env, x, async (base) => creerApplication({ base, config, maintenant: () => new Date() }).fetch(requete));
  },
  scheduled(_: unknown, env: Env, x: Execution) {
    return avecBase(env, x, (base) => entretenir(base, new Date()));
  },
};
