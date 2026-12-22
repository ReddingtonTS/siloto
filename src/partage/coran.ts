import { findPageByAyahId, getJuzMeta, getPageMeta, getSurahMeta } from 'quran-meta/hafs';
import { surahNamesFr } from 'quran-meta/i18n';

/**
 * Repères sur les sourates (lecture Hafs), fournis par quran-meta (licence MIT), qui les recoupe
 * avec le Complexe du roi Fahd et Tanzil. Siloto n'affiche pas le texte : il renvoie vers une édition en ligne.
 */
export interface Sourate { numero: number; nom: string; francais: string; arabe: string; versets: number; mecquoise: boolean; premier: number }
export const VERSETS = 6236;
export const SOURATES: Sourate[] = Array.from({ length: 114 }, (_, i) => {
  const m = getSurahMeta((i + 1) as 1), [nom, francais] = surahNamesFr[i + 1]!;
  return { numero: i + 1, nom: nom!, francais: francais!, arabe: m.name, versets: m.ayahCount, mecquoise: m.isMeccan, premier: m.firstAyahId };
});
export const sourate = (n: number) => SOURATES[n - 1]!;
export const nomSourate = (n: number) => `${n}. ${sourate(n).nom}`;
/** Rang du verset dans tout le Coran, de 1 à 6236. */
export const rang = (n: number, verset: number) => sourate(n).premier + verset - 1;
export const lienVerset = (n: number, verset: number) => `https://quran.com/fr/${n}/${verset}`;

export interface Question { texte: string; choix: string[]; bonne: number; explication: string }

/** Questions tirées des repères ci-dessus, sans rien inventer. `hasard` renvoie un nombre entre 0 et 1. */
export function questionnaire(nombre: number, hasard: () => number = Math.random): Question[] {
  const tirer = <T,>(l: T[]) => l[Math.floor(hasard() * l.length)]!;
  const melanger = <T,>(l: T[]) => l.map((v) => [hasard(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const restantes = melanger([...SOURATES]);
  return Array.from({ length: Math.min(nombre, 114) }, (_, i) => {
    const s = restantes[i]!, titre = `${s.nom} (${s.francais})`;
    const poser = (texte: string, juste: string, fausses: string[], explication: string): Question => {
      const choix = melanger([juste, ...fausses]);
      return { texte, choix, bonne: choix.indexOf(juste), explication };
    };
    const autres = (de: (x: Sourate) => string) => {
      const vus = new Set([de(s)]);
      while (vus.size < 4) vus.add(de(tirer(SOURATES)));
      return [...vus].slice(1);
    };
    if (i % 3 === 0) return poser(`Combien de versets compte la sourate ${titre} ?`, String(s.versets), autres((x) => String(x.versets)), `La sourate ${s.nom} compte ${s.versets} versets.`);
    if (i % 3 === 1) return poser(`Quelle est la sourate numéro ${s.numero} ?`, titre, autres((x) => `${x.nom} (${x.francais})`), `La sourate ${s.numero} est ${titre}.`);
    return { texte: `La sourate ${titre} est-elle classée mecquoise ou médinoise ?`, choix: ['Mecquoise', 'Médinoise'], bonne: s.mecquoise ? 0 : 1, explication: `La sourate ${s.nom} est classée ${s.mecquoise ? 'mecquoise' : 'médinoise'}.` };
  });
}

/** Révision espacée : une carte sue revient de plus en plus tard, une carte à revoir revient demain. */
export const INTERVALLES = [1, 2, 4, 8, 16, 32] as const;
export const boiteSuivante = (boite: number, sue: boolean) => (sue ? Math.min(boite + 1, INTERVALLES.length - 1) : 0);

/** Pages lues jusqu'au verset de rang donné, dans la pagination de Médine (604 pages). Une page entamée compte pour sa part. */
export function positionPage(r: number): number {
  if (r < 1) return 0;
  const p = findPageByAyahId(r as 1), { firstAyahId: a, lastAyahId: z } = getPageMeta(p);
  return p - 1 + (r - a + 1) / (z - a + 1);
}

/** Part lue de chaque juz, de 0 à 1, jusqu'au verset de rang donné. */
export const avanceeJuz = (r: number) => Array.from({ length: 30 }, (_, i) => {
  const { firstAyahId: a, lastAyahId: z } = getJuzMeta((i + 1) as 1);
  return Math.min(1, Math.max(0, (r - a + 1) / (z - a + 1)));
});
