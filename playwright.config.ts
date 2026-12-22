import { defineConfig } from '@playwright/test';

const port = 8790;
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'sans-compte.spec.ts',
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`, locale: 'fr-FR', timezoneId: 'Europe/Paris', trace: 'retain-on-failure', actionTimeout: 8_000,
    launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
  },
  webServer: {
    command: 'bash e2e/serveur.sh',
    url: `http://localhost:${port}/api/etat`,
    env: {
      PORT: String(port), ORIGINE: `http://localhost:${port}`, SERVIR_INTERFACE: 'oui', HOTE: 'localhost',
      SECRET_SESSION: 'secret-de-test-de-plus-de-32-caracteres', CODE_INSTALLATION: 'installation-de-test',
    },
  },
});
