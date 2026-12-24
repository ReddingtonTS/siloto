import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { entretenir, type BaseAcces, type Porte } from '../src/api/porte/acces.ts';
import { creerPorte, estPublic } from '../src/api/porte/application.ts';
import { empreinte, normaliserCode, nouveauCodeSecours } from '../src/api/crypto.ts';
import { ORIGINE } from './outils.ts';

/** La vraie base D1 de Cloudflare, sur cet ordinateur : aucun compte ni réseau. */
let hebergeur: Awaited<ReturnType<typeof getPlatformProxy<{ ACCES: BaseAcces }>>>;
let base: BaseAcces, app: ReturnType<typeof creerPorte>, porte: Porte, heure: number, remis: string[];

beforeAll(async () => {
  hebergeur = await getPlatformProxy<{ ACCES: BaseAcces }>({ configPath: 'wrangler.protegee.jsonc', persist: false });
  base = hebergeur.env.ACCES;
  const sql = readFileSync('porte/0001_acces.sql', 'utf8').replace(/^--.*$/gm, '');
  await base.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => base.prepare(s)));
});
afterAll(() => hebergeur.dispose());
beforeEach(async () => {
  await base.batch(['compte', 'cles', 'codes', 'sessions', 'defis', 'journal'].map((t) => base.prepare(`DELETE FROM ${t}`)));
  await base.prepare("INSERT INTO compte VALUES (1, 'Test', 'AAAA', 0)").run();
  heure = Date.parse('2026-12-24T08:00:00Z');
  remis = [];
  porte = { base, maintenant: () => new Date(heure), config: { origine: ORIGINE, secretSession: 'secret-de-test-de-plus-de-32-caracteres', codeInstallation: 'installation-de-test' } };
  app = creerPorte(porte, async (r) => { remis.push(new URL(r.url).pathname); return new Response('fichier', { headers: { 'content-type': 'text/plain' } }); });
});

const lire = (chemin: string, entetes: Record<string, string> = {}) => app.request(`${ORIGINE}${chemin}`, { headers: entetes });
const poster = (chemin: string, corps: unknown = {}, entetes: Record<string, string> = {}) => app.request(`${ORIGINE}/api${chemin}`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps) });
const code = async (r: Response) => ((await r.json()) as { code: string }).code;
const biscuit = (r: Response, nom: string) => r.headers.getSetCookie().find((x) => x.startsWith(`${nom}=`))?.split(';')[0];
async function ouvrir(appareil = 'Essai') {
  const c = nouveauCodeSecours();
  await base.prepare('INSERT INTO codes (empreinte) VALUES (?)').bind(await empreinte(normaliserCode(c))).run();
  const r = await poster('/secours', { code: c, appareil });
  expect(r.status).toBe(200);
  return { c, entete: r.headers.getSetCookie().find((x) => x.startsWith('__Host-siloto='))!, cookie: biscuit(r, '__Host-siloto')! };
}

describe('porte', () => {
  it('ne remet aucun fichier de l’application sans connexion', async () => {
    for (const c of ['/', '/index.html', '/sw.js', '/assets/index-abc.js', '/coran/mushaf-1441h/001.page', '/theme.js', '/_headers', '/connexion', '/connexion/../index.html', '/connexion/%2e%2e/index.html', '/connexion/..%2findex.html', '/connexion/assets/..%2f..%2findex.html', '//index.html', '/manifest.webmanifest/x']) {
      expect((await lire(c)).status, c).toBe(401);
      expect((await lire(c, { 'sec-fetch-mode': 'navigate' })).headers.get('location'), c).toBe('/connexion/');
    }
    expect(remis).toEqual([]);
  });

  it('refuse aussi les cookies inventés, périmés ou signés pour un autre usage', async () => {
    const defi = biscuit(await poster('/connexion/options'), '__Host-siloto-defi')!.split('=').slice(1).join('=');
    for (const cookie of ['__Host-siloto=faux', '__Host-siloto-passe=faux.faux', `__Host-siloto-passe=${defi}`]) expect((await lire('/', { cookie })).status).toBe(401);
    expect(remis).toEqual([]);
  });

  it('laisse voir seulement la page de connexion et les icônes', async () => {
    for (const c of ['/connexion/', '/connexion/assets/index-A_b-1.js', '/icone.svg', '/icone-192.png', '/manifest.webmanifest']) expect((await lire(c)).status, c).toBe(200);
    expect(estPublic('/icone-192.png/../sw.js')).toBe(false);
  });

  it('remet les fichiers une fois connecté, puis plus après déconnexion', async () => {
    const { cookie } = await ouvrir(), r = await lire('/', { cookie });
    expect([r.status, r.headers.get('cache-control')]).toEqual([200, 'private, no-cache']);
    const passe = biscuit(r, '__Host-siloto-passe')!;
    expect((await lire('/sw.js', { cookie: passe })).status).toBe(200);
    heure += 11 * 60_000;
    expect((await lire('/sw.js', { cookie: passe })).status).toBe(401);
    expect((await poster('/deconnexion', {}, { cookie })).status).toBe(200);
    expect((await lire('/', { cookie })).status).toBe(401);
  });

  it('n’a aucune adresse pour recevoir ou rendre des données', async () => {
    const { cookie } = await ouvrir();
    for (const c of ['/synchro', '/export']) expect((await poster(c, {}, { cookie })).status, c).toBe(404);
    expect((await app.request(`${ORIGINE}/`, { method: 'POST', headers: { cookie } })).status).toBe(404);
  });
});

