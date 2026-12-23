import { expect, it } from 'vitest';
import { agenda, type Toutes } from '../src/partage/agenda.ts';
import { calculer } from '../src/partage/bilans.ts';
import { programme } from '../src/partage/programme.ts';
import { lister } from '../src/partage/recherche.ts';
import { SCHEMAS, type TypeFiche } from '../src/partage/types-fiches.ts';
import { adresseActuelle, BARRE, MENU } from '../src/web/modules.ts';

const creeLe = '2026-03-02T10:00:00.000Z', id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, jour = '2026-03-10';
const RETIREES = ['objectifs', 'idees', 'documents', 'noter', 'ensemble'];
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

it('le planning, le programme et la recherche les gardent, sans lien vers une page retirée', () => {
  const dates = agenda(T, jour, jour), jourMeme = programme(T, jour);
  expect(dates.map((l) => l.titre).sort()).toEqual(['Passeport', 'Rouler plus', 'Réviser le vélo', 'Sortie'].sort());
  expect(jourMeme.map((l) => l.titre).sort()).toEqual(['Marcher', 'Passeport', 'Rouler plus', 'Réviser le vélo', 'Sortie'].sort());
  expect(jourMeme.find((l) => l.titre === 'Sortie')!.detail).toContain('Rouler plus : 120');
  for (const l of [...dates, ...jourMeme, ...lister(T)]) expect(pages.has(l.page.split('/')[0]!), l.titre).toBe(true);
});

it('les bilans comptent toujours les anciennes idées et les habitudes', () => {
  const b = calculer(T, '2026-03-01', '2026-03-31', '2026-03-31');
  expect(b.idees).toBe(1);
  expect(b.habitudes).toEqual([expect.objectContaining({ nom: 'Marcher', fois: 1 })]);
});
