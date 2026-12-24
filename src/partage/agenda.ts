import { aSuivre, echeances } from './finances.ts';
import { decaler } from './salat.ts';
import type { Champs, Coffre, DocumentFiche, Etape, Evenement, Mouvement, Proche, Projet, Recurrent, Tache, TypeFiche, Unite } from './types-fiches.ts';

export interface Ligne { id: string; type: TypeFiche; titre: string; detail: string; jour: string; heure: string | null; page: string }
export type Toutes = Partial<Record<TypeFiche, { id: string; champs: Champs }[]>>;

/** Les fiches d'un type, avec leur forme exacte. */
export const de = <T>(t: Toutes, type: TypeFiche) => (t[type] ?? []) as unknown as { id: string; champs: T }[];
export const joursEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const dernierDuMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

export type Regle = Pick<Evenement, 'jour' | 'repetition'> & Partial<Pick<Evenement, 'tousLes' | 'reports' | 'pause'>>;
/** Vrai si l'événement tombe ce jour. Le 31 devient le dernier jour des mois plus courts, le 29 février le 28. */
export function tombe(e: Regle, jour: string): boolean {
  if (e.pause) return false;
  if (e.repetition !== 'jamais' && e.reports?.length) {
    if (e.reports.some((r) => r.vers === jour)) return true;
    if (e.reports.some((r) => r.jour === jour)) return false;
  }
  if (jour < e.jour) return false;
  const n = e.tousLes ?? 1;
  if (e.repetition === 'jamais') return jour === e.jour;
  if (e.repetition === 'jour') return joursEntre(e.jour, jour) % n === 0;
  if (e.repetition === 'semaine') return joursEntre(e.jour, jour) % (7 * n) === 0;
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number], [ea, em, ej] = e.jour.split('-').map(Number) as [number, number, number];
  return (e.repetition === 'mois' ? ((a - ea) * 12 + m - em) % n === 0 : m === em && (a - ea) % n === 0) && j === Math.min(ej, dernierDuMois(a, m));
}

export const NOMS_EVENEMENT: Record<Evenement['genre'], string> = { personnel: 'Personnel', rendezVous: 'Rendez-vous', famille: 'Moment en famille', couple: 'Moment en couple', foyer: 'Foyer', sport: 'Sport prévu', coran: 'Lecture du Coran', priere: 'Prière à la mosquée' };
/** Le type d'un événement, tel qu'il s'affiche partout. */
export const nomEvenement = (e: Evenement) => (e.contact ? 'Prise de nouvelles' : NOMS_EVENEMENT[e.genre]);
const SINGULIERS: Partial<Record<Unite, string>> = { minutes: 'minute', heures: 'heure', séances: 'séance', répétitions: 'répétition', pages: 'page', versets: 'verset', sourates: 'sourate' };
export const quantite = (n: number, unite: Unite | null | undefined) => [n.toLocaleString('fr-FR'), unite && n < 2 ? SINGULIERS[unite] ?? unite : unite].filter(Boolean).join(' ');

/** Tout ce qui concerne une période, bornes comprises, quel que soit le module d'origine. */
export function agenda(t: Toutes, debut: string, fin: string): Ligne[] {
  const lignes: Ligne[] = [];
  const poser = (type: TypeFiche, id: string, titre: string, detail: string, jour: string | null | undefined, page: string, heure: string | null = null) => {
    if (jour && jour >= debut && jour <= fin) lignes.push({ id, type, titre, detail, jour, heure, page });
  };
  for (let j = debut; j <= fin; j = decaler(j, 1)) {
    for (const e of de<Evenement>(t, 'evenement')) if (tombe(e.champs, j)) poser('evenement', e.id, e.champs.titre, [nomEvenement(e.champs) === e.champs.titre ? '' : nomEvenement(e.champs), e.champs.quantite == null ? '' : quantite(e.champs.quantite, e.champs.unite), e.champs.lieu].filter(Boolean).join(', '), j, 'calendrier', e.champs.heure ?? null);
    for (const p of de<Proche>(t, 'proche')) if (p.champs.anniversaire && tombe({ jour: p.champs.anniversaire, repetition: 'an' }, j)) poser('proche', p.id, `Anniversaire de ${p.champs.nom}`, 'Famille', j, 'famille');
  }
  for (let m = debut.slice(0, 7); m <= fin.slice(0, 7); m = decaler(`${m}-28`, 5).slice(0, 7)) {
    for (const e of echeances(aSuivre(de<Recurrent>(t, 'recurrent'), de<Coffre>(t, 'coffre'), de<Mouvement>(t, 'mouvement')), de<Mouvement>(t, 'mouvement'), m)) if (!e.reglee) poser('recurrent', e.recurrent.id, e.recurrent.champs.nom, e.recurrent.champs.genre === 'revenu' ? 'Versement habituel' : 'À payer', e.jour, 'finances');
  }
  for (const x of de<Projet>(t, 'projet')) if (x.champs.statut !== 'termine' && !x.champs.archive) poser('projet', x.id, x.champs.nom, 'Date du projet', x.champs.fin, 'projets');
  // Les objectifs sont archivés : ni leurs dates ni leurs étapes ne paraissent ici. L'échéance d'un document reste une simple date, sans raccourci vers lui.
  const projets = new Map(de<Projet>(t, 'projet').filter((x) => !x.champs.archive).map((x) => [x.id, x.champs.nom]));
  for (const x of de<Etape>(t, 'etape')) if (!x.champs.faite && projets.has(x.champs.parentId)) poser('etape', x.id, x.champs.titre, projets.get(x.champs.parentId)!, x.champs.jour, 'projets');
  for (const x of de<Tache>(t, 'tache')) if (!x.champs.faite) poser('tache', x.id, x.champs.titre, 'Foyer', x.champs.jour, 'famille');
  for (const x of de<DocumentFiche>(t, 'document')) poser('document', x.id, x.champs.nom, 'Échéance du document', x.champs.echeance, 'calendrier');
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
  const instant = (x: string) => (h ? `:${x.replaceAll('-', '')}T${h}00` : `;VALUE=DATE:${x.replaceAll('-', '')}`), reports = e.repetition === 'jamais' ? [] : e.reports ?? [];
  const regle = { jamais: null, jour: 'DAILY', semaine: 'WEEKLY', mois: 'MONTHLY', an: 'YEARLY' }[e.repetition];
  return [
    'BEGIN:VEVENT', `UID:${id}@siloto`, `DTSTAMP:${maintenant.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    h ? `DTSTART:${j}T${h}00` : `DTSTART;VALUE=DATE:${j}`, h ? 'DURATION:PT1H' : 'DURATION:P1D', ...(regle ? [`RRULE:FREQ=${regle}${(e.tousLes ?? 1) > 1 ? `;INTERVAL=${e.tousLes}` : ''}`] : []), ...reports.flatMap((r) => [`EXDATE${instant(r.jour)}`, `RDATE${instant(r.vers)}`]),
    `SUMMARY:${echapper(e.titre)}`, ...(e.lieu ? [`LOCATION:${echapper(e.lieu)}`] : []), ...(e.note ? [`DESCRIPTION:${echapper(e.note)}`] : []),
    ...(e.rappelMinutes != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${echapper(e.titre)}`, `TRIGGER:-PT${e.rappelMinutes}M`, 'END:VALARM'] : []),
    'END:VEVENT',
  ];
}
