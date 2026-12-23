import { useEffect, useSyncExternalStore } from 'react';

/** Ce que montre le parcours d'un livre qui a son inventaire. */
export type Vue = { o: 'themes'; m?: number } | { o: 'notion'; k: string } | { o: 'seances' } | { o: 'seance'; n: number } | { o: 'vocabulaire' } | { o: 'verifier' };

const RACINE = '#/religion/cours';
const chemin = (v: Vue) => (v.o === 'notion' ? `notion/${v.k}` : v.o === 'seance' ? `seance/${v.n}` : v.o === 'themes' && v.m !== undefined ? `themes/${v.m}` : v.o);
export const adresseVue = (cle: string, v: Vue) => `${RACINE}/voir/${cle}/${chemin(v)}`;

/** « religion/cours/voir/livre/notion/cle ». `null` : la bibliothèque, sans rien d'ouvert. */
export function vueDe(adresse: string): { cle: string; vue: Vue } | null {
  const [, cle, o, x] = /^#?\/?religion\/cours\/voir\/([a-z0-9-]{1,60})\/([a-z]+)(?:\/([a-z0-9-]{1,60}))?$/.exec(adresse) ?? [];
  if (!cle) return null;
  const n = x && /^\d{1,4}$/.test(x) ? Number(x) : undefined;
  const vue: Vue | null = o === 'notion' && x ? { o, k: x } : o === 'seance' && n !== undefined ? { o, n } : o === 'themes' ? (n === undefined ? { o } : { o, m: n }) : o === 'seances' || o === 'vocabulaire' || o === 'verifier' ? { o } : null;
  return vue && { cle, vue };
}

/** Dernier endroit consulté, sa hauteur et les parties dépliées : le retour du lecteur y ramène. */
const memoire = new Map<string, Vue>(), hauteurs = new Map<string, number>();
export const deplies = new Set<string>();
export const derniereVue = (cle: string) => memoire.get(cle);
export const retourDuLivre = (cle: string) => { const v = memoire.get(cle); return v ? adresseVue(cle, v) : RACINE; };

const suivre = (f: () => void) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));
/** La vue écrite dans l'adresse. */
export function useVue() {
  const adresse = useSyncExternalStore(suivre, () => location.hash), v = vueDe(adresse);
  useEffect(() => { const r = vueDe(adresse); if (r) memoire.set(r.cle, r.vue); else if (adresse === RACINE) { memoire.clear(); hauteurs.clear(); } }, [adresse]);
  return v;
}
/** À poser dans une vue : reprend sa hauteur à l'ouverture, la note au fil du défilement. */
export function useHauteur(adresse: string | null) {
  useEffect(() => {
    if (!adresse) return;
    scrollTo({ top: hauteurs.get(adresse) ?? 0, behavior: 'instant' });
    const noter = () => { if (location.hash === adresse) hauteurs.set(adresse, scrollY); };
    addEventListener('scroll', noter, { passive: true });
    return () => removeEventListener('scroll', noter);
  }, [adresse]);
}
