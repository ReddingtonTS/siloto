import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { SOURATES, VERSETS } from '../src/partage/coran.ts';
import { aReviser, avancement, confirmer, idVerset, lireMinutage, morceaux, pasSuivant, progression, progressions, versetsMaitrises, type Plan, type Position } from '../src/partage/memorisation.ts';
import { verifierFiche, type EtatVerset, type VersetMemo } from '../src/partage/types-fiches.ts';
import { disponible, RECITATEURS, recitateurDe } from '../src/web/audio/recitateurs.ts';
import empreintes from '../src/web/coran/empreintes.json' with { type: 'json' };

const J = '2026-12-22';
const v = (sourate: number, verset: number, etat: EtatVerset | null, plus: Partial<VersetMemo> = {}): VersetMemo => ({ sourate, verset, etat, le: J, ...plus });

it('le texte de Tanzil est complet, dans l’ordre, et garde sa notice', () => {
  const d = readFileSync('public/coran/textes/tanzil-uthmani.page'), x = gunzipSync(d).toString();
  expect(createHash('sha256').update(d).digest('hex')).toBe(empreintes.tanzil.empreinte);
  expect(x).toContain('PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK');
  const l = x.split('<sura ').slice(1).map((s) => [...s.matchAll(/<aya index="(\d+)" text="([^"]+)"/g)]);
  expect(l.map((s) => s.length)).toEqual(SOURATES.map((s) => s.versets));
  for (const s of l) expect(s.map((m) => Number(m[1]))).toEqual(s.map((_, i) => i + 1));
  expect(l.flat()).toHaveLength(VERSETS);
  // La mise en page coupe aux espaces : remis bout à bout, chaque verset est identique, et aucun signe de pause ne commence un morceau.
  for (const [, , t] of l.flat()) { const m = morceaux(t!); expect(m.join(' ')).toBe(t); expect(m.some((x) => /^[\u06D6-\u06ED]/.test(x))).toBe(false); }
  // Une basmala à part avant chaque sourate, sauf la première, où elle est un verset, et la neuvième.
  expect([...x.matchAll(/bismillah=/g)]).toHaveLength(112);
});

/** Déroule une écoute entière : « verset.passage ». */
const derouler = (p: Partial<Plan>, max = 40) => {
  const plan: Plan = { de: 1, a: 3, total: 5, mode: 'plage', fois: 1, continuer: false, ...p }, r: string[] = [];
  for (let ici: Position | null = { verset: plan.de, tour: 1 }; ici && r.length < max; ici = pasSuivant(plan, ici)) r.push(`${ici.verset}.${ici.tour}`);
  return r.join(' ');
};
it('répète un verset, une plage, ou sans fin', () => {
  expect(derouler({})).toBe('1.1 2.1 3.1');
  expect(derouler({ fois: 2 })).toBe('1.1 2.1 3.1 1.2 2.2 3.2');
  expect(derouler({ fois: 2, mode: 'verset' })).toBe('1.1 1.2 2.1 2.2 3.1 3.2');
  expect(derouler({ de: 2, a: 2, fois: 3 })).toBe('2.1 2.2 2.3');
  for (const fois of [1, 2, 3, 5, 10]) expect(derouler({ de: 2, a: 2, fois, mode: 'verset' }).split(' ')).toHaveLength(fois);
  expect(derouler({ de: 4, a: 4, fois: 0 }, 6)).toBe('4.1 4.2 4.3 4.4 4.5 4.6');
  // Toute la sélection est répétée avant de passer à la suite.
  expect(derouler({ fois: 2, a: 2, continuer: true })).toBe('1.1 2.1 1.2 2.2 3.1 4.1 5.1');
  expect(pasSuivant({ de: 1, a: 3, total: 5, mode: 'plage', fois: 2, continuer: false }, { verset: 3, tour: 1 })).toEqual({ verset: 1, tour: 2, saut: true });
});

it('n’accepte que des minutages complets et cohérents', () => {
  const l = (x: [number, number, number][]) => x.map(([ayah, start_time, end_time]) => ({ ayah, start_time, end_time }));
  expect(lireMinutage(l([[0, 0, 6029], [1, 6029, 9534], [2, 9534, 12656]]), 2)).toEqual([[6029, 9534], [9534, 12656]]);
  expect(lireMinutage(l([[1, 0, 10], [2, 12, 20]]), 2)).toEqual([[0, 10], [12, 20]]);
  expect(lireMinutage(l([[1, 0, 10]]), 2)).toBeNull();
  // Dernier verset absent : signe d'une version dépassée des minutages de la source.
  expect(lireMinutage(l([[0, 0, 5], [1, 5, 10]]), 2)).toBeNull();
  expect(lireMinutage(l([[1, 0, 10], [3, 10, 20]]), 2)).toBeNull();
  expect(lireMinutage(l([[1, 0, 1000], [2, 500, 2000]]), 2)).toBeNull();
  expect(lireMinutage(l([[1, 10, 10]]), 1)).toBeNull();
  expect(lireMinutage([{ ayah: 1, start_time: '0', end_time: 5 }], 1)).toBeNull();
  for (const x of [null, {}, 'x', [null]]) expect(lireMinutage(x, 1)).toBeNull();
});

it('calcule la progression d’après les versets enregistrés, sans double compte', () => {
  const p = progression(1, [v(1, 1, 'memorise'), v(1, 1, 'memorise'), v(1, 2, 'memorise'), v(1, 3, 'enCours'), v(1, 4, null), v(1, 9, 'memorise'), v(2, 1, 'memorise')]);
  expect([p.memorises, p.enCours, p.aReviser, p.total, p.etat]).toEqual([2, 1, 0, 7, 'enCours']);
  expect(progression(1, [], { numero: 1, etat: 'memorisee' }).memorises).toBe(0);
  expect(progression(112, [1, 2, 3, 4].map((x) => v(112, x, 'memorise'))).etat).toBe('memorisee');
  expect(progression(112, [v(112, 1, 'memorise'), v(112, 2, 'aReviser')]).etat).toBe('aRevoir');
  // Une sourate de l'ancien suivi compte entière, puis seulement par ses versets dès que l'un d'eux est renseigné.
  expect(versetsMaitrises(progressions([], [{ numero: 112, etat: 'memorisee' }]))).toBe(4);
  expect(versetsMaitrises(progressions([v(112, 1, 'memorise')], [{ numero: 112, etat: 'memorisee' }]))).toBe(1);
  expect(new Set([idVerset(1, 1), idVerset(1, 7), idVerset(2, 1), idVerset(114, 6)]).size).toBe(4);
});

it('les révisions et leurs dates ne reposent que sur des jours connus', () => {
  const l = progressions([v(112, 1, 'aReviser'), v(1, 1, 'enCours')], [{ numero: 113, etat: 'memorisee', revueLe: '2026-11-01' }, { numero: 114, etat: 'memorisee', revueLe: J }]);
  expect(aReviser(l, J).map((p) => p.numero)).toEqual([112, 113]);
  expect(progression(112, [confirmer(112, 1, 'memorise', undefined, J, true)]).revueLe).toBeNull();
  expect(progression(112, [confirmer(112, 1, 'memorise', undefined, J)]).revueLe).toBe(J);
  expect(confirmer(1, 1, 'memorise', undefined, J)).toEqual(v(1, 1, 'memorise', { memoriseLe: J }));
  expect(confirmer(1, 1, 'memorise', undefined, J, true).memoriseLe).toBeNull();
  expect(confirmer(1, 1, 'memorise', v(1, 1, 'memorise', { memoriseLe: '2026-12-01' }), J).memoriseLe).toBe('2026-12-01');
  expect(verifierFiche('versetMemo', confirmer(2, 286, 'aReviser', undefined, J)).ok).toBe(true);
  expect(verifierFiche('versetMemo', { ...v(2, 287, 'memorise') }).ok).toBe(false);
  expect(verifierFiche('reglageMemo', { recitateur: 'husary', repetitions: 0, mode: 'verset', sourate: 2, de: 1, a: 5 }).ok).toBe(true);
  expect(verifierFiche('reglageMemo', { repetitions: 4 }).ok).toBe(false);
});

it("la part sue vient des versets, sinon de l'état noté, et n'est jamais inventée", () => {
  const part = (numero: number, versets: VersetMemo[], note?: Parameters<typeof progression>[2]) => avancement(progression(numero, versets, note), note);
  expect(part(112, [])).toBeNull();
  expect(part(112, [], { numero: 112, etat: 'enCours' })).toBeNull();
  expect(part(112, [], { numero: 112, etat: 'enCours', versets: 2 })).toBe(50);
  expect(part(112, [], { numero: 112, etat: 'memorisee' })).toBe(100);
  expect(part(112, [], { numero: 112, etat: 'aRevoir' })).toBe(100);
  // Dès qu'un verset est renseigné, la note de la sourate entière ne compte plus.
  expect(part(112, [v(112, 1, 'memorise')], { numero: 112, etat: 'memorisee' })).toBe(25);
  expect(part(112, [v(112, 1, 'enCours')])).toBe(0);
  // Entamée : jamais 0. Incomplète : jamais 100.
  expect(part(2, [v(2, 1, 'memorise')])).toBe(1);
  expect(part(2, Array.from({ length: 285 }, (_, i) => v(2, i + 1, 'memorise')))).toBe(99);
});

it('le catalogue contient les trois récitateurs, chacun avec ses propres fichiers et minutages', () => {
  expect(RECITATEURS.map((r) => r.cle)).toEqual(['husary', 'hudhaify', 'minshawi']);
  expect(RECITATEURS[1]!.audio(2)).toBe('https://cdn.mp3quran.net/audio/ali-hudhaifi/r1/002.mp3');
  expect(RECITATEURS.map((r) => new URL(r.minutages!(1)).searchParams.get('read'))).toEqual(['118', '74', '112']);
  expect(recitateurDe('inconnu').cle).toBe('husary');
  expect(disponible({ ...RECITATEURS[0]!, absentes: [33] }, 33)).toBe(false);
  const csp = readFileSync('public/_headers', 'utf8');
  for (const r of RECITATEURS) { expect(csp).toContain(`media-src ${new URL(r.audio(1)).origin}`); expect(csp).toContain(new URL(r.minutages!(1)).origin); }
});
