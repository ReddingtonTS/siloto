import { expect, it } from 'vitest';
import { archiver, type Anciennes } from '../src/partage/archive.ts';
import { agenda, type Toutes } from '../src/partage/agenda.ts';
import { calculer } from '../src/partage/bilans.ts';
import { programme } from '../src/partage/programme.ts';
import { lister } from '../src/partage/recherche.ts';
import { SCHEMAS, type TypeFiche } from '../src/partage/types-fiches.ts';
import { adresseActuelle, BARRE, MENU } from '../src/web/modules.ts';

const creeLe = '2026-03-02T10:00:00.000Z', id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, jour = '2026-03-10';
const PROPOSEE = '00000000-0000-8000-8002-000000000001';
const RETIREES = ['corps', 'objectifs', 'idees', 'documents', 'noter', 'ensemble'];
const T = {
  objectif: [{ id: id(1), champs: { nom: 'Rouler plus', horizon: '6', debut: '2026-01-01', fin: jour, cible: 500, unite: 'km', statut: 'actif', creeLe } }],
  avancee: [{ id: id(2), champs: { objectifId: id(1), jour: '2026-03-01', valeur: 120, creeLe } }],
  etape: [{ id: id(3), champs: { parentId: id(1), titre: 'Réviser le vélo', jour, creeLe } }],
  habitude: [{ id: id(4), champs: { nom: 'Marcher', rythme: 'jour', creeLe } }],
  pointage: [{ id: id(5), champs: { habitudeId: id(4), jour, fait: true } }],
  idee: [{ id: id(6), champs: { texte: 'Potager', creeLe } }],
  document: [{ id: id(7), champs: { nom: 'Passeport', categorie: 'personnel', echeance: jour, fichierNom: 'p.png', mime: 'image/png', taille: 3, creeLe } }],
  evenement: [{ id: id(8), champs: { titre: 'Sortie', jour, genre: 'sport', repetition: 'jamais', objectifId: id(1), creeLe } }],
  reglageAccueil: [{ id: id(9), champs: { blocs: ['idees', 'objectifs'], connus: ['idees', 'objectifs'], raccourcis: ['idee', 'document'] } }],
} satisfies Toutes;
const pages = new Set(MENU.map((m) => m.page));

it('les rubriques retirées quittent les menus, et leurs anciennes adresses mènent à une page qui existe', () => {
  for (const r of RETIREES) {
    expect(pages.has(r)).toBe(false);
    expect(BARRE.some(([p]) => p === r)).toBe(false);
    for (const a of [r, `${r}/${id(1)}`]) expect(pages.has(adresseActuelle(a).split('/')[0]!)).toBe(true);
  }
  for (const p of ['', 'bilans', 'calendrier', 'religion/jeunes', 'finances/dons', 'projets', 'famille']) expect(adresseActuelle(p)).toBe(p);
});

it('les fiches de ces rubriques restent valables, donc une ancienne copie aussi', () => {
  for (const [type, l] of Object.entries(T)) for (const f of l) expect(SCHEMAS[type as TypeFiche].safeParse(f.champs).success, type).toBe(true);
});

it('idées et objectifs ne paraissent plus au planning, au programme ni dans la recherche', () => {
  const dates = agenda(T, jour, jour), jourMeme = programme(T, jour);
  expect(dates.map((l) => l.titre).sort()).toEqual(['Passeport', 'Sortie']);
  expect(jourMeme.map((l) => l.titre).sort()).toEqual(['Marcher', 'Passeport', 'Sortie']);
  expect(jourMeme.find((l) => l.titre === 'Sortie')!.detail).not.toContain('Rouler plus');
  expect(lister(T).map((l) => l.titre).sort()).toEqual(['Marcher', 'Sortie']);
  // L'échéance d'un document reste une date du planning, sans raccourci vers les Réglages.
  for (const l of [...dates, ...jourMeme, ...lister(T)]) expect(l.page, l.titre).not.toBe('reglages');
});

it('la corbeille les montre encore, pour pouvoir les restaurer', () => {
  expect(lister(T, T, true).map((l) => l.titre)).toEqual(expect.arrayContaining(['Potager', 'Rouler plus', 'Passeport']));
});

it("l'archive reprend tout, étapes, avancées et corbeille comprises", () => {
  const g = (type: 'idee' | 'objectif' | 'avancee' | 'etape' | 'document') => T[type].map((f) => ({ ...f, supprimee: type === 'idee' }));
  const texte = archiver({ idee: g('idee'), objectif: g('objectif'), avancee: g('avancee'), etape: g('etape'), document: g('document'), projet: [], dhikr: [{ id: id(1), champs: { nom: 'Mon invocation', texte: 'Le matin', compte: 3, source: 'Mon livre', creeLe }, supprimee: false }], dhikrJour: [{ id: id(2), champs: { dhikr: id(1), jour, compte: 6 }, supprimee: false }, { id: id(3), champs: { dhikr: PROPOSEE, jour, compte: 33 }, supprimee: false }, { id: id(4), champs: { dhikr: PROPOSEE, jour: '2026-03-11', compte: 0 }, supprimee: false }], mesure: [{ id: id(1), champs: { jour, poidsG: 70_000, sommeilMin: 450, tailleMm: 852 }, supprimee: false }, { id: id(2), champs: { jour, poidsG: 70_000 }, supprimee: false }] } as unknown as Anciennes);
  for (const x of ['IDÉES (1)', 'Potager (dans la corbeille)', 'OBJECTIFS (1)', 'Cible : 500 km', 'Avancée du 01/03/2026 : 120 km', 'Étape : Réviser le vélo, à faire', 'DOCUMENTS (1)', 'Fichier : p.png', 'Échéance : 10/03/2026', 'INVOCATIONS (2)', 'Mon invocation', 'Texte : Le matin', 'Compté le 10/03/2026 : 6', 'Subḥāna Llāh', 'Source : Sahih Muslim 597', 'Compté le 10/03/2026 : 33', 'SOMMEIL ET MENSURATIONS (1)', 'Sommeil : 7 h 30', 'Tour de taille : 85,2 cm']) expect(texte).toContain(x);
  expect(texte).not.toContain('11/03/2026');
  expect(texte).not.toMatch(/undefined|null/);
});

it('les bilans comptent toujours les anciennes idées et les habitudes', () => {
  const b = calculer(T, '2026-03-01', '2026-03-31', '2026-03-31');
  expect(b.idees).toBe(1);
  expect(b.habitudes).toEqual([expect.objectContaining({ nom: 'Marcher', fois: 1 })]);
});
