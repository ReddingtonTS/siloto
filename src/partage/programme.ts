import { agenda, de, nomEvenement, quantite, tombe, type Toutes } from './agenda.ts';
import { rang } from './coran.ts';
import { aSuivre, echeances } from './finances.ts';
import { confirmees, pagesCoran } from './lecture-coran.ts';
import { bornes, pageDuRang, positionPage } from './mushaf.ts';
import { foisSemaine, objectifSouple } from './planning.ts';
import type { Activite, Coffre, Etape, Evenement, Habitude, Lecture, Mouvement, PageCoran, Pointage, Projet, Recurrent, Sport, Suivi, Tache, TypeFiche, Unite } from './types-fiches.ts';

export type Etat = 'aFaire' | 'enCours' | 'realise';
export interface Prevu {
  id: string; type: TypeFiche; genre?: Evenement['genre']; sport?: Sport | null; titre: string; detail: string; heure: string | null; heureFin?: string | null; page: string;
  /** Ce qui est visé et ce qui est fait, dans l'unité choisie. `fait` vaut `null` tant que rien ne permet de le connaître. */
  vise: { quantite: number; unite: Unite | null } | null; fait: number | null;
  /** `null` : une simple date, comme un anniversaire. */
  etat: Etat | null;
  /** `module` : l'état vient d'une sortie ou d'une lecture notée ailleurs, il ne se saisit donc pas ici. */
  source: 'module' | 'main' | null;
  /** Rappel de prise de nouvelles, dans Famille. */
  contact?: Evenement;
}

const MESURES_SPORT: Partial<Record<Unite, (a: Activite) => number | null | undefined>> = {
  km: (a) => a.distanceM == null ? null : a.distanceM / 1000, minutes: (a) => a.dureeS == null ? null : a.dureeS / 60, heures: (a) => a.dureeS == null ? null : a.dureeS / 3600, séances: () => 1,
};
const dixieme = (n: number) => Math.round(n * 10) / 10;
const suiviSport = (e: Evenement) => e.genre === 'sport' && (e.quantite == null || !e.unite || e.unite in MESURES_SPORT);
const suiviCoran = (e: Evenement) => e.genre === 'coran' && (e.quantite == null || e.unite === 'versets' || e.unite === 'pages');
const etatDe = (vise: number | null | undefined, fait: number | null, commence: boolean): Etat => (vise == null ? (commence ? 'realise' : 'aFaire') : fait !== null && fait >= vise ? 'realise' : commence ? 'enCours' : 'aFaire');

type Fait = { fait: number | null; etat: Etat };
type Ev = { id: string; champs: Evenement };

/** Répartit les activités du jour entre les séances prévues : chaque activité ne compte qu'une fois. */
function parSport(prevus: Ev[], activites: Activite[]): Map<string, Fait> {
  const r = new Map<string, Fait>(), reste = [...activites], pris = new Map<string, Activite[]>();
  // Une séance qui précise son sport se sert avant une séance qui accepte tout.
  const ordre = [...prevus].sort((a, b) => Number(!a.champs.sport) - Number(!b.champs.sport));
  const va = (e: Evenement, a: Activite) => !e.sport || e.sport === a.sport;
  const valeur = (e: Evenement, l: Activite[]) => { const f = MESURES_SPORT[e.unite ?? 'séances']!, v = l.map(f).filter((x) => x != null); return v.length ? dixieme(v.reduce((s, x) => s + x, 0)) : null; };
  for (const { id, champs: e } of ordre) {
    const siens: Activite[] = [];
    for (let i = reste.findIndex((a) => va(e, a)); i >= 0 && (!siens.length || (e.quantite != null && (valeur(e, siens) ?? 0) < e.quantite)); i = reste.findIndex((a) => va(e, a))) siens.push(...reste.splice(i, 1));
    pris.set(id, siens);
  }
  for (const a of reste) { const e = ordre.find((x) => va(x.champs, a)); if (e) pris.get(e.id)!.push(a); }
  for (const { id, champs: e } of ordre) { const l = pris.get(id)!, fait = e.quantite == null ? null : valeur(e, l); r.set(id, { fait, etat: etatDe(e.quantite, fait, l.length > 0) }); }
  return r;
}

/**
 * Lecture du jour, mesurée de deux façons, sans jamais les additionner : la plus grande des deux est retenue.
 * Dans le lecteur : les pages différentes confirmées comme lues pour ce jour-là.
 * Avec les repères notés : l'écart entre le dernier repère d'avant et celui du jour, moins les pages déjà confirmées entre-temps.
 * Sans page confirmée ni repère d'avant, ou après un retour en arrière, la quantité lue reste inconnue.
 */
function parLecture(prevus: Ev[], lectures: Lecture[], pages: PageCoran[], jour: string): Map<string, Fait> {
  const tri = [...lectures].sort((a, b) => a.jour.localeCompare(b.jour) || a.creeLe.localeCompare(b.creeLe));
  const avant = tri.filter((l) => l.jour < jour).at(-1), fin = tri.filter((l) => l.jour === jour).at(-1);
  const r0 = avant && rang(avant.sourate, avant.verset), r1 = fin && rang(fin.sourate, fin.verset), connu = r0 !== undefined && r1 !== undefined && r1 >= r0;
  const duJour = [...confirmees(pages, jour, jour)].sort((a, b) => a - b);
  let ici = r0 ?? 0;
  if (connu && avant!.jour < jour) for (const deja = confirmees(pages, avant!.jour, jour); ici < r1;) {
    const p = pageDuRang(ici + 1);
    if (!deja.has(p) || duJour.includes(p) || bornes(p)[1] > r1) break;
    ici = bornes(p)[1];
  }
  return new Map<string, Fait>(prevus.map(({ id, champs: e }, i) => {
    const dernier = i === prevus.length - 1;
    if (e.quantite == null) return [id, { fait: null, etat: etatDe(null, null, !!fin || duJour.length > 0) }];
    // Plusieurs lectures prévues le même jour se partagent ce qui a été lu, dans l'ordre.
    let vues: number | null = null;
    while (duJour.length && (dernier || (vues ?? 0) < e.quantite)) { const [a, z] = bornes(duJour.shift()!); vues = (vues ?? 0) + (e.unite === 'pages' ? 1 : z - a + 1); }
    let notees: number | null = null;
    if (connu) {
      const position = e.unite === 'pages' ? positionPage : (r: number) => r, depart = position(ici);
      if (dernier) ici = r1; else while (ici < r1 && position(ici) - depart < e.quantite) ici++;
      notees = dixieme(position(ici) - depart);
    }
    const fait = vues === null ? notees : Math.max(vues, notees ?? 0);
    return [id, { fait, etat: etatDe(e.quantite, fait, fait === null ? !!fin : fait > 0) }];
  }));
}

