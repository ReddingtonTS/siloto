import { useLayoutEffect, useState } from 'react';
import { joursEntre } from '../../../partage/agenda.ts';
import { dateDe } from '../../../partage/salat.ts';
import type { Echeance } from '../../../partage/sport.ts';
import type { Activite, Discipline, Entretien, Mesure, PlanEntretien, Velo } from '../../../partage/types-fiches.ts';
import { Annulable, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import type { NomIcone } from '../../icones.tsx';

export const NOMS_SPORT: Record<Discipline, string> = { veloRoute: 'Vélo de route', vtt: 'VTT', marche: 'Marche', football: 'Football', renforcement: 'Renforcement', autre: 'Autre activité' };
export const ICONES_SPORT: Record<Discipline, NomIcone> = { veloRoute: 'veloRoute', vtt: 'vtt', marche: 'marche', football: 'football', renforcement: 'renforcement', autre: 'course' };

export const km = (m: number) => `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
export const kilos = (g: number) => `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;
export const duree = (s: number) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
export const quand = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
/** Un nombre à remettre dans un champ de saisie. */
export const enSaisie = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));
export const nomActivite = (a: Activite) => a.titre || NOMS_SPORT[a.sport];
export const recentes = (a: F<Activite>[]) => [...a].sort((x, y) => y.champs.jour.localeCompare(x.champs.jour) || (y.champs.heure ?? '').localeCompare(x.champs.heure ?? '') || y.champs.creeLe.localeCompare(x.champs.creeLe));

/** Tout ce que la rubrique affiche, déjà trié. */
export interface Donnees { activites: F<Activite>[]; velos: F<Velo>[]; entretiens: F<Entretien>[]; plans: F<PlanEntretien>[]; mesures: F<Mesure>[]; objectifG: number | null; pret: boolean }

export type Ouvrir = (o: Ouvert) => void;
export type Ouvert =
  | { quoi: 'activite'; fiche?: F<Activite> } | { quoi: 'effacer'; fiche: F<Activite> } | { quoi: 'import'; fichiers: File[] }
  | { quoi: 'velo'; fiche?: F<Velo> } | { quoi: 'entretien'; velo: F<Velo>; fiche?: F<Entretien>; planId?: string } | { quoi: 'plan'; velo: F<Velo>; fiche?: F<PlanEntretien> }
  | { quoi: 'pesee'; fiche?: F<Mesure> } | { quoi: 'objectif' };

/** Mesure la place que prend la barre du bas, marge et zone de sécurité comprises. Le contenu de Sport s'arrête au-dessus, même si la barre grandit avec la taille du texte. */
export function useBarreDuBas() {
  useLayoutEffect(() => {
    const barre = document.querySelector<HTMLElement>('nav.barre'), racine = document.documentElement;
    if (!barre) return;
    const mesurer = () => { const r = barre.getBoundingClientRect(); racine.style.setProperty('--barre-s', `${r.height ? Math.ceil(r.height + parseFloat(getComputedStyle(barre).bottom)) : 0}px`); };
    const o = new ResizeObserver(mesurer);
    o.observe(barre);
    addEventListener('resize', mesurer);
    mesurer();
    return () => { o.disconnect(); removeEventListener('resize', mesurer); racine.style.removeProperty('--barre-s'); };
  }, []);
}

type Effacable = 'activite' | 'velo' | 'entretien' | 'planEntretien' | 'mesure';
/** Suppression par la corbeille, avec un retour possible tout de suite. */
export function useEffacer() {
  const [efface, setEfface] = useState<{ id: string; texte: string; annuler: () => Promise<void> } | null>(null);
  const retirer = async (id: string, texte: string, faire: () => Promise<void>, annuler: () => Promise<void>) => { await faire(); setEfface({ id, texte, annuler }); };
  return {
    retirer, effacer: (type: Effacable, id: string, texte: string) => retirer(id, texte, () => saisir(type, id, 'supprimer'), () => saisir(type, id, 'restaurer')),
    message: efface && <Annulable key={`efface-${efface.id}`} texte={efface.texte} annuler={() => void efface.annuler()} fin={() => setEfface(null)} />,
  };
}

/** « Entretien dans 120 km ». Une échéance dépassée le dit simplement, sans se remettre à zéro. */
export function Reste({ e }: { e: Echeance | undefined }) {
  if (!e) return <span className="reste discret">Aucun entretien réglé</span>;
  if (e.resteM === null) return <span className="reste">Entretien : kilométrage non renseigné</span>;
  if (Math.abs(e.resteM) < 50) return <span className="reste">Entretien <b>à prévoir maintenant</b></span>;
  return e.resteM >= 0 ? <span className="reste">Entretien dans <b>{km(e.resteM)}</b></span> : <span className="reste">Entretien à prévoir depuis <b>{km(-e.resteM)}</b></span>;
}

/** Points de la courbe, espacés selon les vrais jours. */
export function pointsPoids(l: F<Mesure>[]) {
  const debut = l[0]!.champs.jour, etendue = joursEntre(debut, l.at(-1)!.champs.jour);
  return l.map(({ champs: c }, i) => ({ nom: dateDe(c.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' }), valeur: c.poidsG!, x: etendue ? joursEntre(debut, c.jour) / etendue : i / Math.max(1, l.length - 1) }));
}
