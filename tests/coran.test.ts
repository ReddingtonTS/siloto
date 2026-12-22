import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import type { Toutes } from '../src/partage/agenda.ts';
import { rang, SOURATES, VERSETS } from '../src/partage/coran.ts';
import { aConfirmer, enAttente, idPage, idSignet, objectifsPages, pageReprise, seances, suites } from '../src/partage/lecture-coran.ts';
import { bornes, pageDuRang, pageDuVerset, PAGES, passages, passagesReunis, positionPage, versetDuRang } from '../src/partage/mushaf.ts';
import { avancement, programme } from '../src/partage/programme.ts';
import { verifierFiche, type PageCoran } from '../src/partage/types-fiches.ts';
import empreintes from '../src/web/coran/empreintes.json' with { type: 'json' };

const sha = (d: Buffer | string) => createHash('sha256').update(d).digest('hex');
const fichier = (n: number) => readFileSync(`public/coran/mushaf-1441h/${String(n).padStart(3, '0')}.page`);

it('chaque fichier coranique publié est celui qui a été contrôlé', () => {
  expect(readdirSync('public/coran/mushaf-1441h')).toHaveLength(604);
  expect(empreintes.mushaf.pages).toHaveLength(604);
  expect(new Set(empreintes.mushaf.pages).size).toBe(604);
  for (let n = 1; n <= PAGES; n++) expect(sha(fichier(n)), `page ${n}`).toBe(empreintes.mushaf.pages[n - 1]);
  expect(sha(empreintes.mushaf.pages.join('\n'))).toBe(empreintes.mushaf.empreinte);
  for (const t of ['french_rashid', 'french_hameedullah'] as const) {
    const d = readFileSync(`public/coran/traductions/${t}.page`);
    expect(sha(d)).toBe(empreintes[t].empreinte);
    expect(JSON.parse(gunzipSync(d).toString())).toHaveLength(VERSETS);
  }
});

it('une page ne contient que des tracés, sans script ni lien', () => {
  for (const n of [1, 7, 50, 293, 604]) {
    const t = gunzipSync(fichier(n)).toString();
    expect(new Set([...t.matchAll(/<\/?([a-zA-Z]+)/g)].map((x) => x[1]))).toEqual(new Set(['svg', 'g', 'path']));
    expect(t).not.toMatch(/ on\w+=|href|<!|javascript/i);
  }
});

it('la pagination couvre chaque verset une seule fois', () => {
  let attendu = 1;
  for (let p = 1; p <= PAGES; p++) {
    const [a, z] = bornes(p);
    expect(a).toBe(attendu);
    expect(z).toBeGreaterThanOrEqual(a);
    expect(passages(p).reduce((t, x) => t + x.a - x.de + 1, 0)).toBe(z - a + 1);
    attendu = z + 1;
  }
  expect(attendu).toBe(VERSETS + 1);
  for (const s of SOURATES) expect(versetDuRang(rang(s.numero, s.versets))).toEqual({ sourate: s.numero, verset: s.versets });
  expect([pageDuVerset(1, 1), pageDuVerset(2, 1), pageDuVerset(2, 255), pageDuVerset(18, 1), pageDuVerset(36, 1), pageDuVerset(114, 6)]).toEqual([1, 2, 42, 293, 440, 604]);
  // Édition de 1441 H : la page 121 commence au verset 5:78.
  expect(passages(121)[0]).toEqual({ sourate: 5, de: 78, a: 83 });
  expect([positionPage(0), positionPage(7), positionPage(VERSETS)]).toEqual([0, 1, 604]);
  expect(pageDuRang(8)).toBe(2);
  expect(passagesReunis([2, 3, 604])).toEqual([{ sourate: 2, de: 1, a: 16 }, { sourate: 112, de: 1, a: 4 }, { sourate: 113, de: 1, a: 5 }, { sourate: 114, de: 1, a: 6 }]);
});

const J = '2026-12-22', creeLe = '2026-12-22T08:00:00Z';
const vue = (page: number, jour = J, plus: Partial<PageCoran> = { parcourue: true, lue: true }): PageCoran => ({ jour, page, creeLe, ...plus });
const mettre = (l: PageCoran[]) => l.map((champs) => ({ id: idPage(champs.jour, champs.page), champs }));

