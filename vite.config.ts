import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * « --mode sans-compte » : version sans compte ni serveur, où les données restent sur l'appareil.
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

export default defineConfig(({ mode }) => {
  const local = mode === 'sans-compte';
  const base = local ? '/siloto/' : '/';
  return {
    base,
    build: { outDir: local ? 'dist-local' : 'dist' },
    plugins: [
      react(),
      ...(local ? [politique()] : []),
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
          shortcuts: [{ name: 'Noter une idée', url: `${base}#/noter` }],
        },
        // L'API n'est jamais mise en cache : les données hors ligne vivent dans la base de l'appareil.
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: `${base}index.html`, navigateFallbackDenylist: [/^\/api\//], cleanupOutdatedCaches: true, importScripts: ['rappels-sw.js'] },
      }),
    ],
    server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8787' } },
  };
});
