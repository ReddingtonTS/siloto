import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icone, type NomIcone } from './icones.tsx';

/** Le pli demandé par l'adresse, par exemple « copie » pour « #/reglages/copie » : il s'ouvre et se montre. */
export const PliVise = createContext<string | undefined>(undefined);

/**
 * Une partie secondaire d'une page longue, repliée par défaut. L'essentiel reste lisible dans `mot`, même fermée.
 * Replier garde le contenu en place : aucune saisie n'est perdue. `paresseux` : le contenu n'est préparé qu'à la première ouverture.
 */
export function Pli({ cle, titre, icone, mot, nom, paresseux, children }: { cle: string; titre: string; icone: NomIcone; mot?: ReactNode; nom?: string; paresseux?: boolean; children: ReactNode }) {
  const vise = useContext(PliVise) === cle, [ouvert, setOuvert] = useState(vise), [vu, setVu] = useState(vise || !paresseux), pli = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!vise) return;
    setOuvert(true);
    setVu(true);
    // Après le retour en haut que fait chaque changement de page.
    const t = setTimeout(() => pli.current?.scrollIntoView());
    return () => clearTimeout(t);
  }, [vise]);
  return (
    <details ref={pli} className="pli" aria-label={nom ?? titre} open={ouvert} onToggle={(e) => { if (e.target !== e.currentTarget) return; setOuvert(e.currentTarget.open); if (e.currentTarget.open) setVu(true); }}>
      <summary><span className="tuile"><Icone nom={icone} taille={20} /></span><span><h3>{titre}</h3>{mot && <small>{mot}</small>}</span></summary>
      <div className="corps-pli">{vu && children}</div>
    </details>
  );
}

/** Des plis qui vont ensemble, sous un même titre. */
export const Groupe = ({ titre, children }: { titre: string; children: ReactNode }) => <section className="section" aria-label={titre}><h2>{titre}</h2><div className="carte plis">{children}</div></section>;
