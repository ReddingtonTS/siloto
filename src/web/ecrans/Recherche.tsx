import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { JOURS_CORBEILLE } from '../../partage/protocole.ts';
import { chercher, lister } from '../../partage/recherche.ts';
import { TYPES_FICHES, type TypeFiche } from '../../partage/types-fiches.ts';
import { lireFiches, local, type Fiche } from '../base-locale.ts';
import { saisir, useToutes } from '../etat.ts';
import { jourLong, Vide } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';
import { MENU, moduleDe } from '../modules.ts';

const ouvrir = (type: TypeFiche, id: string) => { if (type === 'idee') sessionStorage.setItem('siloto-ouvrir', id); };

export function Recherche() {
  const toutes = useToutes();
  const [demande, setDemande] = useState(''), [corbeille, setCorbeille] = useState(false), [combien, setCombien] = useState(40);
  const jetees = useLiveQuery(async () => (corbeille ? Object.fromEntries(await Promise.all(TYPES_FICHES.map(async (t) => [t, (await lireFiches(local, t)).filter((f) => f.supprimee)] as const))) as Record<TypeFiche, Fiche[]> : null), [corbeille]);
  const liste = useMemo(() => (toutes ? lister(corbeille ? (jetees ?? {}) : toutes, toutes) : []), [toutes, jetees, corbeille]);
  const vus = demande.trim() || !corbeille ? chercher(liste, demande) : liste;
  return (
    <main className="page recherche">
      <h1>Recherche</h1>
      <input type="search" autoFocus aria-label="Rechercher partout" placeholder="Un mot, un nom, une note" value={demande} onChange={(e) => { setDemande(e.target.value); setCombien(40); }} />
      <div className="filtres" role="group" aria-label="Où chercher"><button type="button" className="bouton" aria-pressed={!corbeille} onClick={() => setCorbeille(false)}>Tout Siloto</button><button type="button" className="bouton" aria-pressed={corbeille} onClick={() => setCorbeille(true)}>Corbeille</button></div>
      {corbeille && <p className="discret">Un élément supprimé reste ici {JOURS_CORBEILLE} jours, puis disparaît définitivement.</p>}
      {(demande.trim() || corbeille) && toutes ? (vus.length ? <ul className="carte" aria-label="Résultats">{vus.slice(0, combien).map((r) => {
        const contenu = <><span className="tuile"><Icone nom={r.type === 'idee' ? 'idee' : moduleDe(r.page).icone} /></span><span><strong>{r.titre}</strong><span className="discret">{r.module}{r.jour ? `, ${jourLong(r.jour)}` : ''}</span></span></>;
        return <li key={r.id} className="ligne" data-m={r.type === 'idee' ? 'idees' : moduleDe(r.page).teinte}>{corbeille ? <><span className="fiche">{contenu}</span><button type="button" className="bouton" aria-label={`Restaurer ${r.titre}`} onClick={() => void saisir(r.type, r.id, 'restaurer')}>Restaurer</button></> : <a className="fiche" href={`#/${r.page}`} onClick={() => ouvrir(r.type, r.id)}>{contenu}</a>}</li>;
      })}</ul> : <Vide>{demande.trim() ? 'Rien ne correspond.' : 'La corbeille est vide.'}</Vide>) : <p className="etat"><Icone nom="recherche" taille={18} />La recherche se fait sur cet appareil. Elle ne lit pas l'intérieur des documents.</p>}
      {!demande.trim() && !corbeille && <ul className="raccourcis" aria-label="Aller directement à un espace">{MENU.filter((m) => m.groupe && m.page !== 'recherche').map((m) => <li key={m.page}><a data-m={m.teinte} href={`#/${m.page}`}><span className="tuile"><Icone nom={m.icone} /></span>{m.nom}</a></li>)}</ul>}
      {vus.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
    </main>
  );
}
