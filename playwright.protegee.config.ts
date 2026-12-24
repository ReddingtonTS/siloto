import { defineConfig } from '@playwright/test';

const port = 8792;
/** Version protégée : la porte, la connexion et le verrou de l'appareil (« npm run build:protegee » avant). */
export default defineConfig({
  testDir: 'e2e',
  testMatch: 'protegee.spec.ts',
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`, locale: 'fr-FR', timezoneId: 'Europe/Paris', trace: 'retain-on-failure', actionTimeout: 8_000,
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  webServer: {
    command: 'bash e2e/porte.sh',
    url: `http://localhost:${port}/api/etat`,
    timeout: 90_000,
    env: { PORT: String(port), ORIGINE: `http://localhost:${port}`, SECRET_SESSION: 'secret-de-test-de-plus-de-32-caracteres', CODE_INSTALLATION: 'installation-de-test' },
  },
});
