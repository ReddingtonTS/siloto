import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { ecouter } from '../src/api/ecouter.ts';
import * as schema from '../src/api/schema.ts';

/** Développement en une commande : base PostgreSQL embarquée dans .donnees, API et interface. */
mkdirSync('.donnees', { recursive: true });
const fichier = '.donnees/config.json';
if (!existsSync(fichier)) writeFileSync(fichier, JSON.stringify({ secretSession: randomBytes(32).toString('base64'), codeInstallation: randomBytes(12).toString('hex') }), { mode: 0o600 });
const secrets = JSON.parse(readFileSync(fichier, 'utf8')) as { secretSession: string; codeInstallation: string };

const base = drizzle(new PGlite('.donnees/base'), { schema });
await migrate(base, { migrationsFolder: 'drizzle' });
ecouter(base, { origine: 'http://localhost:5173', ...secrets }, { port: 8787, hote: '127.0.0.1', interfaceWeb: false });
await (await createServer()).listen();
console.log(`Siloto : http://localhost:5173\nCode d'installation local : ${secrets.codeInstallation}`);
