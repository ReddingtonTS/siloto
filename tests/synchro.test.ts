import 'fake-indexeddb/auto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { entretenir, identiques, synchroniser as repondre } from '../src/api/modules/synchro.ts';
import { etatSynchro, fiches } from '../src/api/schema.ts';
import { schemaSynchro, type DemandeSynchro } from '../src/partage/protocole.ts';
import { BaseLocale, enregistrer, lireFiches, viderAppareil } from '../src/web/base-locale.ts';
import { resoudre, synchroniser } from '../src/web/synchro.ts';
import { nouveauContexte } from './outils.ts';

let s: Awaited<ReturnType<typeof nouveauContexte>>;
let tel: BaseLocale, pc: BaseLocale;
let n = 0;
/** Comme sur le réseau : seulement du JSON, revérifié à l'arrivée. */
const transport = async (d: DemandeSynchro) => JSON.parse(JSON.stringify(await repondre(s.ctx, schemaSynchro.parse(JSON.parse(JSON.stringify(d))))));
const sync = (b: BaseLocale) => synchroniser(b, transport);
const lire = async (b: BaseLocale, id: string) => (await lireFiches(b, 'idee')).find((f) => f.id === id);
const creer = async (b: BaseLocale, texte = 'Balcon') => {
  const id = crypto.randomUUID();
  await enregistrer(b, 'idee', id, 'modifier', { texte, creeLe: '2026-12-22T08:00:00.000Z' });
  return id;
};

beforeEach(async () => {
  s = await nouveauContexte();
  tel = new BaseLocale(`tel${++n}`);
  pc = new BaseLocale(`pc${n}`);
});

describe('synchronisation entre deux appareils', () => {
  it('montre une saisie hors ligne aussitôt, puis la transmet', async () => {
    const id = await creer(tel);
    expect(await lire(tel, id)).toMatchObject({ enAttente: true, champs: { texte: 'Balcon' } });
    await sync(tel);
    await sync(pc);
    expect(await lire(tel, id)).toMatchObject({ enAttente: false });
    expect(await lire(pc, id)).toMatchObject({ enAttente: false, champs: { texte: 'Balcon' } });
  });

  it('fusionne deux champs différents sans conflit', async () => {
    const id = await creer(tel);
    await sync(tel); await sync(pc);
    await enregistrer(tel, 'idee', id, 'modifier', { note: 'Avec des plantes' });
    await enregistrer(pc, 'idee', id, 'modifier', { epinglee: true });
    await sync(tel); await sync(pc); await sync(tel);
    for (const b of [tel, pc]) {
      expect((await lire(b, id))?.champs).toMatchObject({ texte: 'Balcon', note: 'Avec des plantes', epinglee: true });
      expect(await b.conflits.count()).toBe(0);
    }
  });

  it.each(['appareil', 'serveur'] as const)('garde les deux versions du même champ, puis applique le choix : %s', async (choix) => {
    const id = await creer(tel);
    await sync(tel); await sync(pc);
    await enregistrer(tel, 'idee', id, 'modifier', { texte: 'Depuis le téléphone' });
    await enregistrer(pc, 'idee', id, 'modifier', { texte: 'Depuis le PC', note: 'Note du PC' });
    await sync(tel); await sync(pc);
    const [c] = await pc.conflits.toArray();
    expect(c).toMatchObject({ champ: 'texte', valeurAppareil: 'Depuis le PC', valeurServeur: 'Depuis le téléphone' });
    expect((await lire(pc, id))?.champs).toMatchObject({ texte: 'Depuis le téléphone', note: 'Note du PC' });
    await resoudre(pc, c!, choix);
    await sync(pc); await sync(tel);
    expect((await lire(tel, id))?.champs.texte).toBe(choix === 'appareil' ? 'Depuis le PC' : 'Depuis le téléphone');
    expect(await pc.conflits.count()).toBe(0);
  });

  it("n'applique qu'une fois une saisie dont la réponse s'est perdue", async () => {
    const id = await creer(tel);
    await expect(synchroniser(tel, async (d) => { await transport(d); throw new Error('coupure'); })).rejects.toThrow('coupure');
    await enregistrer(tel, 'idee', id, 'modifier', { texte: 'Balcon fleuri' });
    await sync(tel);
    expect(await s.ctx.base.$count(fiches)).toBe(1);
    expect(await lire(tel, id)).toMatchObject({ enAttente: false, champs: { texte: 'Balcon fleuri' } });
    expect(await tel.conflits.count()).toBe(0);
  });

  it("garde une saisie faite pendant l'envoi", async () => {
    const id = await creer(tel);
    let premiere = true;
    await synchroniser(tel, async (d) => {
      if (premiere) { premiere = false; await enregistrer(tel, 'idee', id, 'modifier', { texte: 'Corrigé pendant l’envoi' }); }
      return transport(d);
    });
    await sync(pc);
    expect((await lire(pc, id))?.champs.texte).toBe('Corrigé pendant l’envoi');
    expect(await tel.conflits.count()).toBe(0);
  });

  it('conserve une saisie refusée au lieu de la perdre', async () => {
    const id = crypto.randomUUID();
    await enregistrer(tel, 'idee', id, 'modifier', { texte: 'Lien douteux', lien: 'javascript:alert(1)', creeLe: '2026-12-22T08:00:00.000Z' });
    await sync(tel);
    expect(await s.ctx.base.$count(fiches)).toBe(0);
    expect(await tel.conflits.toArray()).toMatchObject([{ ficheId: id, champ: null, valeurAppareil: { texte: 'Lien douteux' } }]);
  });

  it('transmet toutes les fiches quand il y a plusieurs pages', async () => {
    for (let i = 0; i < 320; i++) await creer(tel, `Idée ${i}`);
    await sync(tel); await sync(pc);
    expect((await lireFiches(pc, 'idee')).length).toBe(320);
  });
});

