import { idJour } from '../src/partage/salat.ts';
import 'fake-indexeddb/auto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import type { BaseAcces, Porte } from '../src/api/porte/acces.ts';
import { creerPorte } from '../src/api/porte/application.ts';
import { BaseLocale, lireFiches, viderAppareil, type Conflit } from '../src/web/base-locale.ts';
import { reunir, type Version } from '../src/web/compte/reunion.ts';
import { SansCle, synchroniserCompte, trancher, type Transport } from '../src/web/compte/synchro.ts';
import { marquer } from '../src/web/compte/suivi.ts';
import { deballer, deballerAvecCode, enveloppeDuCode, envelopper, garderCleCompte, nouveauCode, nouvelleCle, preuveDuCode, rendLesDonnees, type CleCompte } from '../src/web/compte/trousseau.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, empreinte, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';
import { cleOuverte, donnerCle } from '../src/web/verrou/chiffrement.ts';
import { creerVerrou } from '../src/web/verrou/verrou.ts';
import { ORIGINE } from './outils.ts';

/** Deux appareils et la vraie porte, avec la vraie base D1 sur cet ordinateur. */
let hebergeur: Awaited<ReturnType<typeof getPlatformProxy<{ ACCES: BaseAcces }>>>, base: BaseAcces, app: ReturnType<typeof creerPorte>, cookie: string, n = 0, corps: string[] = [];
const A = 'A'.repeat(43), PHRASE = 'quatre mots sans lien', PROJET = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a01', AUTRE = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a02';
const appeler = async (chemin: string, donnees?: unknown, c = cookie) => {
  const r = await app.request(`${ORIGINE}/api${chemin}`, donnees === undefined ? { headers: { cookie: c } } : { method: 'POST', headers: { origin: ORIGINE, cookie: c, 'content-type': 'application/json' }, body: JSON.stringify(donnees) });
  if (donnees !== undefined) corps.push(JSON.stringify(donnees));
  const j = (await r.json()) as { code?: string };
  if (!r.ok) throw Object.assign(new Error(j.code), { code: j.code });
  return j as never;
};
const transport: Transport = {
  echanger: (d) => appeler('/synchro', d),
  envoyerMorceau: async (cle, contenu) => void (await appeler('/morceaux', { cle, contenu })),
  lireMorceau: async (cle) => ((await appeler(`/morceaux/${cle}`)) as { contenu: string }).contenu,
  retirerMorceaux: async (cles) => void (await appeler('/morceaux/retirer', { cles })),
};

/** Chaque appareil a sa propre clé, comme en vrai. */
class Appareil {
  b = new BaseLocale(`compte-${n++}`, true);
  cle!: Uint8Array;
  static async neuf(c?: CleCompte) { const a = new Appareil(); await creerVerrou(a.b, PHRASE); a.cle = cleOuverte()!; if (c) await garderCleCompte(a.b, c); return a; }
  async ici<T>(f: (b: BaseLocale) => Promise<T>) { donnerCle(this.cle); return f(this.b); }
  synchro = () => this.ici((b) => synchroniserCompte(b, transport));
  ecrire = (id: string, champs: object, le: string, action: 'modifier' | 'supprimer' | 'restaurer' = 'modifier') => this.ici((b) => ecrire(b, 'projet', id, action, champs as never, new Date(le)));
  fiche = (id = PROJET) => this.ici(async (b) => (await lireFiches(b, 'projet')).find((f) => f.id === id));
  conflits = () => this.ici((b) => b.conflits.toArray());
}
let c: CleCompte, tel: Appareil, pc: Appareil;
const enLigne = async () => (await base.prepare('SELECT * FROM objets').all<{ cle: string; contenu: string }>()).results;

