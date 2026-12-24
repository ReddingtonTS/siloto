import type { NomIcone } from '../../icones.tsx';
import { Icone } from '../../icones.tsx';

export const PARTIES: [partie: string, nom: string, icone: NomIcone][] = [['', 'Finances', 'pieces'], ['budgets', 'Budgets', 'couches'], ['epargne', 'Épargne', 'epargne'], ['prets', 'Prêts', 'pret'], ['echeances', 'Échéances', 'calendrier'], ['plus', 'Plus', 'suite']];
const DANS_PLUS = ['plus', 'operations', 'import', 'dons'];
export const partieDe = (adresse: string) => adresse.split('/')[1] ?? '';
const actif = (p: string, ici: string) => (p === 'plus' ? DANS_PLUS.includes(ici) : p === '' ? ['', 'depense', 'revenus'].includes(ici) : p === ici);

/** Sur téléphone et tablette, Finances a sa propre barre du bas. Le reste de Siloto s'ouvre par le menu, ou par Accueil. */
export function BarreFinances({ adresse }: { adresse: string }) {
  const ici = partieDe(adresse);
  return <nav className="barre barre-f" aria-label="Navigation de Finances"><a href="#/"><Icone nom="accueil" taille={24} /><span>Accueil</span></a>{PARTIES.map(([p, nom, icone]) => <a key={p} href={`#/finances${p && `/${p}`}`} aria-current={actif(p, ici) ? 'page' : undefined}><Icone nom={icone} taille={24} /><span>{nom}</span></a>)}</nav>;
}
/** Sur grand écran, les mêmes parties en haut de la page. */
export function OngletsFinances({ adresse }: { adresse: string }) {
  const ici = partieDe(adresse);
  return <div className="onglets onglets-f" role="group" aria-label="Parties de Finances">{PARTIES.map(([p, nom, icone]) => <a key={p} href={`#/finances${p && `/${p}`}`} aria-current={actif(p, ici) ? 'page' : undefined}><Icone nom={icone} taille={18} />{p ? nom : 'Vue du mois'}</a>)}</div>;
}
