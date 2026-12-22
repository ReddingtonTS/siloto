/**
 * Catalogue des récitateurs. Pour en ajouter un, il suffit d'une entrée ici : le lecteur, le sélecteur et les sources la reprennent.
 * L'enregistrement est écouté depuis la source, jamais copié dans Siloto. Provenance et droits : docs/memorisation.md.
 */
export interface Recitateur {
  cle: string; nom: string; court: string; riwaya: string; style: string; source: string; lien: string;
  /** Adresse d'une sourate entière. */
  audio: (sourate: number) => string;
  /** Adresse des minutages publiés pour ce même enregistrement. `null` : la source n'en publie pas. */
  minutages: ((sourate: number) => string) | null;
  /** Sourates absentes du catalogue de la source. */
  absentes: readonly number[];
}

/** Un enregistrement de MP3Quran : `lecture` est l'identifiant commun aux fichiers et à leurs minutages. */
const mp3quran = (cle: string, nom: string, court: string, dossier: string, lecture: number, absentes: readonly number[] = []): Recitateur => ({
  cle, nom, court, riwaya: 'Hafs d’après Asim', style: 'Murattal', source: 'MP3Quran.net', lien: 'https://www.mp3quran.net/', absentes,
  audio: (s) => `https://cdn.mp3quran.net/audio/${dossier}/${String(s).padStart(3, '0')}.mp3`,
  minutages: (s) => `https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${lecture}`,
});

export const RECITATEURS: readonly Recitateur[] = [
  mp3quran('husary', 'Cheikh Mahmoud Khalil Al-Husary', 'Al-Husary', 'mahmoud-husary/r1', 118),
  // Ali Al-Hudhaify, à ne pas confondre avec Ahmad Al-Hudhaify, présent dans le même catalogue sous le numéro 205.
  mp3quran('hudhaify', 'Cheikh Ali Al-Hudhaify', 'Al-Hudhaify', 'ali-hudhaifi/r1', 74),
  mp3quran('minshawi', 'Cheikh Mohamed Siddiq Al-Minshawi', 'Al-Minshawi', 'muhammad-minshawi/r1', 112),
];
export const recitateurDe = (cle: string | null | undefined) => RECITATEURS.find((r) => r.cle === cle) ?? RECITATEURS[0]!;
export const disponible = (r: Recitateur, sourate: number) => !r.absentes.includes(sourate);
