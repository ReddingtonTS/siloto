import 'fake-indexeddb/auto';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { beforeEach, expect, it } from 'vitest';
import { BaseLocale, viderAppareil } from '../src/web/base-locale.ts';
import { lireFit } from '../src/web/fit.ts';
import { ouvrirCoffre, ranger, sortir, verrouiller } from '../src/web/sans-compte/coffre.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';

let tel: BaseLocale, pc: BaseLocale, n = 0;
const phrase = 'phrase du coffre-fort';
const fichier = (texte: string) => new File([texte], 'bail.pdf', { type: 'application/pdf' });
const lire = async (b: BaseLocale, id: string) => new TextDecoder().decode(await sortir(b, id));
async function ajouter(b: BaseLocale, texte: string) {
  const id = crypto.randomUUID();
  await ranger(b, id, fichier(texte), { nom: 'Bail', categorie: 'contrat' });
  return id;
}

beforeEach(() => {
  verrouiller();
  tel = new BaseLocale(`coffre-tel${++n}`);
  pc = new BaseLocale(`coffre-pc${n}`);
});

it('chiffre, referme, et ne rouvre qu’avec la bonne phrase', async () => {
  await expect(ajouter(tel, 'x')).rejects.toThrow('refermé');
  expect(await tel.fiches.count()).toBe(0);
  await ouvrirCoffre(tel, phrase);
  const id = await ajouter(tel, 'Contenu privé');
  expect(await lire(tel, id)).toBe('Contenu privé');
  expect(new TextDecoder().decode((await tel.fichiers.get(id))!.donnees)).not.toContain('privé');
  verrouiller();
  await expect(sortir(tel, id)).rejects.toThrow('autre phrase');
  await expect(ouvrirCoffre(tel, 'une autre phrase')).rejects.toThrow('n’ouvre aucun');
  await expect(sortir(tel, id)).rejects.toThrow();
  await ouvrirCoffre(tel, phrase);
  expect(await lire(tel, id)).toBe('Contenu privé');
  await expect(ranger(tel, crypto.randomUUID(), new File([new Uint8Array(10_000_001)], 'gros'), {})).rejects.toThrow('10 Mo');
  expect(await tel.fichiers.count()).toBe(1);
});

it('voyage dans une copie et réunit deux coffres aux phrases différentes', async () => {
  await ouvrirCoffre(tel, phrase);
  const a = await ajouter(tel, 'Du téléphone');
  verrouiller();
  await ouvrirCoffre(pc, 'phrase de l’ordinateur');
  const b = await ajouter(pc, 'De l’ordinateur');
  verrouiller();
  expect(await reprendreCopie(pc, await creerCopie(tel, 'phrase de la copie'), 'phrase de la copie')).toEqual({ ajoutees: 1, remplacees: 0 });
  await ouvrirCoffre(pc, phrase);
  expect(await lire(pc, a)).toBe('Du téléphone');
  await expect(sortir(pc, b)).rejects.toThrow('autre phrase');
  await ouvrirCoffre(pc, 'phrase de l’ordinateur');
  expect(await lire(pc, b)).toBe('De l’ordinateur');
  expect(await lire(pc, a)).toBe('Du téléphone');
});

it('efface le fichier avec sa fiche', async () => {
  await ouvrirCoffre(tel, phrase);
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
    .toEqual({ distanceM: 25_123, dureeS: 3600, deniveleM: 310, debutLe: debut.toISOString(), nom: null, sport: 'cycling' });
  expect(await lireFit(fit([5, FitBaseType.Enum, 11]))).toMatchObject({ distanceM: null, dureeS: null, deniveleM: null, sport: 'walking' });
  await expect(lireFit(new TextEncoder().encode('bonjour').buffer as ArrayBuffer)).rejects.toThrow('lisible');
});
