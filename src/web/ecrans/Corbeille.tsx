import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { JOURS_CORBEILLE } from '../../partage/protocole.ts';
import { chercher, lister } from '../../partage/recherche.ts';
import { TYPES_FICHES, type TypeFiche } from '../../partage/types-fiches.ts';
import { lireFiches, local, type Fiche } from '../base-locale.ts';
import { saisir, useToutes } from '../etat.ts';
import { Vide } from '../formulaire.tsx';
import { moduleDe } from '../modules.ts';
import { Pli } from '../pli.tsx';
import { Resultat } from './Recherche.tsx';

export const PliCorbeille = () => <Pli cle="corbeille" titre="Corbeille" icone="corbeille" mot={`Éléments supprimés, gardés ${JOURS_CORBEILLE} jours`} paresseux><Corbeille /></Pli>;

/** Ce qui a été supprimé dans tout Siloto, à remettre d'un appui. */
function Corbeille() {
  const toutes = useToutes(), [demande, setDemande] = useState(''), [combien, setCombien] = useState(20);
  const jetees = useLiveQuery(async () => Object.fromEntries(await Promise.all(TYPES_FICHES.map(async (t) => [t, (await lireFiches(local, t)).filter((f) => f.supprimee)] as const))) as Record<TypeFiche, Fiche[]>, []);
  const liste = useMemo(() => (toutes && jetees ? lister(jetees, toutes, true) : null), [toutes, jetees]);
  if (!liste) return null;
  const vus = demande.trim() ? chercher(liste, demande) : liste;
  return (
    <>
      <p className="discret">Un élément supprimé reste ici {JOURS_CORBEILLE} jours, puis disparaît définitivement.</p>
      {(liste.length > 5 || demande) && <input type="search" aria-label="Rechercher dans la corbeille" placeholder="Un mot, un nom" value={demande} onChange={(e) => { setDemande(e.target.value); setCombien(20); }} />}
      {vus.length ? <ul className="corbeille" aria-label="Éléments supprimés">{vus.slice(0, combien).map((r) => (
        <li key={r.id} className="ligne" data-m={moduleDe(r.page).teinte}><span className="fiche"><Resultat r={r} /></span><button type="button" className="bouton" aria-label={`Restaurer ${r.titre}`} onClick={() => void saisir(r.type, r.id, 'restaurer')}>Restaurer</button></li>
      ))}</ul> : <Vide>{demande.trim() ? 'Rien ne correspond.' : 'La corbeille est vide.'}</Vide>}
      {vus.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 20)}>Voir plus</button>}
    </>
  );
}
