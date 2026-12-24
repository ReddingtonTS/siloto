import { CalculationMethod, CalculationParameters, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import { PRIERES, type NomPriere, type Priere, type ReglagePriere } from './types-fiches.ts';

/**
 * Horaires calculés par la bibliothèque adhan (Batoul Apps, licence MIT).
 * Contrôlés dans tests/salat.test.ts contre un calendrier français publié.
 */
const PARAMETRES: Record<ReglagePriere['methode'], () => CalculationParameters> = {
  france12: () => angles(12),
  angle15: () => angles(15),
  angle18: () => angles(18),
  ligue: CalculationMethod.MuslimWorldLeague,
  egypte: CalculationMethod.Egyptian,
  turquie: CalculationMethod.Turkey,
};
function angles(a: number) {
  const p = new CalculationParameters('Other', a, a);
  p.methodAdjustments.dhuhr = 1;
  return p;
}
const ETE = { proportion: HighLatitudeRule.TwilightAngle, milieu: HighLatitudeRule.MiddleOfTheNight, septieme: HighLatitudeRule.SeventhOfTheNight } as const;

export type Horaires = Record<NomPriere | 'lever', Date>;

/** `jour` est au format AAAA-MM-JJ. */
export function horaires(r: ReglagePriere, jour: string): Horaires {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number];
  const p = PARAMETRES[r.methode]();
  p.madhab = r.asr === 'hanafite' ? Madhab.Hanafi : Madhab.Shafi;
  p.highLatitudeRule = ETE[r.ete];
  p.adjustments = { ...r.ajustements, sunrise: 0 };
  const t = new PrayerTimes(new Coordinates(r.latitude, r.longitude), new Date(a, m - 1, j), p);
  return { fajr: t.fajr, lever: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

export function prochaine(r: ReglagePriere, maintenant: Date): { nom: NomPriere; le: Date } {
  // La veille compte aussi : en été, l'isha peut tomber après minuit.
  for (const d of [-1, 0, 1]) {
    const h = horaires(r, decaler(jourDe(maintenant), d));
    for (const nom of PRIERES) if (h[nom] > maintenant) return { nom, le: h[nom] };
  }
  throw new Error('Horaires indisponibles');
}

export type EtatPriere = 'faite' | 'rattrapee' | 'aVenir' | 'aNoter';
/** Ce qui est noté l'emporte. Une heure passée, ou inconnue, sans rien de noté n'est jamais une prière manquée : elle reste simplement à noter. */
export const etatPriere = (note: Priere[NomPriere], le: Date | undefined, maintenant: Date): EtatPriere => note ?? (le && le > maintenant ? 'aVenir' : 'aNoter');

/** Prières accomplies un jour donné, faites ou rattrapées. `null` si rien n'est noté : ce n'est pas zéro. */
export const accomplies = (p: Priere | undefined): number | null => PRIERES.filter((n) => p?.[n]).length || null;

/** Le lieu ne compte qu'avec une prière notée : deux appareils peuvent avoir changé l'un et l'autre séparément. */
export const aLaMosquee = (p: Partial<Priere> | undefined, nom: NomPriere) => !!p?.[nom] && !!p[`${nom}Mosquee`];

/** Ce qui change quand on appuie sur un état. Un second appui sur le même l'efface, avec le lieu. */
export function basculerPriere(p: Partial<Priere>, nom: NomPriere, v: 'faite' | 'rattrapee'): Partial<Priere> {
  const cle = `${nom}Mosquee` as const, efface = p[nom] === v;
  // Un choix explicite ne dépend plus de l'icône mosquée : le lieu, s'il est noté, devient un simple complément.
  return { [nom]: efface ? null : v, ...(p[cle] && { [cle]: efface || !p[nom] ? null : 'lieu' }) };
}

/** Ce qui change quand on appuie sur l'icône mosquée. Le retrait n'efface la prière que si l'icône l'avait elle-même validée. */
export function basculerMosquee(p: Partial<Priere>, nom: NomPriere): Partial<Priere> {
  const cle = `${nom}Mosquee` as const;
  if (!p[nom]) return { [nom]: 'faite', [cle]: 'validation' };
  if (!p[cle]) return { [cle]: 'lieu' };
  return p[cle] === 'validation' ? { [nom]: null, [cle]: null } : { [cle]: null };
}

/** Jour civil de l'appareil, au format AAAA-MM-JJ. */
export function jourDe(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function decaler(jour: string, n: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Midi heure locale : affiche toujours le bon jour, même un jour de changement d'heure. */
export const dateDe = (jour: string) => new Date(`${jour}T12:00:00`);

/** Un identifiant par jour, le même partout : deux appareils ne créent pas deux fiches pour une journée. */
export const idJour = (jour: string, espace = 1) => `${jour.replaceAll('-', '')}-0000-8000-8000-${String(espace).padStart(12, '0')}`;
/** Le lundi de la semaine d'un jour. */
export const lundi = (j: string) => decaler(j, -((dateDe(j).getDay() + 6) % 7));

/** Identifiant fixe d'un élément connu d'avance : une sourate, un dhikr, un réglage. */
export const idFixe = (famille: number, n: number) => `00000000-0000-8000-${8000 + famille}-${String(n).padStart(12, '0')}`;
export const ID_REGLAGE = '00000000-0000-8000-8000-000000000002';

/* Sur Android, le moteur web connaît le calendrier mais pas le nom français des mois : il écrivait « juillet » pour rajab. Les noms sont donc écrits ici, ceux d'Unicode CLDR. */
export const MOIS_HEGIRIENS = ['mouharram', 'safar', 'rabia al awal', 'rabia ath-thani', 'joumada al oula', 'joumada ath-thania', 'rajab', 'chaabane', 'ramadan', 'chawwal', 'dhou al qi`da', 'dhou al-hijja'];
const hegirien = new Intl.DateTimeFormat('fr-FR-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
export function dateHegirienne(jour: string) {
  const p = Object.fromEntries(hegirien.formatToParts(dateDe(jour)).map((x) => [x.type, x.value]));
  return `${Number(p.day)} ${MOIS_HEGIRIENS[Number(p.month) - 1]} ${p.year}`;
}
