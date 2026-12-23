import { de, joursEntre, type Toutes } from './agenda.ts';
import { nomSourate, rang } from './coran.ts';
import { carnet } from './dons.ts';
import { decalerMois } from './finances.ts';
import { confirmees, pagesCoran } from './lecture-coran.ts';
import { aLaMosquee, decaler, jourDe } from './salat.ts';
import { PRIERES, type Activite, type Avancee, type Bilan, type Echange, type Etape, type Habitude, type Idee, type Jeune, type Lecture, type Mesure, type Mouvement, type Objectif, type Pointage, type Priere } from './types-fiches.ts';

export type Periode = Bilan['periode'];
export const PERIODES = [['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['an', 'Année']] as const;

export function bornes(p: Periode, jour: string): { debut: string; fin: string } {
  if (p === 'jour') return { debut: jour, fin: jour };
  if (p === 'semaine') { const debut = decaler(jour, -((new Date(`${jour}T12:00:00Z`).getUTCDay() + 6) % 7)); return { debut, fin: decaler(debut, 6) }; }
  if (p === 'mois') return { debut: `${jour.slice(0, 7)}-01`, fin: decaler(`${decalerMois(jour.slice(0, 7), 1)}-01`, -1) };
  return { debut: `${jour.slice(0, 4)}-01-01`, fin: `${jour.slice(0, 4)}-12-31` };
}
/** Un jour de la période voisine. */
export function voisine(p: Periode, debut: string, sens: 1 | -1): string {
  if (p === 'jour') return decaler(debut, sens);
  if (p === 'semaine') return decaler(debut, 7 * sens);
  return p === 'mois' ? `${decalerMois(debut.slice(0, 7), sens)}-01` : `${Number(debut.slice(0, 4)) + sens}-01-01`;
}

const somme = (n: number[]) => n.reduce((a, b) => a + b, 0);
export const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? `${n} ${plusieurs}` : `${n} ${un}`);

/**
 * Chiffres d'une période. `null` : rien n'a été noté, ce qui ne veut pas dire zéro.
 * Chaque chiffre partiel dit ce qui lui manque. Seuls les jours déjà passés sont attendus.
 */
export function calculer(t: Toutes, debut: string, fin: string, aujourdhui: string) {
  const dedans = <C extends { jour: string }>(l: { id: string; champs: C }[]) => l.filter((x) => x.champs.jour >= debut && x.champs.jour <= fin);
  const jours = Math.max(0, joursEntre(debut, fin < aujourdhui ? fin : aujourdhui) + 1);
  const joursPrieres = dedans(de<Priere>(t, 'priere')), prieres = joursPrieres.flatMap((p) => PRIERES.map((n) => p.champs[n]));
  const activites = dedans(de<Activite>(t, 'activite')), mouvements = dedans(de<Mouvement>(t, 'mouvement')), mesures = dedans(de<Mesure>(t, 'mesure')).sort((a, b) => a.champs.jour.localeCompare(b.champs.jour));
  const argent = (f: (m: Mouvement) => boolean) => { const l = mouvements.filter((m) => f(m.champs)); return l.length ? somme(l.map((m) => m.champs.montantCentimes)) : null; };
  const distances = activites.filter((a) => a.champs.distanceM != null), durees = activites.filter((a) => a.champs.dureeS != null);
  const poids = mesures.filter((m) => m.champs.poidsG != null), nuits = mesures.filter((m) => m.champs.sommeilMin != null);
  const lectures = dedans(de<Lecture>(t, 'lecture')).sort((a, b) => a.champs.jour.localeCompare(b.champs.jour) || a.champs.creeLe.localeCompare(b.champs.creeLe)).map((l) => l.champs);
  const pointages = dedans(de<Pointage>(t, 'pointage')).filter((p) => p.champs.fait);
  const dons = carnet(t).filter((d) => d.jour && d.jour >= debut && d.jour <= fin), chiffres = dons.flatMap((d) => d.montantCentimes ?? []);
  return {
    jours,
    prieres: { faites: prieres.filter((s) => s === 'faite').length, rattrapees: prieres.filter((s) => s === 'rattrapee').length, mosquee: somme(joursPrieres.map((p) => PRIERES.filter((n) => aLaMosquee(p.champs, n)).length)), sans: Math.max(0, jours * 5 - prieres.filter(Boolean).length) },
    sport: { activites: activites.length, distanceM: distances.length ? somme(distances.map((a) => a.champs.distanceM!)) : null, sansDistance: activites.length - distances.length, dureeS: durees.length ? somme(durees.map((a) => a.champs.dureeS!)) : null, sansDuree: activites.length - durees.length },
    finances: { depense: argent((m) => m.sens === 'depense' || m.sens === 'remboursement'), revenus: argent((m) => m.sens === 'revenu'), epargne: argent((m) => m.sens === 'epargne') },
    /** `nombre` à zéro : rien n'a été noté. `montant` à `null` : aucun montant connu. */
    dons: { nombre: dons.length, montant: chiffres.length ? somme(chiffres) : null, sansMontant: dons.length - chiffres.length, enDepense: dons.filter((d) => d.type === 'mouvement').length },
    corps: { poids: poids.length ? { premier: poids[0]!.champs.poidsG!, dernier: poids.at(-1)!.champs.poidsG!, nombre: poids.length } : null, sommeil: nuits.length ? { moyenne: Math.round(somme(nuits.map((n) => n.champs.sommeilMin!)) / nuits.length), nuits: nuits.length } : null },
    habitudes: de<Habitude>(t, 'habitude').map((h) => ({ nom: h.champs.nom, fois: pointages.filter((p) => p.champs.habitudeId === h.id).length })).filter((h) => h.fois),
    jeunes: dedans(de<Jeune>(t, 'jeune')).filter((j) => j.champs.genre).length,
    coran: lectures.length ? { repere: `${nomSourate(lectures.at(-1)!.sourate)}, verset ${lectures.at(-1)!.verset}`, rang: rang(lectures.at(-1)!.sourate, lectures.at(-1)!.verset), nombre: lectures.length } : null,
    /** Pages différentes confirmées comme lues. `null` : aucune. */
    pagesCoran: confirmees(pagesCoran(t), debut, fin).size || null,
    echanges: dedans(de<Echange>(t, 'echange')).length,
    idees: de<Idee>(t, 'idee').filter((i) => { const j = jourDe(new Date(i.champs.creeLe)); return j >= debut && j <= fin; }).length,
  };
}

/** Découpe une période pour un graphique : par mois sur une année, par jour sinon. */
export function repartir(l: { champs: { jour: string } }[], valeur: (c: never) => number | null | undefined, p: Periode, debut: string, fin: string): { cle: string; valeur: number | null }[] {
  const longueur = p === 'an' ? 7 : 10, cles: string[] = [];
  for (let j = debut; j <= fin; j = p === 'an' ? `${decalerMois(j.slice(0, 7), 1)}-01` : decaler(j, 1)) cles.push(j.slice(0, longueur));
  return cles.map((cle) => {
    const v = l.filter((x) => x.champs.jour.startsWith(cle)).map((x) => valeur(x.champs as never)).filter((x) => x != null);
    return { cle, valeur: v.length ? somme(v) : null };
  });
}

/** Avancée connue d'un objectif : dernier relevé, sinon étapes terminées, sinon rien. */
export function progres(o: { id: string; champs: Objectif }, avancees: { champs: Avancee }[], etapes: { champs: Etape }[]): { part: number; texte: string } | null {
  const r = avancees.filter((a) => a.champs.objectifId === o.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe))[0]?.champs, u = o.champs.unite ? ` ${o.champs.unite}` : '';
  if (o.champs.cible != null) return r ? { part: r.valeur / o.champs.cible, texte: `${r.valeur.toLocaleString('fr-FR')} sur ${o.champs.cible.toLocaleString('fr-FR')}${u}` } : null;
  const e = etapes.filter((x) => x.champs.parentId === o.id), f = e.filter((x) => x.champs.faite).length;
  return e.length ? { part: f / e.length, texte: `${f} sur ${pluriel(e.length, 'étape', 'étapes')}` } : null;
}
