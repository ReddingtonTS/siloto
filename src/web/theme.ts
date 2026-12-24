import { useSyncExternalStore } from 'react';

export type Theme = 'auto' | 'clair' | 'sombre';
const abonnes = new Set<() => void>();
export const themeActuel = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? 'auto';
const systeme = matchMedia('(prefers-color-scheme: dark)');

/** Accorde la barre du navigateur au fond affiché. */
function accorder() {
  const sombre = themeActuel() === 'sombre' || (themeActuel() === 'auto' && systeme.matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#0f1613' : '#e9eee9');
  abonnes.forEach((f) => f());
}
accorder();
systeme.addEventListener('change', accorder);

export function choisirTheme(t: Theme) {
  if (t === 'auto') { delete document.documentElement.dataset.theme; localStorage.removeItem('siloto-theme'); }
  else { document.documentElement.dataset.theme = t; localStorage.setItem('siloto-theme', t); }
  accorder();
}
export const useTheme = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), themeActuel);
/** Vrai quand l'écran est sombre, par choix ou par réglage de l'appareil. */
export const useSombre = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => themeActuel() === 'sombre' || (themeActuel() === 'auto' && systeme.matches));
