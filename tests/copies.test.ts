import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { TYPES_FICHES } from '../src/partage/types-fiches.ts';
import { BaseLocale } from '../src/web/base-locale.ts';
import { creerCopie, empreinte, reprendreCopie, verifierCopie } from '../src/web/sans-compte/sauvegarde.ts';
import { donnerCle } from '../src/web/verrou/chiffrement.ts';
import { creerVerrou } from '../src/web/verrou/verrou.ts';
import { exemples } from './exemples.ts';

const PHRASE = 'phrase de la copie';
let n = 0;
/** Un appareil neuf, avec sa propre phrase. Une seule clé est ouverte à la fois, comme dans Siloto : elle est rendue avec la base. */
async function appareil() {
  donnerCle(null);
  const b = new BaseLocale(`copies-${n++}`, true);
  await creerVerrou(b, `phrase de l'appareil ${n}`);
  return b;
}
const trier = <T extends object>(l: T[], k: keyof T) => [...l].sort((a, b) => (String(a[k]) < String(b[k]) ? -1 : 1));
async function contenu(b: BaseLocale) {
  const octets = (o: ArrayBuffer) => Buffer.from(o).toString('base64');
  return {
    fiches: trier(await b.fiches.toArray(), 'id').map(({ id, type, champs, supprimeLe, modifieLe }) => ({ id, type, champs, supprimeLe, modifieLe })),
    livres: trier(await b.livres.toArray(), 'id').map((l) => ({ id: l.id, empreinte: l.empreinte, octets: octets(l.octets) })),
    ouvrages: trier(await b.ouvrages.toArray(), 'cle').map((o) => ({ cle: o.cle, titre: o.titre, empreinte: o.empreinte, octets: octets(o.octets) })),
    fichiers: trier(await b.fichiers.toArray(), 'id').map((f) => ({ id: f.id, sel: [...f.sel], iv: [...f.iv], donnees: octets(f.donnees) })),
    nom: (await b.meta.get('nom'))?.valeur,
  };
}

let source: BaseLocale;
beforeEach(async () => {
  source = await appareil();
  const fiches = exemples(), pdf = new TextEncoder().encode('%PDF fictif').buffer as ArrayBuffer, e = await empreinte(pdf);
  await source.fiches.bulkPut(fiches.map((f) => ({ ...f, versions: {}, rev: 0, purgee: false })));
  await source.livres.put({ id: fiches.find((f) => f.type === 'livre')!.id, empreinte: e, octets: pdf });
  await source.ouvrages.put({ cle: 'livre-a', titre: 'Livre fictif', nomFichier: 'a.pdf', empreinte: e, octets: pdf, ajouteLe: '2026-12-05T10:00:00.000Z' });
  await source.fichiers.put({ id: fiches.find((f) => f.type === 'document')!.id, iterations: 600_000, sel: new Uint8Array(16).fill(7), iv: new Uint8Array(12).fill(9), donnees: new Uint8Array(500).fill(3).buffer });
  await source.meta.put({ cle: 'nom', valeur: 'Camille' });
});