beforeAll(async () => {
  hebergeur = await getPlatformProxy<{ ACCES: BaseAcces }>({ configPath: 'wrangler.protegee.jsonc', persist: false });
  base = hebergeur.env.ACCES;
  const sql = readdirSync('porte').sort().map((f) => readFileSync(`porte/${f}`, 'utf8')).join('\n').replace(/^--.*$/gm, '');
  await base.batch(sql.split(';').map((s) => s.trim()).filter(Boolean).map((s) => base.prepare(s)));
});
afterAll(() => hebergeur.dispose());
beforeEach(async () => {
  await base.batch(['rappels', 'abonnements', 'morceaux', 'objets', 'trousseaux', 'motsdepasse', 'cles', 'codes', 'sessions', 'invitations', 'comptes', 'defis', 'tentatives', 'journal'].map((t) => base.prepare(`DELETE FROM ${t}`)));
  const porte: Porte = { base, maintenant: () => new Date(), config: { origine: ORIGINE, secretSession: 'secret-de-test-de-plus-de-32-caracteres', codeInstallation: 'installation-de-test' } };
  app = creerPorte(porte, async () => new Response(''));
  const r = await app.request(`${ORIGINE}/api/motdepasse/installation`, { method: 'POST', headers: { origin: ORIGINE, 'content-type': 'application/json' }, body: JSON.stringify({ code: 'installation-de-test', preuve: A, appareil: 'X' }) });
  cookie = r.headers.getSetCookie().find((x) => x.startsWith('__Host-siloto='))!.split(';')[0]!;
  c = nouvelleCle();
  await appeler('/trousseau', await envelopper(c, PHRASE));
  corps = [];
  tel = await Appareil.neuf(c);
  pc = await Appareil.neuf(c);
});

describe('clé du compte', () => {
  it('s’ouvre avec le mot de passe ou un code de secours, et avec eux seulement', async () => {
    const t = await envelopper(c, PHRASE), code = nouveauCode();
    expect(await deballer(t, PHRASE)).toEqual(c);
    await expect(deballer(t, 'un autre mot de passe')).rejects.toThrow();
    await expect(deballer({ ...t, id: crypto.randomUUID() }, PHRASE)).rejects.toThrow();
    expect(rendLesDonnees(code)).toBe(true);
    const e = { id: c.id, enveloppe: await enveloppeDuCode(c, code) };
    expect(await deballerAvecCode(e, code.toLowerCase().replaceAll('-', ' '))).toEqual(c);
    await expect(deballerAvecCode(e, nouveauCode())).rejects.toThrow();
    expect(await preuveDuCode(code)).toMatch(/^[\w-]{43}$/);
  });
  it('refuse une enveloppe au calcul affaibli', async () => {
    const t = await envelopper(c, PHRASE), o = Buffer.from(t.enveloppe, 'base64');
    o.writeUInt32BE(1000);
    await expect(deballer({ ...t, enveloppe: o.toString('base64') }, PHRASE)).rejects.toThrow('inattendue');
  });
  it('n’est créée qu’une fois, et le mot de passe ne change pas sans elle', async () => {
    await expect(appeler('/trousseau', await envelopper(nouvelleCle(), PHRASE))).rejects.toThrow('trousseau_existe');
    await expect(appeler('/motdepasse', { preuve: 'B'.repeat(43) })).rejects.toThrow('autre_trousseau');
    await expect(appeler('/motdepasse', { preuve: 'B'.repeat(43), trousseau: await envelopper(nouvelleCle(), PHRASE) })).rejects.toThrow('autre_trousseau');
    await appeler('/motdepasse', { preuve: 'B'.repeat(43), trousseau: await envelopper(c, 'un nouveau mot de passe') });
    const { trousseau } = (await appeler('/trousseau')) as { trousseau: { id: string; enveloppe: string } };
    expect(await deballer(trousseau, 'un nouveau mot de passe')).toEqual(c);
  });
  it('rend les données avec un code, une seule fois', async () => {
    const codes = Array.from({ length: 10 }, nouveauCode);
    await appeler('/codes', { codes: await Promise.all(codes.map(async (x) => ({ preuve: await preuveDuCode(x), enveloppe: await enveloppeDuCode(c, x) }))) });
    const preuve = await preuveDuCode(codes[3]!), { enveloppe } = (await appeler('/secours', { preuve, appareil: 'Y' }, '')) as { enveloppe: string };
    expect(await deballerAvecCode({ id: c.id, enveloppe }, codes[3]!)).toEqual(c);
    await expect(appeler('/secours', { preuve, appareil: 'Y' }, '')).rejects.toThrow('code_invalide');
    expect(corps.join()).not.toContain(codes[3]!.slice(0, 11));
  });
});

