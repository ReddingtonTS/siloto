import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { ecouter } from './ecouter.ts';
import * as schema from './schema.ts';

/** Siloto sur un serveur Node.js ordinaire : tests, ou départ de Cloudflare. */
const env = process.env;
if (!env.DATABASE_URL) throw new Error('DATABASE_URL est requis');
ecouter(
  drizzle(new pg.Pool({ connectionString: env.DATABASE_URL, max: 5 }), { schema }),
  { origine: env.ORIGINE ?? '', secretSession: env.SECRET_SESSION ?? '', codeInstallation: env.CODE_INSTALLATION ?? '' },
  { port: Number(env.PORT ?? 8787), hote: env.HOTE ?? '127.0.0.1', interfaceWeb: env.SERVIR_INTERFACE === 'oui' },
);