describe('sauvegarde complète', () => {
  it('rend tous les types de fiches, les livres et les documents à l’identique sur un appareil neuf', async () => {
    const avant = await contenu(source), copie = await creerCopie(source, PHRASE, 'sombre');
    expect(new Set(avant.fiches.map((f) => f.type))).toEqual(new Set(TYPES_FICHES));
    expect(copie).not.toMatch(/Camille|Fictif|fictif/);
    const neuf = await appareil();
    expect((await verifierCopie(neuf, copie, PHRASE)).corbeille).toBe(1);
    expect(await neuf.fiches.count()).toBe(0);
    expect(await reprendreCopie(neuf, copie, PHRASE)).toEqual({ ajoutees: avant.fiches.length, remplacees: 0, theme: 'sombre' });
    expect(await contenu(neuf)).toEqual(avant);
    // Une seconde reprise ne double rien, et un appareil déjà utilisé garde son thème.
    expect(await reprendreCopie(neuf, copie, PHRASE)).toEqual({ ajoutees: 0, remplacees: 0, theme: undefined });
  });

  it('plusieurs copies restent indépendantes : la plus ancienne se reprend toujours', async () => {
    const ancienne = await creerCopie(source, PHRASE), avant = await contenu(source);
    await source.fiches.clear();
    const recente = await creerCopie(source, 'une autre phrase longue');
    const neuf = await appareil();
    await expect(reprendreCopie(neuf, ancienne, 'une autre phrase longue')).rejects.toThrow('Phrase secrète incorrecte');
    await reprendreCopie(neuf, recente, 'une autre phrase longue');
    await reprendreCopie(neuf, ancienne, PHRASE);
    expect((await contenu(neuf)).fiches).toEqual(avant.fiches);
  });

  it('reprend une copie qui contient plus de mille fichiers de sorties', async () => {
    const octets = new Uint8Array([1, 2, 3]).buffer, e = await empreinte(octets), l = Array.from({ length: 1_200 }, () => crypto.randomUUID());
    await source.fiches.bulkPut(l.map((id) => ({ id, type: 'activite' as const, champs: { sport: 'vtt', jour: '2026-05-01', creeLe: '2026-12-05T10:00:00.000Z' }, supprimeLe: null, modifieLe: '2026-12-05T10:00:00.000Z', versions: {}, rev: 0, purgee: false })));
    await source.livres.bulkPut(l.map((id) => ({ id, empreinte: e, octets })));
    const copie = await creerCopie(source, PHRASE), neuf = await appareil();
    expect(await verifierCopie(neuf, copie, PHRASE)).toMatchObject({ livres: 2, sorties: 1_200 });
    await reprendreCopie(neuf, copie, PHRASE);
    expect(await neuf.livres.count()).toBe(1_201);
  });

  it('reprend une vraie copie faite par la version publiée le 23 décembre 2026', async () => {
    const neuf = await appareil(), copie = readFileSync('tests/copie-2026-12-23.json', 'utf8');
    const r = await reprendreCopie(neuf, copie, PHRASE), c = await contenu(neuf);
    expect([r.ajoutees, new Set(c.fiches.map((f) => f.type)).size, c.livres.length, c.ouvrages.length, c.fichiers.length, c.nom]).toEqual([92, 46, 1, 1, 1, 'Camille']);
    // Rien n'est complété à la place de la personne : une valeur absente reste absente.
    expect(c.fiches.filter((f) => f.type === 'recurrent').some((f) => !('montantCentimes' in f.champs))).toBe(true);
  });

  it('reprend une copie du 24 décembre 2026, avec les consommations et les budgets qui recommencent', async () => {
    const neuf = await appareil(), r = await reprendreCopie(neuf, readFileSync('tests/copie-2026-12-24.json', 'utf8'), PHRASE), { fiches } = await contenu(neuf);
    expect([r.ajoutees, r.theme]).toEqual([fiches.length, 'sombre']);
    expect(fiches.some((f) => f.type === 'mouvement' && f.champs.consommation === true)).toBe(true);
    expect(fiches.some((f) => f.type === 'enveloppe' && f.champs.renouvele === true)).toBe(true);
    // Les fiches d'avant, sans ces champs, restent telles quelles.
    expect(fiches.some((f) => f.type === 'mouvement' && !('consommation' in f.champs))).toBe(true);
  });

  it('reprend une copie du 25 décembre 2026, d’avant l’heure de fin et les objectifs par semaine', async () => {
    const neuf = await appareil(), r = await reprendreCopie(neuf, readFileSync('tests/copie-2026-12-25.json', 'utf8'), PHRASE), { fiches } = await contenu(neuf);
    expect([r.ajoutees, r.theme]).toEqual([fiches.length, 'sombre']);
    // Rien n'est ajouté : ni fin, ni durée, ni objectif.
    expect(fiches.filter((f) => f.type === 'evenement').map((f) => 'heureFin' in f.champs)).toEqual([false, false]);
    expect(fiches.filter((f) => f.type === 'habitude').map((f) => [f.champs.rythme, 'foisParSemaine' in f.champs])).toEqual([['jour', false], ['jour', false]]);
  });
});
