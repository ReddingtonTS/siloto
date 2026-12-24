import 'fake-indexeddb/auto';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { beforeEach, expect, it } from 'vitest';
import { BaseLocale, viderAppareil } from '../src/web/base-locale.ts';
import { lireFit } from '../src/web/fit.ts';
import { ouvrirCoffre, sortir, verrouiller } from '../src/web/sans-compte/coffre.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';
import { documentChiffre } from './document-chiffre.ts';

let tel: BaseLocale, pc: BaseLocale, n = 0;
const phrase = 'phrase du coffre-fort';
const lire = async (b: BaseLocale, id: string) => new TextDecoder().decode(await sortir(b, id));
/** La rubrique Documents est retirée : le fichier est posé tel qu'elle l'enregistrait. */
async function ajouter(b: BaseLocale, texte: string, avec = phrase) {
  const id = crypto.randomUUID(), contenu = new TextEncoder().encode(texte);
  await b.fichiers.add(await documentChiffre(id, avec, contenu));
  await ecrire(b, 'document', id, 'modifier', { nom: 'Bail', categorie: 'contrat', fichierNom: 'bail.pdf', mime: 'application/pdf', taille: contenu.length, creeLe: new Date().toISOString() });
  return id;
}

beforeEach(() => {
  verrouiller();
  tel = new BaseLocale(`coffre-tel${++n}`);
  pc = new BaseLocale(`coffre-pc${n}`);
});

it('relit un document conservé, referme, et ne rouvre qu’avec la bonne phrase', async () => {
  await expect(ouvrirCoffre(tel, phrase)).rejects.toThrow('n’ouvre aucun');
  const id = await ajouter(tel, 'Contenu privé');
  expect(new TextDecoder().decode((await tel.fichiers.get(id))!.donnees)).not.toContain('privé');
  await expect(sortir(tel, id)).rejects.toThrow('autre phrase');
  await expect(ouvrirCoffre(tel, 'une autre phrase')).rejects.toThrow('n’ouvre aucun');
  await expect(sortir(tel, id)).rejects.toThrow();
  await ouvrirCoffre(tel, phrase);
  expect(await lire(tel, id)).toBe('Contenu privé');
  verrouiller();
  await expect(sortir(tel, id)).rejects.toThrow('autre phrase');
});

it('voyage dans une copie et réunit deux coffres aux phrases différentes', async () => {
  const a = await ajouter(tel, 'Du téléphone');
  const b = await ajouter(pc, 'De l’ordinateur', 'phrase de l’ordinateur');
  expect(await reprendreCopie(pc, await creerCopie(tel, 'phrase de la copie'), 'phrase de la copie')).toEqual({ ajoutees: 1, remplacees: 0 });
  await ouvrirCoffre(pc, phrase);
  expect(await lire(pc, a)).toBe('Du téléphone');
  await expect(sortir(pc, b)).rejects.toThrow('autre phrase');
  await ouvrirCoffre(pc, 'phrase de l’ordinateur');
  expect(await lire(pc, b)).toBe('De l’ordinateur');
  expect(await lire(pc, a)).toBe('Du téléphone');
});

it('efface le fichier avec sa fiche', async () => {
  const id = await ajouter(tel, 'x');
  await ajouter(tel, 'y');
  await ecrire(tel, 'document', id, 'supprimer', {}, new Date('2026-01-01'));
  await purger(tel, new Date('2026-01-20'));
  expect(await tel.fichiers.count()).toBe(2);
  await purger(tel, new Date('2026-02-20'));
  expect(await tel.fichiers.count()).toBe(1);
  await viderAppareil(tel, true);
  expect(await tel.fichiers.count()).toBe(0);
});

it('lit une sortie FIT et laisse vide ce qui manque', async () => {
  const debut = new Date('2026-03-02T08:00:00Z');
  const fit = (...champs: [number: number, type: FitBaseType, valeur: number][]) => {
    const taille = (t: FitBaseType) => (t === FitBaseType.Enum ? 1 : t === FitBaseType.Uint16 ? 2 : 4), quand = FitEncoder.toFitTimestamp(debut);
    const message = (l: typeof champs) => l.map(([number, baseType, value]) => ({ number, size: taille(baseType), baseType, value }));
    const octets = new FitEncoder().writeMessage(0, message([[0, FitBaseType.Enum, 4]])).writeMessage(18, message([[253, FitBaseType.Uint32, quand], [2, FitBaseType.Uint32, quand], ...champs])).close();
    return octets.slice().buffer;
  };
  expect(await lireFit(fit([5, FitBaseType.Enum, 2], [8, FitBaseType.Uint32, 3_600_000], [9, FitBaseType.Uint32, 2_512_300], [22, FitBaseType.Uint16, 310])))
    .toEqual([{ distanceM: 25_123, dureeS: 3600, deniveleM: 310, debutLe: debut.toISOString(), nom: null, sport: 'cycling' }]);
  expect(await lireFit(fit([5, FitBaseType.Enum, 11]))).toMatchObject([{ distanceM: null, dureeS: null, deniveleM: null, sport: 'walking' }]);
  await expect(lireFit(new TextEncoder().encode('bonjour').buffer as ArrayBuffer)).rejects.toThrow('lisible');
});
