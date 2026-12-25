import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { entretenir, type BaseAcces, type Porte } from '../src/api/porte/acces.ts';
import { creerPorte } from '../src/api/porte/application.ts';
import { adresseAcceptee, chiffrerPour } from '../src/api/porte/pousser.ts';
import { envoyerRappels } from '../src/api/porte/rappels.ts';
import { aleatoire, base64url, depuisBase64url } from '../src/api/crypto.ts';
import { ID_REGLAGE_JEUNE } from '../src/partage/jeunes.ts';
import { prevoir } from '../src/partage/rappels.ts';
import type { Evenement, RappelJeune, ReglageJeune, Suivi } from '../src/partage/types-fiches.ts';
import { cleDesRappels, fermerRappel, nouvelleCle } from '../src/web/compte/trousseau.ts';
import { ORIGINE } from './outils.ts';

const enc = new TextEncoder(), dec = new TextDecoder(), P256 = { name: 'ECDH', namedCurve: 'P-256' };

describe('calcul des rappels à venir', () => {
  const creeLe = '2026-12-01T08:00:00.000Z', ID = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0001', ici = new Date('2026-12-24T10:00:00');
  const e = (x: Partial<Evenement>): { id: string; champs: Evenement } => ({ id: ID, champs: { titre: 'Repas', jour: '2026-12-24', genre: 'famille', repetition: 'jamais', creeLe, ...x } });
  const calculer = (evenements: ReturnType<typeof e>[], plus: { suivis?: { id: string; champs: Suivi }[]; jeune?: ReglageJeune; ponctuels?: RappelJeune[] } = {}) => prevoir({ evenements, suivis: [], ponctuels: [], ...plus }, ici);
  const heure = (t: number) => new Date(t).toLocaleString('sv').slice(0, 16);

  it('prévoit l’heure choisie, avec un texte juste au moment où il s’affiche', () => {
    expect(calculer([e({ heure: '18:30', rappelMinutes: 60 })]).map((r) => [heure(r.quand), r.texte, r.groupe, r.adresse])).toEqual([['2026-12-24 17:30', 'Repas, aujourd’hui à 18 h 30', 'famille', 'famille']]);
    expect(calculer([e({ jour: '2026-12-30', rappelMinutes: 1440, genre: 'personnel' })]).map((r) => [heure(r.quand), r.texte, r.groupe, r.adresse])).toEqual([['2026-12-29 09:00', 'Repas, demain', 'planning', 'calendrier']]);
  });
  it('ne prévoit rien sans rappel choisi, en pause, déjà fait, ou dont l’heure est passée', () => {
    expect(calculer([e({ heure: '18:30' }), e({ heure: '18:30', rappelMinutes: 0, pause: true }), e({ heure: '09:30', rappelMinutes: 0 })])).toEqual([]);
    expect(calculer([e({ heure: '18:30', rappelMinutes: 0 })], { suivis: [{ id: 'x', champs: { evenementId: ID, jour: '2026-12-24', fait: true, quantite: null } as Suivi }] })).toEqual([]);
  });
  it('suit une répétition pendant deux mois, et pas plus', () => {
    const l = calculer([e({ heure: '18:30', rappelMinutes: 0, repetition: 'semaine' })]);
    expect([l.length, heure(l.at(-1)!.quand)]).toEqual([9, '2027-02-18 18:30']);
    expect(calculer([e({ heure: '18:30', rappelMinutes: 0, repetition: 'jour' })]).length).toBe(61);
  });
  it('reprend les suggestions de jeûne, et un jour choisi remplace celle du même soir', () => {
    expect(ID_REGLAGE_JEUNE).toBeTruthy();
    const l = calculer([], { jeune: { dimanche: true, dimancheHeure: '21:30' } as ReglageJeune, ponctuels: [{ jour: '2026-12-28', heure: '20:00' } as RappelJeune] });
    expect(l.slice(0, 2).map((r) => [heure(r.quand), r.id])).toEqual([['2026-12-27 20:00', 'jeune 2026-12-27 20:00'], ['2027-01-03 21:30', 'jeune 2027-01-03 21:30']]);
    expect(calculer([], { jeune: { dimanche: true, pause: true } as ReglageJeune })).toEqual([]);
  });
});

