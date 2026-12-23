import { echeances } from './finances.ts';
import { decaler } from './salat.ts';
import type { Champs, DocumentFiche, Etape, Evenement, Mouvement, Objectif, Proche, Projet, Recurrent, Tache, TypeFiche, Unite } from './types-fiches.ts';

export interface Ligne { id: string; type: TypeFiche; titre: string; detail: string; jour: string; heure: string | null; page: string }
export type Toutes = Partial<Record<TypeFiche, { id: string; champs: Champs }[]>>;

/** Les fiches d'un type, avec leur forme exacte. */
export const de = <T>(t: Toutes, type: TypeFiche) => (t[type] ?? []) as unknown as { id: string; champs: T }[];
export const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const dernierDuMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

/** Vrai si l'événement tombe ce jour. Le 31 devient le dernier jour des mois plus courts, le 29 février le 28. */
export function tombe(e: Pick<Evenement, 'jour' | 'repetition'>, jour: string): boolean {
  if (jour < e.jour) return false;
  if (e.repetition === 'jamais') return jour === e.jour;
  if (e.repetition === 'jour') return true;
  if (e.repetition === 'semaine') return joursEntre(e.jour, jour) % 7 === 0;
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number], [, em, ej] = e.jour.split('-').map(Number) as [number, number, number];
  return (e.repetition === 'mois' || m === em) && j === Math.min(ej, dernierDuMois(a, m));
}

export const NOMS_EVENEMENT: Record<Evenement['genre'], string> = { personnel: 'Personnel', rendezVous: 'Rendez-vous', famille: 'Moment en famille', couple: 'Moment en couple', foyer: 'Foyer', sport: 'Sport prévu', coran: 'Lecture du Coran', priere: 'Prière à la mosquée' };
const SINGULIERS: Partial<Record<Unite, string>> = { minutes: 'minute', heures: 'heure', séances: 'séance', répétitions: 'répétition', pages: 'page', versets: 'verset', sourates: 'sourate' };
export const quantite = (n: number, unite: Unite | null | undefined) => [n.toLocaleString('fr-FR'), unite && n < 2 ? SINGULIERS[unite] ?? unite : unite].filter(Boolean).join(' ');

/** Tout ce qui concerne une période, bornes comprises, quel que soit le module d'origine. */
export function agenda(t: Toutes, debut: string, fin: string): Ligne[] {
  const lignes: Ligne[] = [];
  const poser = (type: TypeFiche, id: string, titre: string, detail: string, jour: string | null | undefined, page: string, heure: string | null = null) => {
    if (jour && jour >= debut && jour <= fin) lignes.push({ id, type, titre, detail, jour, heure, page });
  };
  for (let j = debut; j <= fin; j = decaler(j, 1)) {
    for (const e of de<Evenement>(t, 'evenement')) if (tombe(e.champs, j)) poser('evenement', e.id, e.champs.titre, [NOMS_EVENEMENT[e.champs.genre] === e.champs.titre ? '' : NOMS_EVENEMENT[e.champs.genre], e.champs.quantite == null ? '' : quantite(e.champs.quantite, e.champs.unite), e.champs.lieu].filter(Boolean).join(', '), j, 'calendrier', e.champs.heure ?? null);
    for (const p of de<Proche>(t, 'proche')) if (p.champs.anniversaire && tombe({ jour: p.champs.anniversaire, repetition: 'an' }, j)) poser('proche', p.id, `Anniversaire de ${p.champs.nom}`, 'Famille', j, 'famille');
  }
  for (let m = debut.slice(0, 7); m <= fin.slice(0, 7); m = decaler(`${m}-28`, 5).slice(0, 7)) {
    for (const e of echeances(de<Recurrent>(t, 'recurrent'), de<Mouvement>(t, 'mouvement'), m)) if (!e.reglee) poser('recurrent', e.recurrent.id, e.recurrent.champs.nom, e.recurrent.champs.genre === 'revenu' ? 'Revenu attendu' : 'À payer', e.jour, 'finances');
  }
  for (const x of de<Projet>(t, 'projet')) if (x.champs.statut !== 'termine') poser('projet', x.id, x.champs.nom, 'Date du projet', x.champs.fin, 'projets');
  // Objectifs et documents n'ont plus de rubrique : leurs dates restent, et mènent là où l'on peut encore les retrouver.
  const parents = new Map<string, readonly [string, string]>([...de<Projet>(t, 'projet').map((x) => [x.id, [x.champs.nom, 'projets']] as const), ...de<Objectif>(t, 'objectif').map((x) => [x.id, [x.champs.nom, 'calendrier']] as const)]);
  for (const x of de<Etape>(t, 'etape')) { const p = parents.get(x.champs.parentId); if (p && !x.champs.faite) poser('etape', x.id, x.champs.titre, p[0], x.champs.jour, p[1]); }
  for (const x of de<Objectif>(t, 'objectif')) if (x.champs.statut === 'actif') poser('objectif', x.id, x.champs.nom, 'Objectif', x.champs.fin, 'calendrier');
  for (const x of de<Tache>(t, 'tache')) if (!x.champs.faite) poser('tache', x.id, x.champs.titre, 'Foyer', x.champs.jour, 'famille');
  for (const x of de<DocumentFiche>(t, 'document')) poser('document', x.id, x.champs.nom, 'Échéance du document', x.champs.echeance, 'reglages');
  return lignes.sort((a, b) => a.jour.localeCompare(b.jour) || (a.heure ?? '').localeCompare(b.heure ?? '') || a.titre.localeCompare(b.titre, 'fr'));
}

const echapper = (t: string) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Fichier d'agenda standard (RFC 5545), pour que le téléphone envoie lui-même le rappel. */
export const versIcs = (id: string, e: Evenement, maintenant: Date) => fichierIcs([{ id, champs: e }], maintenant);
/** Plusieurs événements dans un même fichier. */
export function fichierIcs(evenements: { id: string; champs: Evenement }[], maintenant: Date): string {
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Siloto//FR', ...evenements.flatMap((e) => lignesIcs(e.id, e.champs, maintenant)), 'END:VCALENDAR'];
  // La norme limite les lignes à 75 octets.
  return lignes.flatMap((l) => { const m: string[] = []; let c = ''; for (const s of l) { if (new TextEncoder().encode(c + s).length > 73) { m.push(c); c = ' '; } c += s; } return [...m, c]; }).join('\r\n') + '\r\n';
}
function lignesIcs(id: string, e: Evenement, maintenant: Date): string[] {
  const j = e.jour.replaceAll('-', ''), h = e.heure?.replace(':', '');
  const regle = { jamais: null, jour: 'DAILY', semaine: 'WEEKLY', mois: 'MONTHLY', an: 'YEARLY' }[e.repetition];
  return [
    'BEGIN:VEVENT', `UID:${id}@siloto`, `DTSTAMP:${maintenant.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    h ? `DTSTART:${j}T${h}00` : `DTSTART;VALUE=DATE:${j}`, h ? 'DURATION:PT1H' : 'DURATION:P1D', ...(regle ? [`RRULE:FREQ=${regle}`] : []),
    `SUMMARY:${echapper(e.titre)}`, ...(e.lieu ? [`LOCATION:${echapper(e.lieu)}`] : []), ...(e.note ? [`DESCRIPTION:${echapper(e.note)}`] : []),
    ...(e.rappelMinutes != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${echapper(e.titre)}`, `TRIGGER:-PT${e.rappelMinutes}M`, 'END:VALARM'] : []),
    'END:VEVENT',
  ];
}
