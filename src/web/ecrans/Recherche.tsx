import { useMemo, useState } from 'react';
import { chercher, lister } from '../../partage/recherche.ts';
import { useToutes } from '../etat.ts';
import { jourLong, Vide } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';
import { iconeDe, MENU, moduleDe } from '../modules.ts';

export const Resultat = ({ r }: { r: ReturnType<typeof lister>[number] }) => <><span className="tuile"><Icone nom={iconeDe(r)} /></span><span><strong>{r.titre}</strong><span className="discret">{r.module}{r.jour ? `, ${jourLong(r.jour)}` : ''}</span></span></>;

/** Ouverte par la loupe de l'en-tête et du menu. La corbeille est dans les Réglages. */
export function Recherche() {
  const toutes = useToutes();
  const [demande, setDemande] = useState(''), [combien, setCombien] = useState(40);
  const liste = useMemo(() => (toutes ? lister(toutes, toutes, false) : []), [toutes]);
  const vus = chercher(liste, demande);
  return (
    <main className="page recherche">
      <h1>Recherche</h1>
      <input type="search" autoFocus aria-label="Rechercher partout" placeholder="Un mot, un nom, une note" value={demande} onChange={(e) => { setDemande(e.target.value); setCombien(40); }} />
      {demande.trim() && toutes ? (vus.length ? <ul className="carte" aria-label="Résultats">{vus.slice(0, combien).map((r) => (
        <li key={r.id} className="ligne" data-m={moduleDe(r.page).teinte}><a className="fiche" href={`#/${r.page}`}><Resultat r={r} /></a></li>
      ))}</ul> : <Vide>Rien ne correspond.</Vide>) : <p className="etat"><Icone nom="recherche" taille={18} />La recherche se fait sur cet appareil.</p>}
      {!demande.trim() && <ul className="raccourcis" aria-label="Aller directement à un espace">{MENU.filter((m) => m.groupe).map((m) => <li key={m.page}><a data-m={m.teinte} href={`#/${m.page}`}><span className="tuile"><Icone nom={m.icone} /></span>{m.nom}</a></li>)}</ul>}
      {vus.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      <a className="lien-suite" href="#/reglages/corbeille">Retrouver un élément supprimé<Icone nom="apres" taille={18} /></a>
    </main>
  );
}
