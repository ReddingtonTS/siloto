import { beforeEach, describe, expect, it } from 'vitest';
import { creerApplication } from '../src/api/application.ts';
import { verifierConfig } from '../src/api/base.ts';
import { empreinte, lireSigne, normaliserCode, nouveauCodeSecours, signer } from '../src/api/crypto.ts';
import { clesAcces, codesSecours, compte, sessions } from '../src/api/schema.ts';
import { nouveauContexte, ORIGINE } from './outils.ts';

let s: Awaited<ReturnType<typeof nouveauContexte>>;
let app: ReturnType<typeof creerApplication>;
const poster = (chemin: string, corps: unknown = {}, entetes: Record<string, string> = {}) =>
  app.request(`/api${chemin}`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps) });
const code = async (r: Response) => ((await r.json()) as { code: string }).code;

async function ouvrir(appareil = 'Essai') {
  const c = nouveauCodeSecours();
  await s.ctx.base.insert(codesSecours).values({ empreinte: await empreinte(normaliserCode(c)) });
  const r = await poster('/secours', { code: c, appareil });
  expect(r.status).toBe(200);
  const biscuit = r.headers.getSetCookie().find((x) => x.startsWith('__Host-siloto='))!;
  return { c, biscuit, cookie: biscuit.split(';')[0]! };
}

beforeEach(async () => {
  s = await nouveauContexte();
  await s.ctx.base.insert(compte).values({ id: 1, nom: 'Test', identifiantWebauthn: 'AAAA', creeLe: s.ctx.maintenant() });
  app = creerApplication(s.ctx);
});

describe('accès', () => {
  it('refuse toute donnée sans session', async () => {
    for (const p of ['/synchro', '/export', '/codes', '/cles/options', '/cles', '/cles/supprimer', '/appareils/deconnecter', '/deconnexion']) expect((await poster(p)).status, p).toBe(401);
    expect((await app.request('/api/securite')).status).toBe(401);
    expect(await (await app.request('/api/etat')).json()).toEqual({ installe: true, connecte: false });
  });

  it('refuse une demande venue d’un autre site, même avec une session', async () => {
    const { cookie } = await ouvrir();
    const corps = { epoque: null, curseur: 0, operations: [] };
    expect((await poster('/synchro', corps, { cookie })).status).toBe(200);
    expect((await poster('/synchro', corps, { cookie, origin: 'https://ailleurs.test' })).status).toBe(403);
    expect((await app.request('/api/synchro', { method: 'POST', headers: { cookie }, body: '{}' })).status).toBe(403);
  });

  it('protège le cookie de session et ne garde que son empreinte', async () => {
    const { biscuit, cookie } = await ouvrir();
    for (const a of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(biscuit).toContain(a);
    expect(JSON.stringify(await s.ctx.base.select().from(sessions))).not.toContain(cookie.split('=')[1]);
  });

  it('accepte un code de secours une seule fois', async () => {
    const { c } = await ouvrir();
    expect((await poster('/secours', { code: c, appareil: 'Autre' })).status).toBe(401);
    expect((await poster('/secours', { code: 'AAAAA-AAAAA-AAAAA-AAAAA', appareil: 'Autre' })).status).toBe(401);
  });

  it('ferme une session expirée ou déconnectée à distance', async () => {
    const a = await ouvrir('A'), b = await ouvrir('B');
    const { appareils } = (await (await app.request('/api/securite', { headers: { cookie: a.cookie } })).json()) as { appareils: { id: string; actuel: boolean }[] };
    await poster('/appareils/deconnecter', { id: appareils.find((x) => !x.actuel)!.id }, { cookie: a.cookie });
    expect((await app.request('/api/securite', { headers: { cookie: b.cookie } })).status).toBe(401);
    s.avancer(91);
    expect((await app.request('/api/securite', { headers: { cookie: a.cookie } })).status).toBe(401);
  });

  it('redemande une preuve d’identité pour les actions sensibles', async () => {
    const { cookie } = await ouvrir();
    expect((await poster('/export', { format: 'json' }, { cookie })).status).toBe(200);
    s.avancer(11 / 1440);
    for (const p of ['/export', '/codes', '/cles/options', '/cles/supprimer']) expect(await code(await poster(p, { format: 'json' }, { cookie })), p).toBe('preuve_requise');
  });

  it('ne supprime jamais la dernière clé d’accès', async () => {
    const { cookie } = await ouvrir();
    await s.ctx.base.insert(clesAcces).values({ id: 'k', clePublique: 'x', compteur: 0, transports: [], nom: 'Clé', creeLe: s.ctx.maintenant() });
    expect(await code(await poster('/cles/supprimer', { id: 'k' }, { cookie }))).toBe('derniere_cle');
  });

  it('interdit une seconde installation et un mauvais code', async () => {
    expect(await code(await poster('/installation/options', { code: 'installation-de-test', nom: 'X' }))).toBe('deja_installe');
    await s.ctx.base.delete(compte);
    expect(await code(await poster('/installation/options', { code: 'mauvais', nom: 'X' }))).toBe('code_invalide');
    expect((await poster('/installation/options', { code: 'installation-de-test', nom: 'X' })).status).toBe(200);
  });
});

describe('export', () => {
  it('contient toutes les fiches, sans secret, et neutralise les formules', async () => {
    const { cookie } = await ouvrir();
    const operations = [{ opId: crypto.randomUUID(), ficheId: crypto.randomUUID(), type: 'idee', action: 'modifier', base: {}, champs: { texte: '=1+1;"é"', creeLe: '2026-12-22T08:00:00Z' } }];
    await poster('/synchro', { epoque: null, curseur: 0, operations }, { cookie });
    const json = await (await poster('/export', { format: 'json' }, { cookie })).text();
    expect(JSON.parse(json).fiches).toMatchObject([{ texte: '=1+1;"é"', dansLaCorbeille: false }]);
    expect(json).not.toMatch(/empreinte|clePublique|identifiantWebauthn/);
    expect(await (await poster('/export', { format: 'csv', type: 'idee' }, { cookie })).text()).toContain(`"'=1+1;""é"""`);
  });
});

describe('secrets', () => {
  it('refuse un jeton modifié ou signé avec un autre secret', async () => {
    const j = await signer('a'.repeat(32), { x: 1 });
    expect(await lireSigne('a'.repeat(32), j)).toEqual({ x: 1 });
    expect(await lireSigne('b'.repeat(32), j)).toBeNull();
    expect(await lireSigne('a'.repeat(32), `X${j}`)).toBeNull();
  });
  it('refuse de démarrer avec une configuration faible', () => {
    expect(() => verifierConfig({ origine: ORIGINE, secretSession: 'court', codeInstallation: 'x'.repeat(20) })).toThrow('SECRET_SESSION');
    expect(() => verifierConfig({ origine: ORIGINE, secretSession: 'x'.repeat(32), codeInstallation: '' })).toThrow('CODE_INSTALLATION');
  });
});