describe('synchronisation entre appareils', () => {
  it('porte une saisie, un changement et une suppression d’un appareil à l’autre, dans les deux sens', async () => {
    await tel.ecrire(PROJET, { nom: 'Étagères du salon', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro();
    await pc.synchro();
    expect((await pc.fiche())!.champs.nom).toBe('Étagères du salon');
    await pc.ecrire(PROJET, { nom: 'Étagères du bureau' }, '2026-12-24T09:00:00Z');
    await pc.synchro();
    await tel.synchro();
    expect((await tel.fiche())!.champs.nom).toBe('Étagères du bureau');
    await tel.ecrire(PROJET, {}, '2026-12-24T10:00:00Z', 'supprimer');
    await tel.synchro();
    await pc.synchro();
    expect((await pc.fiche())!.supprimee).toBe(true);
    expect([await tel.conflits(), await pc.conflits()]).toEqual([[], []]);
  });

  it('ne laisse rien de lisible en ligne, ni type, ni date, ni identifiant', async () => {
    await tel.ici((b) => b.meta.put({ cle: 'nom', valeur: 'Camille' }));
    await tel.ecrire(PROJET, { nom: 'Étagères du salon', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro();
    const l = await enLigne(), tout = JSON.stringify(l) + l.map((x) => Buffer.from(x.contenu, 'base64').toString('latin1')).join() + corps.join();
    expect(l).toHaveLength(2);
    expect(tout).not.toMatch(/tag|salon|Camille|projet|2026-12|7d0f7a34/);
    expect(tout).not.toContain(Buffer.from(c.octets).toString('base64'));
  });

  it('réunit deux champs différents, et garde les deux valeurs d’un même champ', async () => {
    await tel.ecrire(PROJET, { nom: 'Salon', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro(); await pc.synchro();
    await tel.ecrire(PROJET, { nom: 'Salon bleu' }, '2026-12-24T09:00:00Z');
    await pc.ecrire(PROJET, { nom: 'Salon vert', description: 'Mesurer le mur' }, '2026-12-24T09:30:00Z');
    await tel.synchro(); await pc.synchro(); await tel.synchro();
    for (const a of [tel, pc]) expect((await a.fiche())!.champs).toMatchObject({ nom: 'Salon vert', description: 'Mesurer le mur' });
    const [x] = await pc.conflits() as [Conflit];
    expect(x).toMatchObject({ champ: 'nom', valeurAppareil: 'Salon vert', valeurServeur: 'Salon bleu' });
    await pc.ici((b) => trancher(b, x, 'serveur', (champs) => ecrire(b, 'projet', PROJET, 'modifier', champs as never)));
    await pc.synchro(); await tel.synchro();
    expect([(await tel.fiche())!.champs.nom, (await pc.conflits()).length]).toEqual(['Salon bleu', 0]);
  });

  it('réunit sans rien perdre ce que deux appareils avaient noté chacun de leur côté', async () => {
    const un = await Appareil.neuf(), deux = await Appareil.neuf();
    await un.ecrire(PROJET, { nom: 'Du téléphone', statut: 'actif', creeLe: '2026-12-20T08:00:00.000Z' }, '2026-12-20T08:00:00Z');
    await deux.ecrire(AUTRE, { nom: 'De l’ordinateur', statut: 'actif', creeLe: '2026-12-21T08:00:00.000Z' }, '2026-12-21T08:00:00Z');
    await expect(un.synchro()).rejects.toBeInstanceOf(SansCle);
    for (const a of [un, deux]) await a.ici((b) => garderCleCompte(b, c));
    await un.synchro(); await deux.synchro(); await un.synchro();
    for (const a of [un, deux]) expect([(await a.fiche(PROJET))!.champs.nom, (await a.fiche(AUTRE))!.champs.nom]).toEqual(['Du téléphone', 'De l’ordinateur']);
  });

  it('garde une saisie faite pendant l’envoi, et renvoie après une coupure sans doubler', async () => {
    await tel.ecrire(PROJET, { nom: 'Un', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    let coupe = true;
    const faible: Transport = { ...transport, echanger: async (d) => { const r = await transport.echanger(d); if (coupe && d.envois.length) { coupe = false; await ecrire(tel.b, 'projet', PROJET, 'modifier', { nom: 'Deux' } as never, new Date('2026-12-24T08:01:00Z')); throw new Error('coupure'); } return r; } };
    await expect(tel.ici((b) => synchroniserCompte(b, faible))).rejects.toThrow('coupure');
    await tel.synchro(); await pc.synchro();
    expect([(await pc.fiche())!.champs.nom, (await enLigne()).length, await tel.conflits()]).toEqual(['Deux', 1, []]);
  });

  it('ne jette pas une fiche modifiée ailleurs, et efface partout après trente jours de corbeille', async () => {
    await tel.ecrire(PROJET, { nom: 'Un', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro(); await pc.synchro();
    await tel.ecrire(PROJET, {}, '2026-12-24T09:00:00Z', 'supprimer');
    await pc.ecrire(PROJET, { nom: 'Encore utile' }, '2026-12-24T08:30:00Z');
    await tel.synchro(); await pc.synchro(); await tel.synchro();
    for (const a of [tel, pc]) expect(await a.fiche()).toMatchObject({ supprimee: false, champs: { nom: 'Encore utile' } });
    await tel.ecrire(PROJET, {}, '2026-12-24T10:00:00Z', 'supprimer');
    await tel.synchro(); await pc.synchro();
    await tel.ici((b) => purger(b, new Date('2027-02-01T00:00:00Z')));
    await tel.synchro(); await pc.synchro();
    expect(await pc.fiche()).toBeUndefined();
    const neuf = await Appareil.neuf(c);
    await neuf.synchro();
    expect(await neuf.fiche()).toBeUndefined();
  });

  it('vider un appareil n’efface rien ailleurs, et tout revient', async () => {
    await tel.ecrire(PROJET, { nom: 'Gardé', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro();
    await tel.ici((b) => viderAppareil(b, true));
    await creerVerrou(tel.b, PHRASE); tel.cle = cleOuverte()!;
    await tel.ici((b) => garderCleCompte(b, c));
    await tel.synchro();
    expect((await tel.fiche())!.champs.nom).toBe('Gardé');
  });

  it('se remet d’une base en ligne revenue en arrière', async () => {
    for (const [i, id] of [PROJET, AUTRE].entries()) await tel.ecrire(id, { nom: `Projet ${i}`, statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro();
    await base.batch([base.prepare('DELETE FROM objets'), base.prepare('UPDATE trousseaux SET rev = 0')]);
    await tel.synchro(); await pc.synchro();
    expect([(await pc.fiche())?.champs.nom, (await pc.fiche(AUTRE))?.champs.nom]).toEqual(['Projet 0', 'Projet 1']);
  });

  it('passe des centaines de fiches, par lots', async () => {
    await tel.ici((b) => b.transaction('rw', [b.fiches, b.synchro!], async () => { for (let i = 0; i < 450; i++) await ecrire(b, 'projet', crypto.randomUUID(), 'modifier', { nom: `Projet ${i}`, statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' } as never); }));
    await tel.synchro(); await pc.synchro();
    expect(await pc.ici((b) => b.fiches.count())).toBe(450);
  }, 30_000);

  it('envoie un livre par morceaux, à l’identique, puis le retire', async () => {
    const octets = new Uint8Array(1_700_000).map((_, i) => (i * 31) % 251).buffer, id = PROJET, e = await empreinte(octets);
    await tel.ici(async (b) => { await b.livres.put({ id, empreinte: e, octets }); await marquer(b, [`livre:${id}`]); });
    await tel.synchro(); await pc.synchro();
    const l = await pc.ici((b) => b.livres.get(id));
    expect([l!.empreinte, await empreinte(l!.octets)]).toEqual([e, e]);
    expect((await base.prepare('SELECT count(*) AS n FROM morceaux').first<{ n: number }>())!.n).toBe(3);
    await tel.ici(async (b) => { await b.livres.delete(id); await marquer(b, [`livre:${id}`]); });
    await tel.synchro(); await pc.synchro();
    expect([await pc.ici((b) => b.livres.count()), (await base.prepare('SELECT count(*) AS n FROM morceaux').first<{ n: number }>())!.n]).toEqual([0, 0]);
  }, 30_000);

  it('envoie aussi ce qu’une copie de sauvegarde ajoute', async () => {
    const ancien = new BaseLocale(`ancien-${n++}`, false);
    await ecrire(ancien, 'projet', PROJET, 'modifier', { nom: 'Venu d’une copie', statut: 'actif', creeLe: '2026-12-01T08:00:00.000Z' } as never);
    const copie = await creerCopie(ancien, 'phrase de la copie');
    await tel.synchro();
    await tel.ici((b) => reprendreCopie(b, copie, 'phrase de la copie'));
    await tel.synchro(); await pc.synchro();
    expect((await pc.fiche())!.champs.nom).toBe('Venu d’une copie');
  });

  it('réunit les copies de deux appareils remplis chacun de leur côté, sans perdre une prière ni une dépense', async () => {
    const JOUR = idJour('2026-12-20'), D1 = '1b0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a01', D2 = '2b0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a02', B1 = '3b0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a03', B2 = '4b0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a04', creeLe = '2026-12-20T08:00:00.000Z';
    const site = async (depense: string, budget: string, montantCentimes: number, prieres: object, le: string) => {
      const b = new BaseLocale(`site-${n++}`, false);
      await ecrire(b, 'mouvement', depense, 'modifier', { sens: 'depense', montantCentimes, jour: '2026-12-20', creeLe } as never, new Date(le));
      await ecrire(b, 'enveloppe', budget, 'modifier', { nom: 'Courses', budgetCentimes: 30000, creeLe } as never, new Date(le));
      await ecrire(b, 'priere', JOUR, 'modifier', { jour: '2026-12-20', ...prieres } as never, new Date(le));
      return creerCopie(b, 'phrase de la copie');
    };
    const [a, z] = [await site(D1, B1, 1250, { fajr: 'faite', asr: 'faite', isha: 'faite' }, '2026-12-20T20:00:00Z'), await site(D2, B2, 990, { dhuhr: 'faite', asr: 'rattrapee', isha: null }, '2026-12-20T21:00:00Z')];
    expect(await pc.ici((b) => reprendreCopie(b, a, 'phrase de la copie'))).toEqual({ ajoutees: 3, remplacees: 0 });
    await pc.synchro(); await tel.synchro();
    expect(await tel.ici((b) => reprendreCopie(b, z, 'phrase de la copie'))).toMatchObject({ ajoutees: 2, remplacees: 1, doubles: ['Courses'] });
    await tel.synchro(); await pc.synchro();
    for (const x of [pc, tel]) {
      const f = await x.ici(async (b) => Object.fromEntries((await b.fiches.toArray()).map((y) => [y.id, y.champs])));
      expect([f[D1]!.montantCentimes, f[D2]!.montantCentimes, Object.keys(f).length]).toEqual([1250, 990, 5]);
      expect(f[JOUR]).toEqual({ jour: '2026-12-20', fajr: 'faite', dhuhr: 'faite', asr: 'rattrapee', isha: null });
      expect('maghrib' in f[JOUR]!).toBe(false);
    }
    // Deux réponses différentes : la plus récente s'affiche, l'autre n'est pas perdue.
    expect((await tel.conflits() as Conflit[]).map((c) => [c.champ, c.valeurAppareil, c.valeurServeur]).sort()).toEqual([['asr', 'faite', 'rattrapee'], ['isha', 'faite', null]]);
    // Reprise une seconde fois, la même copie n'ajoute rien.
    expect(await tel.ici((b) => reprendreCopie(b, z, 'phrase de la copie'))).toEqual({ ajoutees: 0, remplacees: 0 });
  });

  it('ne perd aucune saisie, quels que soient l’ordre des envois et les coupures', async () => {
    // Tirage reproductible : le même hasard à chaque passage.
    let graine = Number(process.env.GRAINE ?? 7), cree = 0;
    const hasard = () => (graine = (graine * 48271) % 2147483647) / 2147483647, trois = [tel, pc, await Appareil.neuf(c)], attendus = new Set<string>();
    const noter = async (a: Appareil) => {
      const id = `7d0f7a34-6a0c-4c50-9d3c-${String(++cree).padStart(12, '0')}`;
      attendus.add(id);
      await a.ecrire(id, { nom: `N ${cree}`, statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    };
    const agite = (a: Appareil, fond: number): Transport => ({ ...transport, echanger: async (d) => {
      const autour = async () => { if (fond && hasard() < 0.5) { const x = trois.filter((y) => y !== a)[Math.floor(hasard() * 2)]!; await noter(x); await passer(x, fond - 1); } if (hasard() < 0.3) await noter(a); donnerCle(a.cle); };
      await autour();
      if (hasard() < 0.15) throw new Error('coupure');
      const r = await transport.echanger(d);
      if (hasard() < 0.15) throw new Error('coupure');
      await autour();
      return r;
    } });
    const passer = (a: Appareil, fond: number) => a.ici((b) => synchroniserCompte(b, agite(a, fond))).catch((e: Error) => { if (e.message !== 'coupure') throw e; });
    for (let k = 0; k < 25; k++) { const a = trois[Math.floor(hasard() * 3)]!; await noter(a); await passer(a, 1); }
    for (let k = 0; k < 2; k++) for (const a of trois) await a.synchro();
    for (const a of trois) {
      expect(new Set(await a.ici(async (b) => (await lireFiches(b, 'projet')).map((f) => f.id)))).toEqual(attendus);
      expect(await a.conflits()).toEqual([]);
    }
  }, 60_000);

  it('sépare les deux comptes', async () => {
    await tel.ecrire(PROJET, { nom: 'À moi', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z' }, '2026-12-24T08:00:00Z');
    await tel.synchro();
    await base.batch([base.prepare("INSERT INTO comptes VALUES (2, 'BBBB', 0)"), base.prepare('UPDATE sessions SET compte = 2')]);
    expect(await appeler('/trousseau')).toEqual({ trousseau: null });
    await expect(tel.synchro()).rejects.toThrow('autre_trousseau');
    await appeler('/trousseau', await envelopper(nouvelleCle(), PHRASE));
    await expect(tel.synchro()).rejects.toThrow('autre_trousseau');
    expect(await enLigne()).toHaveLength(1);
  });
});

describe('réunion de deux versions', () => {
  const v = (champs: object, modifieLe = '1', supprimeLe: string | null = null): Version => ({ type: 'projet', champs: { nom: 'N', statut: 'actif', creeLe: '2026-12-24T08:00:00.000Z', ...champs }, supprimeLe, modifieLe });
  it('distingue un champ vidé d’un champ jamais rempli', () => {
    expect(reunir(v({ description: 'x' }), v({ description: null }, '2'), v({ description: 'x', nom: 'M' }, '3')).version.champs).toMatchObject({ description: null, nom: 'M' });
    expect(reunir(undefined, v({ description: null }, '3'), v({ description: 'x' }, '2'))).toMatchObject({ version: { champs: { description: 'x' } }, desaccords: [] });
  });
  it('rend le même résultat des deux côtés', () => {
    const b = v({}), i = v({ nom: 'I' }, '2'), l = v({ nom: 'L' }, '3');
    expect(reunir(b, i, l).version).toEqual(reunir(b, l, i).version);
  });
});
vi.setConfig({ testTimeout: 20_000 });