describe('corbeille', () => {
  it('garde 30 jours, restaure, puis efface le contenu partout', async () => {
    const id = await creer(tel);
    await sync(tel); await sync(pc);
    await enregistrer(tel, 'idee', id, 'supprimer');
    await sync(tel);
    s.avancer(29);
    await entretenir(s.ctx.base, s.ctx.maintenant());
    await enregistrer(tel, 'idee', id, 'restaurer');
    await sync(tel);
    expect(await lire(tel, id)).toMatchObject({ supprimee: false, champs: { texte: 'Balcon' } });
    await enregistrer(tel, 'idee', id, 'supprimer');
    await sync(tel);
    s.avancer(31);
    await entretenir(s.ctx.base, s.ctx.maintenant());
    await sync(pc);
    expect(await lire(pc, id)).toBeUndefined();
    expect((await s.ctx.base.select().from(fiches))[0]).toMatchObject({ purgee: true, champs: {} });
  });
});

describe('serveur restauré', () => {
  it('fait tout relire et garde les saisies en attente', async () => {
    const id = await creer(tel);
    await sync(tel);
    await enregistrer(tel, 'idee', id, 'modifier', { note: 'Écrite hors ligne' });
    await s.ctx.base.update(etatSynchro).set({ epoque: crypto.randomUUID() });
    await s.ctx.base.update(fiches).set({ champs: { texte: 'Version restaurée', creeLe: '2026-12-22T08:00:00.000Z' } }).where(eq(fiches.id, id));
    await sync(tel);
    expect((await lire(tel, id))?.champs).toMatchObject({ texte: 'Version restaurée', note: 'Écrite hors ligne' });
  });

  it("n'écrase rien en silence quand l'appareil a dû se reconnecter", async () => {
    const id = await creer(tel);
    await sync(tel);
    await enregistrer(tel, 'idee', id, 'modifier', { texte: 'Saisie hors ligne' });
    await viderAppareil(tel, false);
    expect(await tel.fiches.count()).toBe(0);
    await s.ctx.base.update(etatSynchro).set({ epoque: crypto.randomUUID() });
    await s.ctx.base.update(fiches).set({ champs: { texte: 'Version restaurée', creeLe: '2026-12-22T08:00:00.000Z' } }).where(eq(fiches.id, id));
    await sync(tel);
    expect((await lire(tel, id))?.champs.texte).toBe('Version restaurée');
    expect(await tel.conflits.toArray()).toMatchObject([{ champ: 'texte', valeurAppareil: 'Saisie hors ligne' }]);
  });
});

it('compare les valeurs sans dépendre de l’ordre des clés, et sans confondre zéro et non renseigné', () => {
  expect(identiques({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
  expect(identiques(null, undefined)).toBe(true);
  expect(identiques(0, null)).toBe(false);
  expect(identiques('', null)).toBe(false);
});
