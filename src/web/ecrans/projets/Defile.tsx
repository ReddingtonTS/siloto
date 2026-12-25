import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Boite } from '../../composants.tsx';
import { Icone } from '../../icones.tsx';
import { Place } from '../../panneaux.tsx';

/** Le dernier projet regardé : au retour de sa page, on le retrouve à l'écran. */
let regarde: string | undefined;
const cadrer = (section: HTMLElement | null, id: string | undefined) => { const c = [...(section?.children ?? [])].find((x) => (x as HTMLElement).dataset.projet === id) as HTMLElement | undefined; if (section && c) section.scrollLeft = c.offsetLeft - (section.children[0] as HTMLElement).offsetLeft; };

/** Sur téléphone, un projet par écran : on glisse vers la gauche ou la droite pour passer au suivant. */
export function Defile({ nom, ids, children }: { nom: string; ids: string[]; children: ReactNode }) {
  const section = useRef<HTMLElement>(null), connus = useRef(ids), [place, setPlace] = useState(0), ici = Math.min(place, ids.length - 1);
  const suivre = () => {
    const s = section.current, [a, b] = s ? [...s.children] as HTMLElement[] : [];
    const i = s && a && b ? Math.round(s.scrollLeft / (b.offsetLeft - a.offsetLeft)) : 0;
    setPlace(i); regarde = ids[i];
  };
  useLayoutEffect(() => cadrer(section.current, regarde), []);
  // Un projet qui vient d'arriver se voit tout de suite, même à la suite des autres.
  const suite = ids.join();
  useEffect(() => { const neuf = ids.find((id) => !connus.current.includes(id)); connus.current = ids; if (neuf) cadrer(section.current, neuf); suivre(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [suite]);
  return (
    <>
      <section ref={section} aria-label={nom} className="grille-pr defile-pr" onScroll={suivre} onFocus={(e) => { const id = (e.target as HTMLElement).closest<HTMLElement>('[data-projet]')?.dataset.projet; if (id !== ids[ici]) cadrer(section.current, id); }}>{children}</section>
      <Place ici={ici} total={ids.length} />
    </>
  );
}

/** Ce qui sert de temps en temps, rangé hors de la page. */
export function BoiteListe({ tri, trier, reorganiser, archives, fermer }: { tri: 'moi' | 'priorite'; trier: (t: 'moi' | 'priorite') => void; reorganiser: (() => void) | null; archives: ReactNode; fermer: () => void }) {
  return (
    <Boite titre="Afficher et ranger" fermer={fermer}><div className="options-pr">
      {reorganiser && <>
        <button type="button" className="bouton" onClick={() => { fermer(); reorganiser(); }}><Icone nom="ordre" />Réorganiser</button>
        <div role="group" aria-label="Affichage" className="choix-pr">{([['moi', 'Mon ordre'], ['priorite', 'Par priorité']] as const).map(([t, n]) => <button type="button" key={t} className="bouton" aria-pressed={tri === t} onClick={() => { trier(t); fermer(); }}>{n}</button>)}</div>
      </>}
      {archives}
    </div></Boite>
  );
}
