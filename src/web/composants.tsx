import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { dureeMinutes, type Horaire as Heures } from '../partage/agenda.ts';
import type { Fiche } from './base-locale.ts';
import { Icone } from './icones.tsx';

export function Boite({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const boite = useRef<HTMLDialogElement>(null);
  useEffect(() => { boite.current?.showModal(); }, []);
  // Le clavier du téléphone recouvre la page sans la rétrécir : la fenêtre suit la place qui reste, et le champ en cours s'y montre.
  useEffect(() => {
    const vue = window.visualViewport;
    if (!vue) return;
    const suivre = () => {
      const d = boite.current, reste = innerHeight - vue.height - vue.offsetTop, clavier = vue.scale < 1.05 && innerHeight - vue.height > 100;
      if (!d) return;
      const avant = d.style.getPropertyValue('--clavier'), bas = clavier ? `${Math.max(0, Math.round(reste))}px` : '';
      d.style.setProperty('--clavier', bas);
      d.style.setProperty('--haut', clavier ? `${Math.round(vue.offsetTop)}px` : '');
      if (bas && bas !== avant && d.contains(document.activeElement)) document.activeElement!.scrollIntoView({ block: 'nearest' });
    };
    suivre();
    vue.addEventListener('resize', suivre);
    vue.addEventListener('scroll', suivre);
    return () => { vue.removeEventListener('resize', suivre); vue.removeEventListener('scroll', suivre); };
  }, []);
  return (
    <dialog ref={boite} onClose={fermer} aria-label={titre}>
      <div className="ligne tete-boite"><h2>{titre}</h2><button type="button" className="rond nu" aria-label="Fermer" onClick={fermer}><Icone nom="fermer" /></button></div>
      {children}
    </dialog>
  );
}

/** Heure actuelle, rafraîchie sans vider la batterie. */
export function useMaintenant() {
  const [m, setM] = useState(() => new Date());
  useEffect(() => {
    const lire = () => setM(new Date());
    const t = setInterval(lire, 20_000);
    document.addEventListener('visibilitychange', lire);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', lire); };
  }, []);
  return m;
}

/** Suppression réversible pendant huit secondes, puis par la corbeille. */
export function Annulable({ texte, annuler, fin }: { texte: string; annuler: () => void; fin: () => void }) {
  const suite = useRef(fin);
  suite.current = fin;
  useEffect(() => {
    const t = setTimeout(() => suite.current(), 8000);
    return () => clearTimeout(t);
  }, []);
  return <div className="message" role="status">{texte}<button type="button" onClick={() => { annuler(); fin(); }}>Annuler</button></div>;
}

/** Message destiné à la personne. */
export class ErreurSaisie extends Error {}

/** L'heure d'un événement, et sa fin dessous quand elle est connue. */
export function Horaire({ x }: { x: Heures }) {
  return x.heure ? <span className="heure-p">{x.heure.replace(':', ' h ')}{dureeMinutes(x) !== null && <small> à {x.heureFin!.replace(':', ' h ')}</small>}</span> : null;
}
export const euros = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

/** Vide : non renseigné. Illisible : refusé, jamais remplacé par zéro. */
export function nombre(d: FormData, k: string): number | null {
  const t = String(d.get(k) ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) throw new ErreurSaisie('Un nombre est mal écrit. Exemple attendu : 42,5');
  return Number(t);
}
export const texte = (d: FormData, k: string) => String(d.get(k) ?? '').trim() || null;


export type F<T> = { id: string; champs: T };
export const visibles = <T,>(f: Fiche[] | undefined) => (f ?? []).filter((x) => !x.supprimee) as unknown as F<T>[];

/** Envoi commun : enregistre, ferme, ou explique ce qui bloque. */
/** Un message d'erreur se montre, même quand le bouton reste fixe et que le contenu a défilé. */
export const montrer = (e: HTMLElement | null) => e?.scrollIntoView({ block: 'nearest' });

export function useEnvoi(faire: (d: FormData) => Promise<void>, fermer: () => void) {
  const [erreur, setErreur] = useState(''), [essai, setEssai] = useState(0);
  const envoi = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void (async () => {
      try { await faire(d); setErreur(''); fermer(); } catch (x) { setEssai((n) => n + 1); setErreur(x instanceof ErreurSaisie ? x.message : 'Une valeur est invalide. Vérifiez les nombres et la date.'); }
    })();
  };
  return { envoi, erreur: erreur && <p key={essai} ref={montrer} role="alert" className="alerte">{erreur}</p> };
}