it('distingue consultée, parcourue et lue, sans double compte', () => {
  const l = [vue(12), vue(13), vue(14, J, {}), vue(15, J, { lue: true }), vue(16, J, { parcourue: true }), vue(12, '2026-12-21'), vue(20, '2026-12-01'), vue(12, '2026-12-01')];
  expect(objectifsPages(l, { objectifJour: 5, objectifMois: 100 }, J).map((o) => [o.vise, o.fait])).toEqual([[5, 3], [null, 3], [100, 4]]);
  expect(seances(l)[0]).toEqual({ jour: J, parcourues: [12, 13, 15, 16], consultees: [14], lues: [12, 13, 15] });
  expect(suites([12, 13, 14, 20, 30, 31])).toBe('12 à 14, 20, 30, 31');
  for (const p of l) expect(verifierFiche('pageCoran', p).ok).toBe(true);
  expect(verifierFiche('pageCoran', vue(605)).ok).toBe(false);
  expect(verifierFiche('reglageCoran', { page: 3, papier: 'nuit', zoom: 150, traduction: null }).ok).toBe(true);
  expect(verifierFiche('signetCoran', { page: 3, creeLe }).ok).toBe(true);
  expect(idSignet(3)).not.toBe(idPage(J, 3));
});

it('reprend à la dernière page confirmée, jamais à une page seulement ouverte', () => {
  const l = [vue(12), vue(13), vue(300, J, { parcourue: true }), vue(400, J, {})], r = (page: number, pageLe: string) => ({ page, pageLe });
  expect(pageReprise([vue(300, J, { parcourue: true })], r(300, creeLe))).toBeNull();
  expect(pageReprise(l, r(12, creeLe))).toBe(12);
  // Réglage écrit par une première version : la page ouverte n'a pas été confirmée.
  expect(pageReprise(l, r(300, creeLe))).toBe(13);
  expect(pageReprise(l, { page: null, pageLe: null })).toBe(13);
  // Une copie apporte une confirmation d'un jour plus récent que celle retenue ici.
  expect(pageReprise([vue(12, '2026-12-20'), vue(40)], r(12, '2026-12-20T08:00:00Z'))).toBe(40);
  // Une page d'hier confirmée ce matin est bien la dernière confirmée.
  expect(pageReprise([vue(12, '2026-12-21'), vue(9, '2026-12-20')], r(12, creeLe))).toBe(12);
});

it('ne propose à la confirmation que les pages parcourues sans réponse, aujourd’hui ou hier', () => {
  const sans = { parcourue: true };
  expect([sans, { parcourue: true, lue: false }, { parcourue: true, lue: true }, {}].map((x) => aConfirmer(vue(1, J, x)))).toEqual([true, false, false, false]);
  expect(enAttente([vue(16, J, sans), vue(12, J, sans), vue(13, J, {}), vue(3, '2026-12-21', sans)], J)).toEqual({ jour: J, pages: [12, 16] });
  expect(enAttente([vue(3, '2026-12-21', sans)], J)).toEqual({ jour: '2026-12-21', pages: [3] });
  expect(enAttente([vue(3, '2026-12-20', sans)], J)).toBeNull();
});

it('le programme du jour avance avec les pages confirmées', () => {
  const ev = (id: string, quantite: number | null, unite: 'pages' | 'versets' | null = 'pages') => ({ id, champs: { titre: id, jour: J, genre: 'coran', repetition: 'jamais', quantite, unite, creeLe } });
  const lire = (t: Toutes) => programme(t, J).map((p) => [p.id, avancement(p), p.etat, p.page]);
  expect(lire({ evenement: [ev('a', 5)], pageCoran: mettre([vue(9, J, {}), vue(10, J, { parcourue: true }), vue(9, '2026-12-21')]) })).toEqual([['a', '5 pages', 'aFaire', 'lire']]);
  expect(lire({ evenement: [ev('a', 5)], pageCoran: mettre([vue(3), vue(4), vue(5)]) })).toEqual([['a', '3 sur 5 pages', 'enCours', 'lire']]);
  expect(lire({ evenement: [ev('a', 2), ev('b', 2)], pageCoran: mettre([vue(3), vue(4), vue(5)]) }).map((x) => x[1])).toEqual(['2 sur 2 pages', '1 sur 2 pages']);
  expect(lire({ evenement: [ev('a', 20, 'versets')], pageCoran: mettre([vue(1), vue(2)]) })[0]![1]).toBe('12 sur 20 versets');
  expect(lire({ evenement: [ev('a', null)], pageCoran: mettre([vue(3)]) })[0]![2]).toBe('realise');
  // Repère et lecteur le même jour : la même lecture n'est pas additionnée.
  const lecture = [{ id: 'x', champs: { jour: '2026-12-20', sourate: 1, verset: 7, creeLe } }, { id: 'y', champs: { jour: J, sourate: 2, verset: 16, creeLe } }];
  expect(lire({ evenement: [ev('a', 5)], lecture, pageCoran: mettre([vue(2), vue(3)]) })[0]![1]).toBe('2 sur 5 pages');
  // Une page déjà parcourue la veille n'est pas recomptée par le repère du jour.
  expect(lire({ evenement: [ev('a', 5)], lecture, pageCoran: mettre([vue(2, '2026-12-21')]) })[0]![1]).toBe('1 sur 5 pages');
});
