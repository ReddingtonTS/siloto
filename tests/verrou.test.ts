import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { BaseLocale, lireFiches, viderAppareil } from '../src/web/base-locale.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, empreinte, reprendreCopie, verifierCopie } from '../src/web/sans-compte/sauvegarde.ts';
import { cleOuverte, donnerCle, estOuvert } from '../src/web/verrou/chiffrement.ts';
import { rouvrir } from '../src/web/verrou/rafraichir.ts';
import { changerPhrase, creerVerrou, ouvrirVerrou } from '../src/web/verrou/verrou.ts';

const PHRASE = 'quatre mots sans lien', id = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a01', livre = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a02';
let n = 0, nom: string, b: BaseLocale;
const depense = { sens: 'depense', montantCentimes: 4321, jour: '2026-12-05', libelle: 'Chaussures secrètes', creeLe: '2026-12-05T10:00:00Z' };
const octets = () => new TextEncoder().encode('%PDF contenu confidentiel').buffer as ArrayBuffer;

/** La même base, lue sans Siloto : ce que verrait une personne qui fouille l'appareil. */
async function brute() {
  const d = await new Dexie(nom).open(), r: Record<string, Record<string, unknown>[]> = {};
  for (const t of d.tables) r[t.name] = await t.toArray();
  d.close();
  return r;
}
const texte = (o: unknown) => JSON.stringify(o, (_, v: unknown) => (v instanceof Uint8Array ? new TextDecoder('latin1').decode(v) : v instanceof ArrayBuffer ? new TextDecoder('latin1').decode(new Uint8Array(v)) : v));

beforeEach(async () => {
  donnerCle(null);
  b = new BaseLocale(nom = `verrou-${n++}`, true);
  await creerVerrou(b, PHRASE);
  await ecrire(b, 'mouvement', id, 'modifier', depense);
  await b.livres.put({ id: livre, empreinte: await empreinte(octets()), octets: octets() });
  await b.meta.put({ cle: 'nom', valeur: 'Camille' });
});

