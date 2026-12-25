import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { entretenir, ESSAIS_MAX, reseau, type BaseAcces, type Porte } from '../src/api/porte/acces.ts';
import { creerPorte, estPublic } from '../src/api/porte/application.ts';
import { aleatoire, empreinte, normaliserCode, nouveauCodeSecours } from '../src/api/crypto.ts';
import { cleLogicielle, type Triche } from './cle-logicielle.ts';
import { ORIGINE } from './outils.ts';

/** La vraie base D1 de Cloudflare, sur cet ordinateur : aucun compte ni réseau. */
let hebergeur: Awaited<ReturnType<typeof getPlatformProxy<{ ACCES: BaseAcces }>>>;
let base: BaseAcces, app: ReturnType<typeof creerPorte>, porte: Porte, heure: number, remis: string[];

beforeAll(async () => {
  hebergeur = await getPlatformProxy<{ ACCES: BaseAcces }>({ configPath: 'wrangler.protegee.jsonc', persist: false });
  base = hebergeur.env.ACCES;
  const sql = readdirSync('porte').sort().map((f) => readFileSync(`porte/${f}`, 'utf8')).join('\n').replace(/^--.*$/gm, '');
  await base.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => base.prepare(s)));
});
afterAll(() => hebergeur.dispose());
beforeEach(async () => {
  await base.batch(['rappels', 'abonnements', 'morceaux', 'objets', 'trousseaux', 'motsdepasse', 'cles', 'codes', 'sessions', 'invitations', 'comptes', 'defis', 'tentatives', 'journal'].map((t) => base.prepare(`DELETE FROM ${t}`)));
  await base.prepare("INSERT INTO comptes VALUES (1, 'AAAA', 0)").run();
  heure = Date.parse('2026-12-24T08:00:00Z');
  remis = [];
  porte = { base, maintenant: () => new Date(heure), config: { origine: ORIGINE, secretSession: 'secret-de-test-de-plus-de-32-caracteres', codeInstallation: 'installation-de-test' } };
  app = creerPorte(porte, async (r) => { remis.push(new URL(r.url).pathname); return new Response('fichier', { headers: { 'content-type': 'text/plain' } }); });
});

const lire = (chemin: string, entetes: Record<string, string> = {}) => app.request(`${ORIGINE}${chemin}`, { headers: entetes });
const poster = (chemin: string, corps: unknown = {}, entetes: Record<string, string> = {}) => app.request(`${ORIGINE}/api${chemin}`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps) });
const code = async (r: Response) => ((await r.json()) as { code: string }).code;
const biscuit = (r: Response, nom: string) => r.headers.getSetCookie().find((x) => x.startsWith(`${nom}=`))?.split(';')[0];
/** Des codes comme l'appareil les envoie : une preuve et une enveloppe, jamais le code. */
const dixCodes = () => ({ codes: Array.from({ length: 10 }, () => ({ preuve: aleatoire(32), enveloppe: 'AAAA' })) });
const second = () => base.prepare("INSERT INTO comptes VALUES (2, 'BBBB', 0)").run();
const uneCle = (id: string, compte = 1) => base.prepare("INSERT INTO cles VALUES (?, ?, 'x', 0, '[]', ?, 0, NULL)").bind(id, compte, `Clé ${id}`).run();
async function ouvrir(appareil = 'Essai', compte = 1) {
  const c = nouveauCodeSecours();
  await base.prepare('INSERT INTO codes (empreinte, compte) VALUES (?, ?)').bind(await empreinte(normaliserCode(c)), compte).run();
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

  it('ne reçoit de données que chiffrées, et seulement d’un appareil connecté', async () => {
    const { cookie } = await ouvrir(), trousseau = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a01', envoi = (contenu: unknown) => ({ trousseau, curseur: 0, envois: [{ cle: 'A'.repeat(22), precedente: 0, contenu }] });
    for (const x of ['{"nom":"Salon"}', 'du texte lisible', { nom: 'Salon' }]) expect(await code(await poster('/synchro', envoi(x), { cookie })), JSON.stringify(x)).toBe('demande_invalide');
    for (const c of ['/synchro', '/trousseau', '/morceaux', '/morceaux/retirer', '/rappels', '/rappels/abonner', '/rappels/arreter', '/rappels/essai']) expect((await poster(c)).status, c).toBe(401);
    for (const c of ['/api/rappels', '/api/trousseau', '/api/morceaux/AAAAAAAAAAAAAAAAAAAAAA']) expect((await lire(c)).status, c).toBe(401);
    expect((await poster('/export', {}, { cookie })).status).toBe(404);
    expect((await app.request(`${ORIGINE}/`, { method: 'POST', headers: { origin: ORIGINE, cookie } })).status).toBe(404);
  });
});

