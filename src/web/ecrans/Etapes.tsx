import type { Etape } from '../../partage/types-fiches.ts';
import type { F } from '../composants.tsx';
import { changer } from '../etat.ts';
import { jourLong, type Edition } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';

const CHAMPS: Edition['champs'] = [{ cle: 'titre', nom: 'Étape', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date' }];

export function Etapes({ parentId, etapes, ouvrir }: { parentId: string; etapes: F<Etape>[]; ouvrir: (e: Edition) => void }) {
  const siennes = etapes.filter((e) => e.champs.parentId === parentId).sort((a, b) => (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const faites = siennes.filter((e) => e.champs.faite).length;
  return (
    <>
      {siennes.length > 0 && <><p className="discret">{faites} sur {siennes.length} {siennes.length > 1 ? 'étapes' : 'étape'}</p>
        <ul className="etapes">{siennes.map((e) => (
          <li className="ligne" key={e.id}><label className="case"><input type="checkbox" checked={!!e.champs.faite} onChange={() => void changer('etape', e.id, (a) => ({ faite: !a.faite }))} /><span className={e.champs.faite ? 'fini' : ''}>{e.champs.titre}{e.champs.jour && <span className="discret"> {jourLong(e.champs.jour)}</span>}</span></label>
            <button type="button" className="rond nu" aria-label={`Modifier l'étape ${e.champs.titre}`} onClick={() => ouvrir({ type: 'etape', titre: 'Étape', champs: CHAMPS, fiche: e })}><Icone nom="modifier" taille={18} /></button></li>
        ))}</ul></>}
      <button type="button" className="lien-suite" onClick={() => ouvrir({ type: 'etape', titre: 'Nouvelle étape', champs: CHAMPS, fixe: { parentId } })}><Icone nom="plus" taille={18} />Ajouter une étape</button>
    </>
  );
}
