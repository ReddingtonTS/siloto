import { defineConfig } from '@playwright/test';

const adresse = 'http://localhost:8791/siloto/';
/** Version sans compte : aucun serveur, seulement les fichiers construits (« npm run build:sans-compte » avant). */
export default defineConfig({
  testDir: 'e2e',
  testIgnore: ['parcours.spec.ts', 'protegee.spec.ts'],
  fullyParallel: true,
  workers: 2,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: adresse, locale: 'fr-FR', timezoneId: 'Europe/Paris', trace: 'retain-on-failure', actionTimeout: 8_000,
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  webServer: { command: 'npx vite preview --mode sans-compte --port 8791 --strictPort', url: adresse },
});
