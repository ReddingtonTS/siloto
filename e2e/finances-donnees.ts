import type { Page } from '@playwright/test';

/** Écrit des fiches directement dans la copie locale, comme si elles dataient d'une version précédente. */
export async function deposer(page: Page, fiches: [id: string, type: string, champs: object][]) {
  await page.evaluate((l) => new Promise<void>((fini, rate) => {
    const o = indexedDB.open('siloto');
    o.onerror = () => rate(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction('fiches', 'readwrite');
      for (const [id, type, champs] of l) t.objectStore('fiches').put({ id, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: '2026-01-01T00:00:00.000Z' });
      t.oncomplete = () => { o.result.close(); fini(); };
    };
  }), fiches);
  await page.reload();
}
/** Toutes les fiches de l'appareil. */
export const lire = (page: Page, type: string) => page.evaluate((t) => new Promise<{ id: string; champs: Record<string, unknown>; supprimeLe: string | null }[]>((fini) => {
  const o = indexedDB.open('siloto');
  o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result.filter((f: { type: string }) => f.type === t)); }; };
}), type);

export { jourA as jour };
export const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
/** Jour à Paris, le fuseau du navigateur d'essai, à n jours d'aujourd'hui. */
const jourA = (n: number, depuis = Date.now()) => new Date(depuis + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
/** Un mois inventé, avec un peu de tout. */
export function exemple(maintenant = Date.now()): [string, string, object][] {
  const jour = (n: number) => jourA(n, maintenant);
  const mois = jour(0).slice(0, 7), le = (j: number) => `${mois}-${String(Math.min(j, Number(jour(0).slice(8)))).padStart(2, '0')}`, creeLe = `${mois}-01T00:00:00.000Z`;
  const mv = (n: number, sens: string, euros: number, j: string, plus: object = {}): [string, string, object] => [id(n), 'mouvement', { sens, montantCentimes: Math.round(euros * 100), jour: j, creeLe: `${j}T12:00:00.000Z`, ...plus }];
  const rec = (n: number, nom: string, genre: string, euros: number | null, debut: string, plus: object = {}): [string, string, object] => [id(n), 'recurrent', { nom, genre, montantCentimes: euros === null ? null : Math.round(euros * 100), debut, frequence: 'mensuel', creeLe, ...plus }];
  return [
    [id(1), 'solde', { montantCentimes: 412_345, jour: le(2), creeLe: `${le(2)}T00:00:00.000Z` }],
    [id(10), 'enveloppe', { nom: 'Trajets', budgetCentimes: 10_000, creeLe, description: 'Carburant, transports, péages' }], [id(11), 'enveloppe', { nom: 'Courses', budgetCentimes: 20_000, periode: 'hebdomadaire', creeLe }],
    [id(12), 'enveloppe', { nom: 'Santé', budgetCentimes: 15_000, creeLe }], [id(13), 'enveloppe', { nom: 'Passeport', budgetCentimes: 20_000, periode: 'personnalise', debut: `${mois}-01`, fin: jour(90), renouvele: true, creeLe }],
    mv(20, 'depense', 945, le(3), { recurrentId: id(40), echeance: `${mois}-03` }), mv(21, 'depense', 82.4, jour(0), { commentaire: 'Courses de la semaine', consommation: true, categorie: 'Courses', enveloppeId: id(11) }), mv(22, 'depense', 60, le(18), { libelle: 'TotalEnergies', enveloppeId: id(10) }),
    mv(23, 'revenu', 3200, le(5), { libelle: 'Virement employeur' }), mv(24, 'depense', 24.8, le(9), { libelle: 'Pharmacie du Centre', enveloppeId: id(12) }), mv(25, 'depense', 230, le(12), { libelle: 'Timbre fiscal', enveloppeId: id(13) }),
    mv(26, 'depense', 39.9, le(14), { libelle: 'Cadeau', categorie: 'Cadeaux' }), mv(27, 'depense', 15, le(14), { libelle: 'Achat' }), mv(28, 'depense', 48.2, le(15), { categorie: 'Énergie' }),
    mv(30, 'epargne', 300, le(6), { coffreId: id(50) }), mv(31, 'pret', 400, le(7), { coffreId: id(51) }), mv(32, 'rendu', 150, le(16), { coffreId: id(51) }), mv(33, 'pret', 950, le(8), { coffreId: id(52) }),
    rec(40, 'Loyer', 'charge', 945, '2026-01-03', { categorie: 'Logement' }), rec(41, 'Électricité', 'facture', null, `${mois}-28`, { rappelJours: 30, categorie: 'Énergie' }), rec(42, 'Internet', 'abonnement', 29.99, '2026-01-06'), rec(43, 'Salaire', 'revenu', 3200, '2026-01-27'),
    [id(50), 'coffre', { nom: 'Voyage', genre: 'epargne', departCentimes: 720_000, objectifCentimes: 1_000_000, creeLe }], [id(51), 'coffre', { nom: 'Sami', genre: 'pret', creeLe }], [id(52), 'coffre', { nom: 'Lina', genre: 'pret', creeLe }], [id(53), 'coffre', { nom: 'Ancien crédit', genre: 'dette', departCentimes: 50_000, creeLe }],
  ];
}