describe('données chiffrées sur l’appareil', () => {
  it('ne laisse rien de lisible dans la base, sauf identifiants et types', async () => {
    const r = await brute();
    expect(texte(r)).not.toMatch(/Chaussures|4321|2026-12|confidentiel|Camille|montant/);
    expect(Object.keys(r.fiches![0]!).sort()).toEqual(['_c', 'id', 'type']);
  });

  it('se lit, se filtre, se modifie et se vide comme avant', async () => {
    expect((await lireFiches(b, 'mouvement'))[0]!.champs).toEqual(depense);
    expect(await b.fiches.filter((f) => f.champs.libelle === 'Chaussures secrètes').count()).toBe(1);
    expect(await b.fiches.filter((f) => f.type === 'mouvement').primaryKeys()).toEqual([id]);
    expect((await b.fiches.bulkGet([id, livre])).map((f) => f?.id)).toEqual([id, undefined]);
    expect(new Uint8Array((await b.livres.get(livre))!.octets)).toEqual(new Uint8Array(octets()));
    await b.livres.update(livre, { empreinte: 'x' });
    expect(await b.livres.get(livre)).toMatchObject({ id: livre, empreinte: 'x' });
    expect(new Uint8Array((await b.livres.get(livre))!.octets)).toEqual(new Uint8Array(octets()));
    await ecrire(b, 'mouvement', id, 'supprimer');
    await purger(b, new Date(Date.now() + 40 * 86_400_000));
    expect(await b.fiches.count()).toBe(0);
  });

  it('refuse de lire et d’écrire sans la phrase', async () => {
    donnerCle(null);
    await expect(b.fiches.toArray()).rejects.toThrow('verrouillé');
    await expect(ecrire(b, 'mouvement', livre, 'modifier', depense)).rejects.toThrow('verrouillé');
    await expect(ouvrirVerrou(b, 'une autre phrase longue')).rejects.toThrow('pas la bonne');
    await expect(b.fiches.toArray()).rejects.toThrow('verrouillé');
    await ouvrirVerrou(b, PHRASE);
    expect(await b.fiches.count()).toBe(1);
    expect((await lireFiches(b, 'mouvement'))[0]!.champs.montantCentimes).toBe(4321);
  });

  it('change de phrase sans toucher aux données', async () => {
    const avant = (await brute()).fiches;
    await expect(changerPhrase(b, 'pas la bonne phrase', 'une nouvelle phrase longue')).rejects.toThrow('pas la bonne');
    await expect(changerPhrase(b, PHRASE, 'courte')).rejects.toThrow('12 caractères');
    await changerPhrase(b, PHRASE, 'une nouvelle phrase longue');
    expect((await brute()).fiches).toEqual(avant);
    donnerCle(null);
    await expect(ouvrirVerrou(b, PHRASE)).rejects.toThrow('pas la bonne');
    await ouvrirVerrou(b, 'une nouvelle phrase longue');
    expect((await lireFiches(b, 'mouvement'))[0]!.champs).toEqual(depense);
  });

  it('rouvre après un rafraîchissement avec la bonne clé, et avec elle seulement', async () => {
    const cle = cleOuverte();
    donnerCle(null);
    for (const x of [null, undefined, 'texte', new Uint8Array(32), new Uint8Array(5)]) { expect(await rouvrir(b, x)).toBe(false); expect(estOuvert()).toBe(false); }
    expect(await rouvrir(b, cle)).toBe(true);
    expect((await lireFiches(b, 'mouvement'))[0]!.champs).toEqual(depense);
    donnerCle(null);
    const vide = new BaseLocale(`verrou-${n++}`, true);
    expect(await rouvrir(vide, cle)).toBe(false);
  });

  it('ne remplace jamais un verrou existant', async () => {
    await expect(creerVerrou(b, 'une nouvelle phrase longue')).rejects.toThrow('existe déjà');
  });

  it('refuse une ligne modifiée, déplacée ou écrite en clair', async () => {
    const d = await new Dexie(nom).open(), t = d.table('fiches'), l = (await t.get(id)) as { _c: Uint8Array[] };
    await t.put({ ...l, id: livre });
    await expect(b.fiches.get(livre)).rejects.toThrow();
    await t.put({ id: livre, type: 'mouvement', champs: depense });
    await expect(b.fiches.get(livre)).rejects.toThrow('pas chiffrée');
    const abime = l._c[0]!.slice(); abime[40]! ^= 1;
    await t.put({ ...l, id, _c: [abime] });
    await expect(b.fiches.get(id)).rejects.toThrow();
    d.close();
  });

  it('reprend une copie faite par la version sans connexion, et inversement', async () => {
    const ancienne = new BaseLocale(`ancienne-${n}`, false), autre = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0a03';
    await ecrire(ancienne, 'mouvement', autre, 'modifier', { ...depense, libelle: 'Ancienne dépense' });
    await ancienne.livres.put({ id: autre, empreinte: await empreinte(octets()), octets: octets() });
    await reprendreCopie(b, await creerCopie(ancienne, 'phrase de la copie'), 'phrase de la copie');
    expect((await lireFiches(b, 'mouvement')).map((f) => f.champs.libelle).sort()).toEqual(['Ancienne dépense', 'Chaussures secrètes']);
    expect(texte(await brute())).not.toMatch(/Ancienne dépense/);
    await reprendreCopie(ancienne, await creerCopie(b, 'phrase de la copie'), 'phrase de la copie');
    expect((await lireFiches(ancienne, 'mouvement')).length).toBe(2);
  });

  it('après effacement, repart d’une phrase neuve', async () => {
    await viderAppareil(b, true);
    donnerCle(null);
    await creerVerrou(b, 'une nouvelle phrase longue');
    expect(await b.fiches.count()).toBe(0);
  });
});

it('la version sans connexion n’est pas chiffrée et ne change pas', async () => {
  donnerCle(null);
  const c = new BaseLocale(nom = `clair-${n++}`, false);
  await ecrire(c, 'mouvement', id, 'modifier', depense);
  expect((await brute()).fiches![0]).toMatchObject({ id, champs: depense });
});

describe('vérifier une copie sans la reprendre', () => {
  it('dit ce qu’elle contient et ce qui lui manque, sans rien écrire', async () => {
    const copie = await creerCopie(b, 'phrase de la copie');
    expect(await verifierCopie(b, copie, 'phrase de la copie')).toEqual({ creeLe: expect.any(String), parType: { mouvement: 1 }, corbeille: 0, livres: 1, documents: 0, manquants: 0 });
    await ecrire(b, 'projet', crypto.randomUUID(), 'modifier', { nom: 'Ajouté après', statut: 'actif', creeLe: '2026-12-06T10:00:00Z' });
    expect((await verifierCopie(b, copie, 'phrase de la copie')).manquants).toBe(1);
    const vide = new BaseLocale(`verrou-${n++}`, true);
    expect((await verifierCopie(vide, copie, 'phrase de la copie')).parType).toEqual({ mouvement: 1 });
    expect([await vide.fiches.count(), await vide.livres.count(), await vide.meta.count()]).toEqual([0, 0, 0]);
    await expect(verifierCopie(b, copie, 'mauvaise phrase')).rejects.toThrow('Phrase secrète incorrecte');
    await expect(verifierCopie(b, copie.replace(/"donnees":"..../, '"donnees":"AAAA'), 'phrase de la copie')).rejects.toThrow('fichier abîmé');
  });
});