describe('accès', () => {
  it('refuse toute action sans session, ou venue d’un autre site', async () => {
    for (const c of ['/codes', '/cles/options', '/cles', '/cles/supprimer', '/appareils/deconnecter', '/deconnexion']) expect((await poster(c)).status, c).toBe(401);
    expect((await lire('/api/securite')).status).toBe(401);
    const { cookie } = await ouvrir();
    expect((await poster('/deconnexion', {}, { cookie, origin: 'https://ailleurs.test' })).status).toBe(403);
    expect(await (await lire('/api/etat')).json()).toEqual({ installe: true, connecte: false });
  });

  it('protège le cookie, ne garde que des empreintes, et un code ne sert qu’une fois', async () => {
    const { c, entete, cookie } = await ouvrir();
    for (const x of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(entete).toContain(x);
    const { results } = await base.prepare('SELECT * FROM sessions').all();
    expect(JSON.stringify(results)).not.toContain(cookie.split('=')[1]);
    expect((await poster('/secours', { code: c, appareil: 'X' })).status).toBe(401);
  });

  it('déconnecte un appareil à distance, et une session finit après 90 jours sans usage', async () => {
    const a = await ouvrir('A'), b = await ouvrir('B');
    const s = (await (await lire('/api/securite', { cookie: a.cookie })).json()) as { appareils: { id: string; appareil: string; actuel: boolean }[]; journal: unknown[] };
    expect(s.appareils.find((x) => x.actuel)!.appareil).toBe('A');
    await poster('/appareils/deconnecter', { id: s.appareils.find((x) => !x.actuel)!.id }, { cookie: a.cookie });
    expect((await lire('/', { cookie: b.cookie })).status).toBe(401);
    heure += 91 * 86_400_000;
    expect((await lire('/', { cookie: a.cookie })).status).toBe(401);
    await entretenir(porte);
    expect((await base.prepare('SELECT * FROM sessions').all()).results).toEqual([]);
  });

  it('redemande une preuve d’identité et garde toujours une clé', async () => {
    const { cookie } = await ouvrir();
    await base.prepare("INSERT INTO cles VALUES ('k', 'x', 0, '[]', 'Clé', 0, NULL)").run();
    expect(await code(await poster('/cles/supprimer', { id: 'k' }, { cookie }))).toBe('derniere_cle');
    await base.prepare("INSERT INTO cles VALUES ('l', 'x', 0, '[]', 'Autre', 0, NULL)").run();
    const r = await Promise.all(['k', 'l'].map((id) => poster('/cles/supprimer', { id }, { cookie })));
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    heure += 11 * 60_000;
    for (const c of ['/codes', '/cles/options', '/cles/supprimer']) expect(await code(await poster(c, { id: 'k' }, { cookie })), c).toBe('preuve_requise');
  });

  it('interdit une seconde installation et un mauvais code', async () => {
    expect(await code(await poster('/installation/options', { code: 'installation-de-test', nom: 'X' }))).toBe('deja_installe');
    await base.prepare('DELETE FROM compte').run();
    expect(await code(await poster('/installation/options', { code: 'mauvais', nom: 'X' }))).toBe('code_invalide');
    expect((await poster('/installation/options', { code: 'installation-de-test', nom: 'X' })).status).toBe(200);
  });
});