describe('envoi à un appareil', () => {
  it('chiffre exactement comme l’exemple de la norme (RFC 8291, annexe A)', async () => {
    const pub = depuisBase64url('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), xy = { x: base64url(pub.slice(1, 33)), y: base64url(pub.slice(33)) };
    const cles = { publicKey: await crypto.subtle.importKey('raw', pub, P256, true, []), privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', ...xy }, P256, false, ['deriveBits']) };
    const r = await chiffrerPour({ cle: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', secret: 'BTBZMqHH6r4Tts7J_aSIgg' }, 'When I grow up, I want to be a watermelon', { cles, sel: depuisBase64url('DGv6ra1nlYgDCS1FRnbzlw') });
    expect(base64url(r)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('n’accepte que les services des navigateurs', () => {
    for (const a of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) expect(adresseAcceptee(a), a).toBe(true);
    for (const a of ['http://fcm.googleapis.com/x', 'https://exemple.fr/', 'https://fcm.googleapis.com.exemple.fr/', 'https://exemple.fr/fcm.googleapis.com', 'https://x@fcm.googleapis.com/', 'https://fcm.googleapis.com:8443/', 'https://storage.googleapis.com/', 'https://malpush.apple.com/', 'x']) expect(adresseAcceptee(a), a).toBe(false);
  });
});

describe('porte', () => {
  let hebergeur: Awaited<ReturnType<typeof getPlatformProxy<{ ACCES: BaseAcces }>>>, base: BaseAcces, porte: Porte, app: ReturnType<typeof creerPorte>, heure: number, recus: { adresse: string; options: RequestInit }[], statut: number;
  const envoyer = async (adresse: string, options: RequestInit) => { recus.push({ adresse, options }); return new Response(null, { status: statut }); };
  const passer = (minutes: number) => { heure += minutes * 60_000; return envoyerRappels(porte, envoyer); };
  const appeler = async (cookie: string, chemin: string, corps?: unknown) => { const r = await app.request(`${ORIGINE}/api${chemin}`, corps === undefined ? { headers: { cookie } } : { method: 'POST', headers: { origin: ORIGINE, cookie, 'content-type': 'application/json' }, body: JSON.stringify(corps) }); return { statut: r.status, corps: (await r.json()) as never }; };
  const nom = () => aleatoire(16), compter = async (t: string) => (await base.prepare(`SELECT count(*) AS n FROM ${t}`).first<{ n: number }>())!.n;
  const etat = async (cookie: string) => (await appeler(cookie, '/rappels')).corps as { signature: string; appareils: number; ici: object | null; cles: string[] };

  async function connecter(appareil: string, preuve = 'A'.repeat(43)) {
    const r = await app.request(`${ORIGINE}/api/motdepasse/connexion`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json' }, body: JSON.stringify({ preuve, appareil }) });
    return r.headers.getSetCookie().find((x) => x.startsWith('__Host-siloto='))!.split(';')[0]!;
  }
  /** Un appareil et ses clés, comme les crée un navigateur. */
  async function telephone(cookie: string, sauf: string[] = []) {
    const k = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair, cle = new Uint8Array((await crypto.subtle.exportKey('raw', k.publicKey)) as ArrayBuffer), secret = crypto.getRandomValues(new Uint8Array(16)), adresse = `https://fcm.googleapis.com/fcm/send/${nom()}`;
    expect((await appeler(cookie, '/rappels/abonner', { adresse, cle: base64url(cle), secret: base64url(secret), sauf })).statut).toBe(200);
    const bits = async (sel: Uint8Array, brut: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel as never, info: info as never }, await crypto.subtle.importKey('raw', brut as never, 'HKDF', false, ['deriveBits']), n * 8));
    const ouvrir = async (o: Uint8Array) => {
      const sel = o.slice(0, 16), eux = o.slice(21, 86), commun = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', eux, P256, false, []) }, k.privateKey, 256));
      const brut = await bits(secret, commun, new Uint8Array([...enc.encode('WebPush: info\0'), ...cle, ...eux]), 32);
      const kk = await crypto.subtle.importKey('raw', (await bits(sel, brut, enc.encode('Content-Encoding: aes128gcm\0'), 16)) as never, 'AES-GCM', false, ['decrypt']);
      const clair = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: (await bits(sel, brut, enc.encode('Content-Encoding: nonce\0'), 12)) as never }, kk, o.slice(86)));
      return JSON.parse(dec.decode(clair.slice(0, -1))) as { cle: string; contenu: string };
    };
    return { adresse, ouvrir };
  }
  const rappel = (minutes: number, groupe = 'G'.repeat(22)) => ({ cle: nom(), groupe, quand: heure + minutes * 60_000, contenu: 'AAAA' });

  beforeAll(async () => {
    hebergeur = await getPlatformProxy<{ ACCES: BaseAcces }>({ configPath: 'wrangler.protegee.jsonc', persist: false });
    base = hebergeur.env.ACCES;
    const sql = readdirSync('porte').sort().map((f) => readFileSync(`porte/${f}`, 'utf8')).join('\n').replace(/^--.*$/gm, '');
    await base.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => base.prepare(s)));
  });
  afterAll(() => hebergeur.dispose());
  let a: string;
  beforeEach(async () => {
    await base.batch(['rappels', 'abonnements', 'sessions', 'motsdepasse', 'comptes', 'journal', 'tentatives'].map((t) => base.prepare(`DELETE FROM ${t}`)));
    heure = Date.parse('2026-12-24T08:00:00Z'); recus = []; statut = 201;
    porte = { base, maintenant: () => new Date(heure), config: { origine: ORIGINE, secretSession: 'secret-de-test-de-plus-de-32-caracteres', codeInstallation: 'installation-de-test' } };
    app = creerPorte(porte, async () => new Response(''));
    await app.request(`${ORIGINE}/api/motdepasse/installation`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json' }, body: JSON.stringify({ code: 'installation-de-test', preuve: 'A'.repeat(43), appareil: 'PC' }) });
    a = await connecter('Téléphone');
  });

  it('envoie à l’heure dite, une seule fois, un texte que seul l’appareil sait ouvrir', async () => {
    const t = await telephone(a), k = await cleDesRappels(nouvelleCle()), cle = nom(), texte = { id: 'x', texte: 'Appeler Louise', adresse: 'famille', etiquette: 'x' };
    expect((await appeler(a, '/rappels', { rappels: [{ ...rappel(10), cle, contenu: await fermerRappel(k, cle, texte) }] })).statut).toBe(200);
    expect(JSON.stringify((await base.prepare('SELECT * FROM rappels').all()).results)).not.toMatch(/Louise|famille/);
    expect(await passer(9)).toBe(0);
    expect(await passer(1)).toBe(1);
    expect(await passer(1)).toBe(0);
    expect([recus.length, recus[0]!.adresse, await compter('rappels')]).toEqual([1, t.adresse, 0]);
    const recu = await t.ouvrir(recus[0]!.options.body as Uint8Array), o = Uint8Array.from(atob(recu.contenu), (c) => c.charCodeAt(0));
    expect(JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.slice(0, 12), additionalData: enc.encode(recu.cle) }, k, o.slice(12))))).toEqual(texte);
  });

  it('signe pour le bon service, sans l’adresse de la personne', async () => {
    await telephone(a);
    await appeler(a, '/rappels', { rappels: [rappel(1)] });
    await passer(1);
    const h = recus[0]!.options.headers as Record<string, string>, [, jeton, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h.Authorization!)!, [x, y, s] = jeton!.split('.') as [string, string, string];
    expect(JSON.parse(dec.decode(depuisBase64url(y)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: heure / 1000 + 12 * 3600, sub: ORIGINE });
    expect(k).toBe((await etat(a)).signature);
    const pub = await crypto.subtle.importKey('raw', depuisBase64url(k!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, depuisBase64url(s), enc.encode(`${x}.${y}`))).toBe(true);
  });

  it('remplace la liste, sans toucher à ce qui part, et ne garde aucune heure sans appareil abonné', async () => {
    await appeler(a, '/rappels', { rappels: [rappel(5)] });
    expect(await compter('rappels')).toBe(0);
    await telephone(a);
    const un = rappel(5), deux = rappel(20), trois = rappel(30);
    await appeler(a, '/rappels', { rappels: [un, deux, rappel(-5), rappel(200 * 1440)] });
    expect((await etat(a)).cles.sort()).toEqual([un.cle, deux.cle].sort());
    heure += 6 * 60_000;
    await appeler(a, '/rappels', { rappels: [trois] });
    expect((await base.prepare('SELECT cle FROM rappels ORDER BY quand').all<{ cle: string }>()).results.map((x) => x.cle)).toEqual([un.cle, trois.cle]);
    expect((await appeler(a, '/rappels/arreter', {})).statut).toBe(200);
    expect([await compter('rappels'), await compter('abonnements')]).toEqual([0, 0]);
  });

  it('prévient tous les appareils du compte, sauf pour ce que l’un d’eux a coupé', async () => {
    const F = 'F'.repeat(22), b = await connecter('Tablette'), t = await telephone(a, [F]), u = await telephone(b);
    await appeler(a, '/rappels', { rappels: [rappel(1, F), rappel(2)] });
    await passer(1);
    expect(recus.map((x) => x.adresse)).toEqual([u.adresse]);
    await passer(1);
    expect(recus.slice(1).map((x) => x.adresse).sort()).toEqual([t.adresse, u.adresse].sort());
  });

  it('un appareil déconnecté, expiré ou inconnu du service ne reçoit plus rien', async () => {
    const b = await connecter('Tablette');
    await telephone(a); await telephone(b);
    await appeler(b, '/deconnexion', {});
    expect(await compter('abonnements')).toBe(1);
    await appeler(a, '/rappels', { rappels: [rappel(1), rappel(3)] });
    statut = 410;
    await passer(1);
    expect([recus.length, await compter('abonnements')]).toEqual([1, 0]);
    await entretenir(porte);
    expect(await compter('rappels')).toBe(0);
  });

  it('abandonne un rappel trop ancien, et étale un grand nombre', async () => {
    await telephone(a);
    await appeler(a, '/rappels', { rappels: [rappel(1), ...Array.from({ length: 6 }, () => rappel(400))] });
    expect(await passer(399)).toBe(0);
    expect(await compter('rappels')).toBe(6);
    expect([await passer(1), await passer(1), await passer(1)]).toEqual([4, 2, 0]);
  });

  it('sépare les deux comptes, et le retrait du second efface ses rappels', async () => {
    await base.batch([base.prepare("INSERT INTO comptes VALUES (2, 'BBBB', 0)"), base.prepare("INSERT INTO sessions SELECT 'autre', 2, NULL, empreinte || 'x', 'B', creeLe, vueLe, prouveeLe, expireLe FROM sessions LIMIT 1"), base.prepare("INSERT INTO abonnements VALUES ('autre', 2, 'https://fcm.googleapis.com/autre', 'x', 'x', '[]')"), base.prepare("INSERT INTO rappels VALUES (2, 'x', 'g', 9e15, 'AAAA')")]);
    const t = await telephone(a);
    await appeler(a, '/rappels', { rappels: [rappel(1)] });
    expect([(await etat(a)).appareils, (await etat(a)).cles.length]).toEqual([1, 1]);
    await passer(1);
    expect(recus.map((x) => x.adresse)).toEqual([t.adresse]);
    const p = await connecter('PC'); // une preuve récente et le compte principal
    expect((await appeler(p, '/second/retirer', {})).statut).toBe(200);
    expect((await base.prepare('SELECT compte FROM abonnements').all()).results).toEqual([{ compte: 1 }]);
    expect(await compter('rappels')).toBe(0);
  });

  it('l’essai part une minute plus tard et ne disparaît pas avec la liste', async () => {
    await telephone(a);
    await appeler(a, '/rappels/essai', { cle: nom(), contenu: 'AAAA' });
    await appeler(a, '/rappels', { rappels: [] });
    expect((await etat(a)).cles).toEqual([]);
    expect(await passer(1)).toBe(1);
  });

  it('refuse une adresse ailleurs, un texte lisible et une liste trop longue', async () => {
    const k = { cle: `B${'A'.repeat(86)}`, secret: 'A'.repeat(22), sauf: [] };
    expect((await appeler(a, '/rappels/abonner', { ...k, adresse: 'https://exemple.fr/x' })).statut).toBe(400);
    expect((await appeler(a, '/rappels', { rappels: [{ ...rappel(1), contenu: 'Appeler Louise' }] })).statut).toBe(400);
    expect((await appeler(a, '/rappels', { rappels: Array.from({ length: 201 }, () => rappel(1)) })).statut).toBe(400);
  });
});
