/**
 * Seuils et taux : 85 g d'or ou 595 g d'argent, 2,5 %, après une année lunaire de possession.
 * Source : https://islamweb.net/fr/fatwa/467092/Question-autour-de-la-Zakat
 */
export const NISAB = { or: 85, argent: 595 } as const;
export const SOURCE_ZAKAT = 'https://islamweb.net/fr/fatwa/467092/Question-autour-de-la-Zakat';

export function zakat(biensCentimes: number, metal: keyof typeof NISAB, prixGrammeCentimes: number) {
  const seuil = Math.round(NISAB[metal] * prixGrammeCentimes);
  return { seuil, due: biensCentimes >= seuil ? Math.round(biensCentimes * 0.025) : null };
}