describe('accès', () => {
  it('refuse toute action sans session, ou venue d’un autre site', async () => {
    for (const c of ['/codes', '/cles/options', '/cles', '/cles/supprimer', '/appareils/deconnecter', '/deconnexion', '/motdepasse', '/second/inviter', '/second/annuler', '/second/retirer']) expect((await poster(c)).status, c).toBe(401);
    expect((await lire('/api/securite')).status).toBe(401);
    const { cookie } = await ouvrir();
    expect((await poster('/deconnexion', {}, { cookie, origin: 'https://ailleurs.test' })).status).toBe(403);
    expect(await (await lire('/api/etat')).json()).toEqual({ installe: true, connecte: false, sel: expect.stringMatching(/^[0-9a-f]{32}$/) });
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

  it('reste connecté tant que Siloto sert au moins une fois tous les 90 jours', async () => {
    const { cookie } = await ouvrir('Téléphone');
    for (const jours of [1, 60, 60, 89, 89]) {
      heure += jours * 86_400_000;
      const r = await lire('/api/etat', { cookie }), entete = r.headers.getSetCookie().find((x) => x.startsWith('__Host-siloto='))!;
      expect((await r.json()) as unknown).toMatchObject({ connecte: true });
      expect(entete).toContain(`${cookie};`);
      for (const x of ['Max-Age=7776000', 'HttpOnly', 'Secure', 'SameSite=Strict']) expect(entete).toContain(x);
    }
    expect((await lire('/api/etat')).headers.getSetCookie()).toEqual([]);
    expect((await lire('/api/etat', { cookie: '__Host-siloto=faux' })).headers.getSetCookie()).toEqual([]);
  });

  it('redemande une preuve d’identité et garde toujours une clé', async () => {
    const { cookie } = await ouvrir();
    await uneCle('k');
    expect(await code(await poster('/cles/supprimer', { id: 'k' }, { cookie }))).toBe('derniere_cle');
    await uneCle('l');
    const r = await Promise.all(['k', 'l'].map((id) => poster('/cles/supprimer', { id }, { cookie })));
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    heure += 11 * 60_000;
    for (const c of ['/codes', '/cles/options', '/cles/supprimer']) expect(await code(await poster(c, { id: 'k' }, { cookie })), c).toBe('preuve_requise');
  });

  it('interdit une seconde installation et un mauvais code', async () => {
    expect(await code(await poster('/installation/options', { code: 'installation-de-test' }))).toBe('code_invalide');
    await base.prepare('DELETE FROM comptes').run();
    expect(await code(await poster('/installation/options', { code: 'mauvais' }))).toBe('code_invalide');
    expect((await poster('/installation/options', { code: 'installation-de-test' })).status).toBe(200);
  });
});

describe('tentatives répétées', () => {
  const essai = (ip: string, code = 'AAAAA-AAAAA-AAAAA-AAAAA') => poster('/secours', { code, appareil: 'X' }, { 'cf-connecting-ip': ip });

  it('bloque au dixième échec, même simultané et même avec le bon code, sans gêner une autre provenance', async () => {
    const r = await Promise.all(Array.from({ length: ESSAIS_MAX + 15 }, () => essai('203.0.113.7')));
    expect(r.filter((x) => x.status === 401)).toHaveLength(ESSAIS_MAX);
    expect(r.filter((x) => x.status === 429)).toHaveLength(15);
    const c = nouveauCodeSecours();
    await base.prepare('INSERT INTO codes (empreinte, compte) VALUES (?, 1)').bind(await empreinte(normaliserCode(c))).run();
    expect((await essai('203.0.113.7', c)).status).toBe(429);
    for (const [chemin, corps] of [['/installation/options', { code: 'x' }], ['/connexion', { appareil: 'X', reponse: { id: 'x', response: {} } }]] as const) expect((await poster(chemin, corps, { 'cf-connecting-ip': '203.0.113.7' })).status, chemin).toBe(429);
    expect((await essai('203.0.113.8')).status).toBe(401);
    heure += 16 * 60_000;
    expect((await essai('203.0.113.7', c)).status).toBe(200);
    const { results } = await base.prepare('SELECT * FROM tentatives').all();
    expect(JSON.stringify(results)).not.toContain('203.0');
    expect((await base.prepare("SELECT count(*) AS n FROM journal WHERE action = 'essais.bloques'").first<{ n: number }>())!.n).toBe(1);
  });

  it('un essai réussi remet à zéro, et un réseau IPv6 compte pour une seule provenance', async () => {
    for (let i = 0; i < ESSAIS_MAX - 1; i++) await essai('2001:db8:1:2::1');
    expect((await essai('2001:db8:1:2:ffff::9')).status).toBe(401);
    expect((await essai('2001:db8:1:2:aaaa::3')).status).toBe(429);
    expect((await essai('2001:db8:1:3::1')).status).toBe(401);
    expect([reseau('2001:0db8::1'), reseau('::1'), reseau('203.0.113.7')]).toEqual(['2001:db8:0:0', '0:0:0:0', '203.0.113.7']);
    const c = nouveauCodeSecours();
    await base.prepare('INSERT INTO codes (empreinte, compte) VALUES (?, 1)').bind(await empreinte(normaliserCode(c))).run();
    for (let i = 0; i < ESSAIS_MAX - 1; i++) await essai('198.51.100.1');
    expect((await essai('198.51.100.1', c)).status).toBe(200);
    expect((await essai('198.51.100.1')).status).toBe(401);
  });
});

describe('deux personnes au maximum', () => {
  it('le compte principal invite, une seule fois, pour deux jours au plus', async () => {
    const { cookie } = await ouvrir();
    const inviter = async () => ((await (await poster('/second/inviter', {}, { cookie })).json()) as { code: string }).code;
    const premier = await inviter(), code2 = await inviter();
    expect(await code(await poster('/installation/options', { code: premier }))).toBe('code_invalide');
    expect((await poster('/installation/options', { code: code2.toLowerCase() })).status).toBe(200);
    heure += 49 * 3_600_000;
    expect(await code(await poster('/installation/options', { code: code2 }))).toBe('code_invalide');
    expect(await code(await poster('/second/inviter', {}, { cookie }))).toBe('preuve_requise');
    const { cookie: frais } = await ouvrir();
    const code3 = ((await (await poster('/second/inviter', {}, { cookie: frais })).json()) as { code: string }).code;
    await poster('/second/annuler', {}, { cookie: frais });
    expect(await code(await poster('/installation/options', { code: code3 }))).toBe('code_invalide');
  });

  it('un troisième compte est impossible, même dans la base', async () => {
    await second();
    const { cookie } = await ouvrir();
    expect(await code(await poster('/second/inviter', {}, { cookie }))).toBe('complet');
    await expect(base.prepare("INSERT INTO comptes VALUES (3, 'C', 0)").run()).rejects.toThrow(/CHECK/);
  });

  it('chaque compte ne voit et ne touche que ses accès', async () => {
    await second();
    const a = await ouvrir('A', 1), b = await ouvrir('B', 2);
    await Promise.all([uneCle('a1', 1), uneCle('a2', 1), uneCle('b1', 2), uneCle('b2', 2)]);
    const vu = async (cookie: string) => (await (await lire('/api/securite', { cookie })).json()) as { cles: { id: string }[]; appareils: { id: string; appareil: string }[]; journal: { detail: string }[]; second?: unknown };
    const [sa, sb] = [await vu(a.cookie), await vu(b.cookie)];
    expect([sa.cles.map((k) => k.id).sort(), sb.cles.map((k) => k.id).sort()]).toEqual([['a1', 'a2'], ['b1', 'b2']]);
    expect([sa.appareils.map((x) => x.appareil), sb.appareils.map((x) => x.appareil)]).toEqual([['A'], ['B']]);
    expect([JSON.stringify(sa.journal).includes('"B"'), JSON.stringify(sb.journal).includes('"A"'), sb.second]).toEqual([false, false, undefined]);
    expect((await poster('/cles/supprimer', { id: 'a1' }, { cookie: b.cookie })).status).toBe(404);
    expect((await poster('/appareils/deconnecter', { id: sa.appareils[0]!.id }, { cookie: b.cookie })).status).toBe(404);
    await poster('/codes', dixCodes(), { cookie: b.cookie });
    expect((await base.prepare('SELECT count(*) AS n FROM codes WHERE compte = 1').first<{ n: number }>())!.n).toBe(1);
    for (const c of ['/second/inviter', '/second/annuler', '/second/retirer']) expect(await code(await poster(c, {}, { cookie: b.cookie })), c).toBe('reserve');
  });

  it('le retrait du second compte ferme tous ses accès et laisse le premier intact', async () => {
    await second();
    const a = await ouvrir('A', 1), b = await ouvrir('B', 2);
    await Promise.all([uneCle('a1', 1), uneCle('b1', 2)]);
    expect((await poster('/second/retirer', {}, { cookie: a.cookie })).status).toBe(200);
    expect((await lire('/', { cookie: b.cookie })).status).toBe(401);
    expect((await lire('/', { cookie: a.cookie })).status).toBe(200);
    expect((await base.prepare('SELECT id FROM cles').all()).results).toEqual([{ id: 'a1' }]);
  });

  it('supprimer une clé ferme les sessions qu’elle a ouvertes, sauf celle en cours', async () => {
    const a = await ouvrir('A'), perdu = await ouvrir('Perdu');
    await Promise.all([uneCle('a1'), uneCle('a2')]);
    await base.prepare("UPDATE sessions SET cle = 'a1' WHERE appareil = 'Perdu'").run();
    expect((await poster('/cles/supprimer', { id: 'a1' }, { cookie: a.cookie })).status).toBe(200);
    expect((await lire('/', { cookie: perdu.cookie })).status).toBe(401);
    expect((await lire('/', { cookie: a.cookie })).status).toBe(200);
  });
});

describe('clé d’accès : la preuve est vérifiée en ligne', () => {
  const DEFI = '__Host-siloto-defi';
  async function defier(chemin: string, corps: unknown = {}, cookie = '') {
    const r = await poster(chemin, corps, { cookie });
    expect(r.status, chemin).toBe(200);
    return { defi: ((await r.json()) as { challenge: string }).challenge, cookie: biscuit(r, DEFI)! };
  }
  async function installer(c: string, nom: string) {
    const k = cleLogicielle(ORIGINE), d = await defier('/installation/options', { code: c });
    const r = await poster('/installation', { code: c, appareil: nom, reponse: k.creer(d.defi) }, { cookie: d.cookie });
    expect(r.status).toBe(200);
    return { k, cookie: biscuit(r, '__Host-siloto')!, codes: ((await r.json()) as { codes: string[] }).codes };
  }
  async function prouver(k: ReturnType<typeof cleLogicielle>, triche: Triche = {}, session = '') {
    const d = await defier('/connexion/options');
    const corps = { appareil: 'X', reponse: k.prouver(d.defi, triche) };
    return { r: await poster('/connexion', corps, { cookie: [d.cookie, session].filter(Boolean).join('; ') }), corps, cookie: d.cookie };
  }
  async function duo() {
    await base.prepare('DELETE FROM comptes').run();
    const un = await installer('installation-de-test', 'Un');
    const c = ((await (await poster('/second/inviter', {}, { cookie: un.cookie })).json()) as { code: string }).code;
    return { un, deux: await installer(c, 'Deux'), invitation: c };
  }

  it('accepte une preuve juste, une seule fois', async () => {
    const { un } = await duo(), { r, corps, cookie } = await prouver(un.k);
    expect(r.status).toBe(200);
    expect(await code(await poster('/connexion', corps, { cookie }))).toBe('defi_expire');
  });

  it('refuse un autre site, une personne non vérifiée, un autre défi, une demande périmée et une clé inconnue', async () => {
    const { un } = await duo();
    for (const t of [{ origine: 'https://sil0to.test' }, { site: 'sil0to.test' }, { personneVerifiee: false }, { defi: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }]) expect(await code((await prouver(un.k, t)).r), JSON.stringify(t)).toBe('cle_refusee');
    expect(await code((await prouver(cleLogicielle(ORIGINE))).r)).toBe('cle_refusee');
    const d = await defier('/connexion/options'), reponse = un.k.prouver(d.defi);
    heure += 6 * 60_000;
    expect(await code(await poster('/connexion', { appareil: 'X', reponse }, { cookie: d.cookie }))).toBe('defi_expire');
    // Une signature abîmée, même d'un seul octet.
    const e = await defier('/connexion/options'), p = un.k.prouver(e.defi);
    p.response.signature = p.response.signature.slice(0, -6) + (p.response.signature.endsWith('AAAAAA') ? 'BBBBBB' : 'AAAAAA');
    expect(await code(await poster('/connexion', { appareil: 'X', reponse: p }, { cookie: e.cookie }))).toBe('cle_refusee');
  });

  it('refuse aussi à la création une clé sans vérification de la personne, et une invitation déjà utilisée', async () => {
    const { invitation, un } = await duo();
    expect(await code(await poster('/installation/options', { code: invitation }))).toBe('code_invalide');
    const d = await defier('/cles/options', {}, un.cookie), k = cleLogicielle(ORIGINE);
    expect(await code(await poster('/cles', { nom: 'K', reponse: k.creer(d.defi, { personneVerifiee: false }) }, { cookie: `${un.cookie}; ${d.cookie}` }))).toBe('cle_refusee');
    expect((await poster('/cles', { nom: 'K', reponse: k.creer(d.defi) }, { cookie: `${un.cookie}; ${d.cookie}` })).status).toBe(200);
  });

  it('deux acceptations simultanées de la même invitation ne créent qu’un compte', async () => {
    await base.prepare('DELETE FROM comptes').run();
    const un = await installer('installation-de-test', 'Un'), c = ((await (await poster('/second/inviter', {}, { cookie: un.cookie })).json()) as { code: string }).code;
    const envois = await Promise.all(['A', 'B', 'C'].map(async (nom) => { const d = await defier('/installation/options', { code: c }); return () => poster('/installation', { code: c, appareil: nom, reponse: cleLogicielle(ORIGINE).creer(d.defi) }, { cookie: d.cookie }); }));
    const r = await Promise.all(envois.map((f) => f()));
    expect(r.filter((x) => x.status === 200)).toHaveLength(1);
    expect((await base.prepare('SELECT count(*) AS n FROM comptes').first<{ n: number }>())!.n).toBe(2);
    expect((await base.prepare('SELECT count(*) AS n FROM cles').first<{ n: number }>())!.n).toBe(2);
  });

  it('la clé de l’un ne confirme pas l’identité de l’autre, et chacun retrouve son compte', async () => {
    const { un, deux } = await duo();
    heure += 11 * 60_000;
    expect(await code(await poster('/codes', {}, { cookie: un.cookie }))).toBe('preuve_requise');
    expect(await code((await prouver(deux.k, {}, un.cookie)).r)).toBe('autre_compte');
    expect(await code(await poster('/codes', {}, { cookie: un.cookie }))).toBe('preuve_requise');
    expect((await prouver(un.k, {}, un.cookie)).r.status).toBe(200);
    expect((await poster('/codes', dixCodes(), { cookie: un.cookie })).status).toBe(200);
    const compte = async (cookie: string) => ((await (await lire('/api/etat', { cookie })).json()) as { compte: string }).compte, sien = await compte(deux.cookie);
    expect(sien).not.toBe(await compte(un.cookie));
    expect(await compte(biscuit((await prouver(deux.k)).r, '__Host-siloto')!)).toBe(sien);
    expect(await compte(biscuit(await poster('/secours', { code: deux.codes[0], appareil: 'X' }), '__Host-siloto')!)).toBe(sien);
  });

  it('mot de passe : crée le compte, reconnecte, se change, et seule son empreinte est gardée', async () => {
    await base.prepare('DELETE FROM comptes').run();
    const A = 'A'.repeat(43), B = 'B'.repeat(43), C = 'C'.repeat(43), creer = (code: string, preuve: string) => poster('/motdepasse/installation', { code, preuve, appareil: 'Essai' });
    const entrer = (preuve: string, cookie = '') => poster('/motdepasse/connexion', { preuve, appareil: 'Essai' }, { cookie });
    expect(await code(await creer('mauvais', A))).toBe('code_invalide');
    expect(await code(await creer('installation-de-test', 'un mot de passe en clair'))).toBe('demande_invalide');
    const r = await creer('installation-de-test', A), cookie = biscuit(r, '__Host-siloto')!;
    expect(r.status).toBe(200);
    expect(await code(await creer('installation-de-test', B))).toBe('code_invalide');
    expect(JSON.stringify((await base.prepare('SELECT * FROM motsdepasse').all()).results)).not.toContain(A);
    expect(await code(await entrer(B))).toBe('mot_de_passe_invalide');
    expect((await lire('/', { cookie: biscuit(await entrer(A), '__Host-siloto')! })).status).toBe(200);
    // Changer demande une preuve récente, que le mot de passe actuel donne.
    heure += 11 * 60_000;
    expect(await code(await poster('/motdepasse', { preuve: B }, { cookie }))).toBe('preuve_requise');
    expect(await code(await entrer(B, cookie))).toBe('mot_de_passe_invalide');
    expect((await entrer(A, cookie)).status).toBe(200);
    expect((await poster('/motdepasse', { preuve: B }, { cookie })).status).toBe(200);
    expect([(await entrer(A)).status, (await entrer(B)).status]).toEqual([401, 200]);
    // Le second compte ne peut pas prendre le même, et n'ouvre jamais le premier.
    const { code: invitation } = (await (await poster('/second/inviter', {}, { cookie })).json()) as { code: string };
    expect(await code(await creer(invitation, B))).toBe('mot_de_passe_refuse');
    const autre = biscuit(await creer(invitation, C), '__Host-siloto')!;
    expect(await code(await entrer(B, autre))).toBe('mot_de_passe_invalide');
    expect((await poster('/second/retirer', {}, { cookie })).status).toBe(200);
    expect((await entrer(C)).status).toBe(401);
  });

  it('un compte ancien pose son premier mot de passe avec sa seule session, puis peut se passer de clé', async () => {
    const { cookie } = await ouvrir();
    await uneCle('k');
    heure += 5 * 86_400_000;
    expect((await (await lire('/api/etat', { cookie })).json()) as unknown).toMatchObject({ connecte: true, motDePasse: false });
    expect((await poster('/motdepasse', { preuve: 'A'.repeat(43) }, { cookie })).status).toBe(200);
    expect((await (await lire('/api/etat', { cookie })).json()) as unknown).toMatchObject({ motDePasse: true });
    expect(await code(await poster('/motdepasse', { preuve: 'B'.repeat(43) }, { cookie }))).toBe('preuve_requise');
    await poster('/motdepasse/connexion', { preuve: 'A'.repeat(43), appareil: 'X' }, { cookie });
    expect((await poster('/cles/supprimer', { id: 'k' }, { cookie })).status).toBe(200);
  });

  it('bloque les mots de passe essayés à répétition', async () => {
    const statuts: number[] = [];
    for (let i = 0; i <= ESSAIS_MAX; i++) statuts.push((await poster('/motdepasse/connexion', { preuve: 'Z'.repeat(43), appareil: 'X' })).status);
    expect(statuts).toEqual([...Array<number>(ESSAIS_MAX).fill(401), 429]);
  });

  it('ne demande, ne garde et ne nomme jamais la personne', async () => {
    await base.prepare('DELETE FROM comptes').run();
    expect(await code(await poster('/installation/options', { code: 'installation-de-test', nom: 'Camille' }))).toBe('demande_invalide');
    const r = await poster('/installation/options', { code: 'installation-de-test' });
    expect(((await r.json()) as { user: { name: string } }).user.name).toBe('Siloto, compte principal');
    const { results } = await base.prepare("SELECT m.name AS t, group_concat(c.name) AS c FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND m.name NOT LIKE '\\_%' ESCAPE '\\' AND m.name NOT LIKE 'sqlite%' GROUP BY m.name ORDER BY m.name").all<{ t: string; c: string }>();
    // Toute colonne ajoutée fait échouer cet essai : elle doit être justifiée ici et dans docs/securite.md.
    expect(Object.fromEntries(results.map((x) => [x.t, x.c]))).toEqual({
      // Rappels Siloto fermé : une heure et un texte chiffré, et où prévenir l'appareil.
      abonnements: 'session,compte,adresse,cle,secret,sauf', rappels: 'compte,cle,groupe,quand,contenu', signature: 'id,publique,privee',
      morceaux: 'compte,cle,taille,contenu', objets: 'compte,cle,rev,precedente,contenu', trousseaux: 'compte,id,enveloppe,modifieLe,rev',
      cles: 'id,compte,clePublique,compteur,transports,nom,creeLe,utiliseeLe', codes: 'empreinte,compte,utiliseLe,enveloppe', comptes: 'id,identifiant,creeLe', defis: 'empreinte,expireLe',
      invitations: 'id,empreinte,expireLe', journal: 'id,compte,action,detail,le', motsdepasse: 'compte,empreinte,modifieLe', sel: 'id,valeur', sessions: 'id,compte,cle,empreinte,appareil,creeLe,vueLe,prouveeLe,expireLe', tentatives: 'provenance,nombre,finLe',
    });
  });
});
