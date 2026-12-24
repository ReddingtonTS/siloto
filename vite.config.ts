import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * « --mode sans-compte » : version sans compte ni serveur, où les données restent sur l'appareil.
 * « --mode protegee » : la même, derrière une connexion, avec les données chiffrées sur l'appareil.
 * GitHub Pages ne permet pas de choisir les en-têtes : la politique de contenu est donc écrite dans la page.
 */
const politique = (): Plugin => ({
  name: 'politique-de-contenu',
  apply: 'build',
  transformIndexHtml: () => {
    const csp = /Content-Security-Policy: (.*)/.exec(readFileSync('public/_headers', 'utf8'))![1]!.replace(/; frame-ancestors [^;]*/, '');
    return [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ];
  },
});

/**
 * Décodeurs d'images de pdf.js, en JavaScript : la politique de contenu n'autorise pas WebAssembly.
 * pdf.js les demande par leur nom, seulement pour un livre numérisé en JBIG2 ou en JPEG 2000. Ils sont gardés hors ligne avec le reste.
 */
const decodeurs = (base: string): Plugin => {
  const lire = (n: string) => readFileSync(`node_modules/pdfjs-dist/wasm/${n}_nowasm_fallback.js`, 'utf8');
  return {
    name: 'decodeurs-pdf',
    generateBundle() { for (const n of ['jbig2', 'openjpeg']) this.emitFile({ type: 'asset', fileName: `pdfjs/${n}_nowasm_fallback.js`, source: lire(n) }); },
    configureServer(s) { s.middlewares.use(`${base}pdfjs/`, (q, r, suite) => { const n = /^\/(jbig2|openjpeg)_nowasm_fallback\.js/.exec(q.url ?? '')?.[1]; if (!n) return suite(); r.setHeader('Content-Type', 'text/javascript'); r.end(lire(n)); }); },
  };
};

/** Relais de la clé pendant un rafraîchissement : seulement dans la version protégée. */
const relais = (): Plugin => ({ name: 'relais-verrou', generateBundle() { this.emitFile({ type: 'asset', fileName: 'verrou-sw.js', source: readFileSync('src/web/verrou/relais-sw.js', 'utf8') }); } });

export default defineConfig(({ mode }): UserConfig => {
  // Page de connexion de la version protégée, construite à part : c'est la seule que voit une personne non connectée.
  if (mode === 'connexion') return { root: 'src/web/connexion', base: '/connexion/', publicDir: false, build: { outDir: '../../../dist-protegee/connexion', emptyOutDir: true }, plugins: [react()] };
  const protegee = mode === 'protegee', pages = mode === 'sans-compte', local = pages || protegee;
  const base = pages ? '/siloto/' : '/';
  return {
    base,
    build: { outDir: protegee ? 'dist-protegee' : pages ? 'dist-local' : 'dist' },
    plugins: [
      react(),
      ...(pages ? [politique()] : []), ...(local ? [decodeurs(base)] : []), ...(protegee ? [relais()] : []),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        manifest: {
          name: 'Siloto', short_name: 'Siloto', description: 'Votre espace numérique personnel', lang: 'fr', start_url: base, scope: base, display: 'standalone',
          background_color: '#1a4337', theme_color: '#1a4337',
          icons: [
            { src: `${base}icone-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${base}icone-512.png`, sizes: '512x512', type: 'image/png' },
            { src: `${base}icone-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        // L'API n'est jamais mise en cache : les données hors ligne vivent dans la base de l'appareil.
        workbox: { globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'], navigateFallback: `${base}index.html`, navigateFallbackDenylist: [/^\/(api|connexion)\//], cleanupOutdatedCaches: true,
          // Sans cela, une mise à jour attendrait que toutes les fenêtres de Siloto soient fermées.
          ...(protegee ? { skipWaiting: true, clientsClaim: true } : {}), importScripts: ['rappels-sw.js', ...(protegee ? ['verrou-sw.js'] : [])] },
      }),
    ],
    server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8787' } },
  };
});
