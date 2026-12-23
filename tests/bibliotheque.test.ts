import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { idLecture, idLivre, lignesDePage, pourcentage } from '../src/partage/bibliotheque.ts';
import { chercher } from '../src/partage/ouvrage.ts';
import { verifierFiche } from '../src/partage/types-fiches.ts';
import { BaseLocale } from '../src/web/base-locale.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, empreinte, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';

const phrase = 'quatre mots sans lien', le = (j: number) => new Date(Date.UTC(2026, 11, j, 8));
let a: BaseLocale, b: BaseLocale, n = 0;
beforeEach(() => { a = new BaseLocale(`biblio-a${++n}`); b = new BaseLocale(`biblio-b${n}`); });

async function poser(base: BaseLocale, page: number, jour: number) {
  const octets = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7) % 256).buffer, e = await empreinte(octets), id = idLivre(e);
  await base.livres.put({ id, empreinte: e, octets });
  await base.apercus.put({ id, formats: [[1, 2]], texte: false });
  await ecrire(base, 'livre', id, 'modifier', { titre: 'Inventé', auteur: 'Essai', categorie: 'hadith', pages: 10, octets: 70_000, nomFichier: 'x.pdf', empreinte: e, creeLe: le(1).toISOString() }, le(1));
  await ecrire(base, 'lectureOuvrage', idLecture(e), 'modifier', { ouvrage: id, page, haut: 0.25, luLe: le(jour).toISOString() }, le(jour));
  return { id, e };
}

it('une copie rend le PDF à l’octet près, sans doublon, avec la position la plus récente', async () => {
  const { id, e } = await poser(a, 4, 5);
  await poser(b, 9, 3);
  await b.livres.clear();
  await reprendreCopie(b, await creerCopie(a, phrase), phrase);
  expect(await b.livres.count()).toBe(1);
  expect(await empreinte((await b.livres.get(id))!.octets)).toBe(e);
  expect(await b.fiches.count()).toBe(2);
  expect((await b.fiches.get(idLecture(e)))!.champs.page).toBe(4);
});

it('refuse toute la copie si un PDF n’est plus identique à son original', async () => {
  const { id } = await poser(a, 1, 2);
  await a.livres.update(id, { octets: new Uint8Array([1, 2, 3]).buffer });
  await expect(reprendreCopie(b, await creerCopie(a, phrase), phrase)).rejects.toThrow("n'est pas identique à son original");
  expect([await b.fiches.count(), await b.livres.count()]).toEqual([0, 0]);
});

it('garde le PDF 30 jours dans la corbeille, puis l’efface', async () => {
  const { id } = await poser(a, 1, 2);
  await ecrire(a, 'livre', id, 'supprimer', {}, le(3));
  await purger(a, le(20));
  expect(await a.livres.count()).toBe(1);
  await purger(a, le(40));
  expect([await a.livres.count(), await a.apercus.count()]).toEqual([0, 0]);
});

it('calcule une position consultée, et 100 % seulement à la fin', () => {
  expect([[1, 116], [58, 116], [115, 116], [116, 116], [1, 1], [999, 1000]].map(([p, t]) => pourcentage(p!, t!))).toEqual([1, 50, 99, 100, 100, 99]);
});

it('cherche dans les lignes du PDF, sans tenir compte des accents', () => {
  const f = (texte: string, y: number, fin = false) => ({ texte, x: 0, y, corps: 10, largeur: 20, fin });
  const lignes = lignesDePage({ largeur: 100, hauteur: 200, fragments: [f('Une prem', 150), f('ière ligne', 150, true), f(' ', 130), f('Une autre', 100, true)] });
  expect(lignes).toEqual([{ t: 'Une première ligne', haut: expect.closeTo(0.2) }, { t: 'Une autre', haut: expect.closeTo(0.45) }]);
  expect(chercher({ textes: [[], lignes] }, 'PREMIERE')).toMatchObject([{ page: 2, mot: 'première' }]);
});

it('refuse une fiche de livre sans auteur ou dans une catégorie inconnue', () => {
  const c = { titre: 'T', auteur: 'A', categorie: 'autre', pages: 1, octets: 1, nomFichier: 'x.pdf', empreinte: 'a'.repeat(64), creeLe: le(1).toISOString() };
  expect(verifierFiche('livre', c).ok).toBe(true);
  expect(verifierFiche('livre', { ...c, auteur: ' ' }).ok).toBe(false);
  expect(verifierFiche('livre', { ...c, categorie: 'x' }).ok).toBe(false);
});

it('la mise à jour de la base garde tout ce qui était sur l’appareil', async () => {
  const nom = `biblio-avant${n}`, avant = new Dexie(nom);
  avant.version(3).stores({ fiches: 'id, type', file: '++ordre, ficheId, opId', conflits: 'id, ficheId', meta: 'cle', fichiers: 'id', ouvrages: 'cle' });
  await avant.table('fiches').put({ id: 'f', type: 'idee' });
  await avant.table('ouvrages').put({ cle: 'cours', octets: new Uint8Array([1, 2]).buffer });
  avant.close();
  const apres = new BaseLocale(nom);
  expect([await apres.fiches.count(), (await apres.ouvrages.get('cours'))!.octets.byteLength, await apres.livres.count()]).toEqual([1, 2, 0]);
});
