import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { creerApplication } from './application.ts';
import { verifierConfig, type Base, type Contexte } from './base.ts';
import { entretenir } from './modules/synchro.ts';

/** Sert Siloto avec Node.js, sur la base et la configuration données. */
export function ecouter(base: Base, configuration: Contexte['config'], options: { port: number; hote: string; interfaceWeb: boolean }) {
  const app = new Hono();
  app.route('/', creerApplication({ base, config: verifierConfig(configuration), maintenant: () => new Date() }));

  if (options.interfaceWeb) {
    // Mêmes en-têtes que chez Cloudflare, lus dans le même fichier.
    const entetes = readFileSync('dist/_headers', 'utf8').split('\n').filter((l) => /^\s+\S+:/.test(l)).map((l) => {
      const i = l.indexOf(':');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as const;
    });
    app.use(async (c, suite) => {
      await suite();
      for (const [k, v] of entetes) if (k !== 'Cache-Control') c.header(k, v);
    });
    app.use('*', serveStatic({ root: './dist' }));
    app.get('*', serveStatic({ path: './dist/index.html' }));
  }

  const entretien = () => entretenir(base, new Date()).catch((e: Error) => console.error('Entretien', e.message));
  void entretien();
  setInterval(entretien, 86_400_000).unref();
  return serve({ fetch: app.fetch, port: options.port, hostname: options.hote }, (i) => console.log(`API Siloto : port ${i.port}`));
}
