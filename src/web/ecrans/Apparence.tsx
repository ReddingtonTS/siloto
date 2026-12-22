import { Icone, type NomIcone } from '../icones.tsx';
import { choisirTheme, useTheme, type Theme as Choix } from '../theme.ts';

const CHOIX: [Choix, string, NomIcone, string][] = [['auto', 'Automatique', 'auto', "Suit l'appareil"], ['clair', 'Clair', 'soleil', 'Brume et sapin'], ['sombre', 'Sombre', 'lune', 'Nuit et blé']];

/** Choix rapide, au pied du menu. */
export function Bascule() {
  const t = useTheme();
  return <div className="theme-bascule" role="group" aria-label="Thème">{CHOIX.map(([v, n, i]) => <button key={v} type="button" title={n} aria-label={`Thème ${n.toLowerCase()}`} aria-pressed={t === v} onClick={() => choisirTheme(v)}><Icone nom={i} taille={18} /></button>)}</div>;
}

/** Choix détaillé, avec un aperçu fait des vraies couleurs de chaque thème. */
export function Theme() {
  const t = useTheme();
  return (
    <div className="themes" role="group" aria-label="Thème">{CHOIX.map(([v, n, , mot]) => (
      <button key={v} type="button" aria-pressed={t === v} onClick={() => choisirTheme(v)}>
        <span className={`apercu-theme ${v}`} aria-hidden="true"><i /><i /><i /><i /></span><strong>{n}</strong><small>{mot}</small>
      </button>
    ))}</div>
  );
}