/** Le programme d'un jour : ce qui a été prévu par la personne, et rien d'autre. */
export function programme(t: Toutes, jour: string): Prevu[] {
  const evenements = de<Evenement>(t, 'evenement').filter((e) => tombe(e.champs, jour)).sort((a, b) => (a.champs.heure ?? '99').localeCompare(b.champs.heure ?? '99') || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const mesures = new Map([
    ...parSport(evenements.filter((e) => suiviSport(e.champs)), de<Activite>(t, 'activite').map((a) => a.champs).filter((a) => a.jour === jour)),
    ...parLecture(evenements.filter((e) => suiviCoran(e.champs)), de<Lecture>(t, 'lecture').map((l) => l.champs), pagesCoran(t), jour),
  ]);
  const suivis = new Map(de<Suivi>(t, 'suivi').filter((s) => s.champs.jour === jour).map((s) => [s.champs.evenementId, s.champs]));
  const r: Prevu[] = evenements.map(({ id, champs: e }) => {
    const m = mesures.get(id), s = suivis.get(id), fait = m ? m.fait : s?.quantite ?? null;
    return {
      id, type: 'evenement', genre: e.genre, sport: e.sport ?? null, titre: e.titre, heure: e.heure ?? null, heureFin: e.heureFin ?? null, page: { sport: 'sport', coran: 'lire', priere: 'salat' }[e.genre as string] ?? 'calendrier',
      detail: [e.quantite == null ? nomEvenement(e) : '', e.lieu].filter(Boolean).join(', '),
      vise: e.quantite == null ? null : { quantite: e.quantite, unite: e.unite ?? null }, fait, source: m ? 'module' : 'main', etat: m ? m.etat : s?.fait ? 'realise' : etatDe(e.quantite, fait, !!fait), ...(e.contact && { contact: e }),
    };
  });
  const simple = (type: TypeFiche, id: string, titre: string, detail: string, page: string, etat: Etat | null, source: Prevu['source']) => r.push({ id, type, titre, detail, page, etat, source, heure: null, vise: null, fait: null });
  const coche = (fait: boolean | undefined): Etat => (fait ? 'realise' : 'aFaire');
  const pointages = de<Pointage>(t, 'pointage'), pointees = new Set(pointages.filter((p) => p.champs.fait && p.champs.jour === jour).map((p) => p.champs.habitudeId));
  for (const h of de<Habitude>(t, 'habitude')) if (!h.champs.pause && h.champs.rythme === 'jour') {
    // Un objectif souple déjà atteint cette semaine ne se propose plus, sauf le jour où il a été coché.
    const sur = objectifSouple(h.champs), fois = sur ? foisSemaine(pointages, h.id, jour) : 0, fait = pointees.has(h.id);
    if (!sur || fait || fois < sur) simple('habitude', h.id, h.champs.nom, sur ? `Habitude, ${fois} sur ${sur} cette semaine` : 'Habitude', 'calendrier', coche(fait), 'main');
  }
  for (const x of de<Tache>(t, 'tache')) if (x.champs.jour === jour) simple('tache', x.id, x.champs.titre, 'Foyer', 'famille', coche(x.champs.faite), 'main');
  const projets = new Map(de<Projet>(t, 'projet').filter((x) => !x.champs.archive).map((x) => [x.id, x.champs.nom]));
  for (const x of de<Etape>(t, 'etape')) if (x.champs.jour === jour && projets.has(x.champs.parentId)) simple('etape', x.id, x.champs.titre, projets.get(x.champs.parentId)!, 'projets', coche(x.champs.faite), 'main');
  for (const e of echeances(aSuivre(de<Recurrent>(t, 'recurrent'), de<Coffre>(t, 'coffre'), de<Mouvement>(t, 'mouvement')), de<Mouvement>(t, 'mouvement'), jour.slice(0, 7))) if (e.jour === jour) simple('recurrent', e.recurrent.id, e.recurrent.champs.nom, e.recurrent.champs.genre === 'revenu' ? 'Versement habituel' : 'Paiement prévu', 'finances', e.recurrent.champs.genre === 'revenu' ? null : coche(!!e.reglee), 'module');
  for (const l of agenda(t, jour, jour)) if (['proche', 'projet', 'document'].includes(l.type)) simple(l.type, l.id, l.titre, l.detail, l.page, null, null);
  return r;
}

/** « 12 sur 25 km », ou « 25 km » tant que rien n'est noté. */
export const avancement = (p: Prevu) => (p.vise ? (p.fait === null ? quantite(p.vise.quantite, p.vise.unite) : `${p.fait.toLocaleString('fr-FR')} sur ${quantite(p.vise.quantite, p.vise.unite)}`) : '');
