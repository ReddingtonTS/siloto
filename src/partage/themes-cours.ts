import { notionsReunies, plat, type IndexOuvrage, type Lieu } from './ouvrage.ts';

/**
 * Classement par thèmes. Les mots ci-dessous sont cherchés dans les titres, les sous-chapitres, les définitions et l'index imprimé de l'ouvrage.
 * Un thème sans aucune séance n'est pas montré. Rien n'est déplacé : chaque passage renvoie à sa page.
 */
interface Regle { nom: string; mots: RegExp; sous?: Regle[] }
const REGLES: Regle[] = [
  { nom: 'Tawhid et Aqidah', mots: /\btaw(hid|heed)|\baqida|\bunicite\b|\bdogme/, sous: [
    { nom: 'Rububiyya (seigneurie)', mots: /\btrois (subdivisions|categories) du tawhid|\brububiyya|\bal-(tadbir|mulk|ihya)|\bmushrikun/ },
    { nom: 'Uluhiyya (adoration exclusive)', mots: /\btrois (subdivisions|categories) du tawhid|\buluhiy?ya/ },
    { nom: 'Noms et Attributs (Asma wa Sifat)', mots: /\btrois (subdivisions|categories) du tawhid|\basma wa|\battributs? d'allah|\bnoms d'allah|\btahrif|\bta'til|\btashbih|\btakyeef|\bprefixe abd|\bar-rahim|\bas-samad/ },
    { nom: 'Shirk et protection', mots: /\bshirk|\btalisman|\bmarabout|\bdjinn|\bkufr|\bruqya/ },
    { nom: "Bid'ah (innovation)", mots: /\bbid'ah/ },
  ] },
  { nom: 'Iman et piliers de la foi', mots: /\biman\b|\bpiliers? de la foi|\bqadar|\brusul|\bcroyance (en allah|aux messagers)|\bdeuxieme et cinquieme piliers/ },
  { nom: "Jour du Jugement et au-delà", mots: /\bqiyamah|\bjour du jugement|\byawm al-|\bau-dela(?! de)|\bresurrection/, sous: [
    { nom: 'La mort, la tombe et le Barzakh', mots: /\bbarzakh|\btombe\b|\bqabr|\bmunkar|\bmort du|\bmort, tombe|\bange de la mort|\bextraction de l'ame|\bnafsul/ },
    { nom: 'Jugement, intercession et bonne fin', mots: /\bshafa'ah|\bintercession|\bjour du jugement|\bqiyamah|\bkhatimah|\bkitab al-marqoum|\bbonne fin/ },
  ] },
  { nom: "Piliers de l'Islam", mots: /\b(5|cinq) piliers(?! \(cat)|\bpiliers de l'islam|\bshahada/, sous: [
    { nom: 'Salat (prière)', mots: /\bsalat|\bpriere|\btaraweeh|\btarawih|\bsujud|\bjumu'ah|\bwaqt/ },
    { nom: 'Zakat et aumône', mots: /\bzakat|\bnisab|\bhawl|\bamwal|\bsadaqa/ },
    { nom: 'Ramadan et jeûne (Sawm)', mots: /\bramadan|\bsawm|\bjeun/ },
    { nom: 'Hajj et umrah', mots: /\bhajj|\bumrah|\bistita'a|\bihram/ },
  ] },
  { nom: 'Purification (Tahara)', mots: /\btahara|\bpurification(?! obligatoire)|\bpurete/, sous: [
    { nom: "L'eau", mots: /\beaux?\b|\bzamzam|\bqulla|\bal-ma' |\bma'al|\bsu'r|\bmutahir|\bnajis|\bnajas/ },
    { nom: 'Wudu (ablutions)', mots: /\bwudu|\bablutions(?! seches)(?<!grandes ablutions)|\bmadmadah|\bistinsaq|\bmirfaq/ },
    { nom: 'Ghusl (grand lavage)', mots: /\bghusl|\bjanabah|\bjunub|\bmuwalat/ },
    { nom: 'Tayammum', mots: /\btayammum/ },
    { nom: 'Masah sur les chaussettes', mots: /\bmasah/ },
    { nom: 'Règles et lochies', mots: /\bhayd|\bnifas|\blochies|\bistihadah|\bhygiene feminine|\bmenstru/ },
  ] },
  { nom: 'Fiqh', mots: /\bfiqh|\bjurisprudence/, sous: [
    { nom: 'Sources et méthode du Fiqh', mots: /\bijma|\bqiyas|\bijtihad|\bmaslaha|\burf\b|\bsources du fiqh|\bfat(wa|awa)|\bulama|\bfaqih|\busul al-fiqh/ },
    { nom: 'Les quatre écoles', mots: /\becoles?\b|\bmadha?hab|\bmadhhab|\bmadhahib|\bhanafi|\bmaliki|\bshafi'i|\bhanbali/ },
    { nom: 'Statuts et obligations', mots: /\bfard|\bmakruh|\bmustahab|\bhalal|\bmukallaf/ },
    { nom: 'Transactions et vie en société', mots: /\bmu'?amalat|\briba\b|\bshakhsiyya|\bsultaniyya|\bduwaliyya|\baqiqah/ },
  ] },
  { nom: 'Adoration et intention', mots: /\bibada|\badoration|\bhanifiyya|\bqayyimah|\bdhul\b|\bmardatillah|\bbut de la (vie|creation)/, sous: [
    { nom: "Sincérité, intention et ostentation", mots: /\bikhlas|\bsincerite|\briya|\bniyya|\bintention|\bostentation/ },
    { nom: 'Invocation et rappel', mots: /\bdu'?a\b|\bdhikr|\binvocation/ },
  ] },
  { nom: 'Coran', mots: /\bcoran\b|\bsourate|\bhudan|\bsabab al-nuzul|\biqra/, sous: [{ nom: 'Récitation et tajweed', mots: /\btajweed|\brecitation|\bghunnah|\bmudood|\bjuz'/ }] },
  { nom: 'Hadith et Sunna', mots: /\bhadith|(?<!recommandee?s? \()\bsunna(?!h? ?\()|\bnawawi|\bbukhari/ },
  { nom: 'Sira (vie du Prophète)', mots: /\bsira\b|\bhijra|\bquraysh/ },
  { nom: 'Famille et éducation', mots: /\bfamille|\bfamilial|\bconjugal|\benfants?\b|\bepouse|\bmari\b|\bdayou|\btravail des femmes/ },
  { nom: 'Cheminement et comportement', mots: /\bpatience|\bsabr|\bhumilite|\btolerance|\btaqwa|\bkhawf|\bauto-evaluation|\bapprentissage|\bconnaissance comme|\bimportance de la connaissance|\betat d'esprit|\binventaire personnel|\bengagement critique|\bdroits (inter|des gens|dus)/ },
  { nom: 'Organisation des cours', mots: /\breport\b|\breprogrammation|\bplanification|\bcreneau|\bcours en ligne|\benseignement en ligne|\bnouveau module/ },
];

export interface Passage { nom: string; genre: 'titre' | 'sous-chapitre' | 'définition' | 'notion'; lieu: Lieu }
/** `principal` : le thème est dans le titre ou dans un sous-chapitre. Sinon, il n'est qu'évoqué. */
export interface SeanceDuTheme { n: number; principal: boolean; passages: Passage[] }
export interface Theme { nom: string; seances: SeanceDuTheme[]; sous: Theme[] }

/** Une séance reportée n'a pas traité le sujet que son titre annonce. */
const REPORT = /^report\b/, ORGANISATION = 'Organisation des cours';

export function classer(index: IndexOuvrage): Theme[] {
  const notions = notionsReunies(index);
  const passages = index.seances.map((s): Passage[] => [
    { nom: s.titre, genre: 'titre', lieu: s },
    ...s.sousChapitres.map((c): Passage => ({ nom: c.nom, genre: 'sous-chapitre', lieu: c })),
    ...s.definitions.map((d): Passage => ({ nom: d.terme, genre: 'définition', lieu: d })),
    ...notions.flatMap((n): Passage[] => { const ici = n.seances.find((x) => x.n === s.n); return ici?.lieu ? [{ nom: n.nom, genre: 'notion', lieu: ici.lieu }] : []; }),
  ]);
  const appliquer = (r: Regle): Theme => {
    const sous = (r.sous ?? []).map(appliquer).filter((t) => t.seances.length);
    const seances = index.seances.flatMap((s, i): SeanceDuTheme[] => {
      const vus = new Set<string>(), l = passages[i]!.filter((p) => { const k = plat(p.nom); return r.mots.test(k) && !vus.has(k) && vus.add(k); });
      const dessous = sous.some((t) => t.seances.some((x) => x.n === s.n && x.principal)), reporte = REPORT.test(plat(s.titre)) && r.nom !== ORGANISATION;
      if (!l.length && !sous.some((t) => t.seances.some((x) => x.n === s.n))) return [];
      return [{ n: s.n, principal: !reporte && (dessous || l.some((p) => p.genre === 'titre' || p.genre === 'sous-chapitre')), passages: l }];
    });
    return { nom: r.nom, seances, sous };
  };
  return REGLES.map(appliquer).filter((t) => t.seances.length);
}

/** Thèmes et sous-thèmes que désignent ces mots, avec les mêmes règles. */
export function themesDes(mots: string[]): string[] {
  const l = mots.map(plat), suivre = (r: Regle): string[] => { const sous = (r.sous ?? []).flatMap(suivre); return sous.length || l.some((m) => r.mots.test(m)) ? [r.nom, ...sous] : []; };
  return REGLES.flatMap(suivre);
}
