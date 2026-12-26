import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icone } from './icones.tsx';

/** Au plus ce nombre d'éléments est mis en place pour être mesuré. */
const LOT = 40;

/**
 * Une liste qui tient dans la hauteur que lui laisse la page : seuls les éléments entiers se voient, les autres sont à un appui.
 * La feuille de style borne la liste (`.liste-t`) ; le nombre d'éléments par feuillet vient de leur hauteur réelle.
 * `memoire` garde le feuillet regardé quand on quitte la page puis y revient.
 */
export function useFeuillets<E extends HTMLElement = HTMLUListElement>(total: number, avant: string, apres: string, memoire?: { pile: number[] }) {
  const liste = useRef<E>(null), barre = useRef<HTMLDivElement>(null), [pile, ecrire] = useState(memoire?.pile ?? [0]), [n, setN] = useState(LOT);
  const setPile = (p: number[]) => { if (memoire) memoire.pile = p; ecrire(p); };
  // Après une suppression, le feuillet regardé peut ne plus exister.
  const utiles = pile.filter((d) => d === 0 || d < total), debut = utiles.at(-1)!;
  const mesurer = () => {
    const ul = liste.current, b = barre.current;
    if (!ul || !b) return;
    const l = [...ul.children] as HTMLElement[];
    const entiers = () => { const bas = ul.getBoundingClientRect().bottom + 1, k = l.findIndex((e) => e.getBoundingClientRect().bottom > bas); return k < 0 ? l.length : Math.max(1, k); };
    const montrer = (k: number) => l.forEach((e, i) => { e.style.display = i < k ? '' : 'none'; });
    montrer(l.length);
    b.style.display = 'none';
    let k = entiers();
    if (debut > 0 || k < total) { b.style.display = ''; k = entiers(); }
    montrer(k);
    setN(k);
  };
  const derniere = useRef(mesurer), ecrit = useRef(n);
  // Écrire « 1 à 4 sur 12 » ne relance pas la mesure : elle ne peut donc pas tourner en rond.
  useLayoutEffect(() => { derniere.current = mesurer; if (ecrit.current === n) mesurer(); ecrit.current = n; });
  useEffect(() => {
    const o = new ResizeObserver(() => derniere.current()), page = liste.current?.closest('main');
    if (page) for (const e of [page, ...page.querySelectorAll('.corps-t, .corps-t > *')]) o.observe(e);
    // Une couverture ou un message arrivé après coup change la hauteur d'un élément. La mesure ne touche que des styles : elle ne se relance pas elle-même.
    const contenu = new MutationObserver(() => derniere.current());
    if (liste.current) contenu.observe(liste.current, { childList: true, subtree: true });
    void document.fonts.ready.then(() => derniere.current());
    return () => { o.disconnect(); contenu.disconnect(); };
  }, []);
  const fin = Math.min(total, debut + n);
  return {
    liste,
    vues: <T,>(l: T[]) => l.slice(debut, debut + LOT),
    commande: (
      <div ref={barre} className="feuillets">
        <button type="button" className="rond" aria-label={avant} disabled={debut === 0} onClick={() => setPile(utiles.slice(0, -1))}><Icone nom="avant" taille={20} /></button>
        <span role="status">{debut + 1 === fin ? fin : `${debut + 1} à ${fin}`} sur {total}</span>
        <button type="button" className="rond" aria-label={apres} disabled={fin >= total} onClick={() => setPile([...utiles, fin])}><Icone nom="apres" taille={20} /></button>
      </div>
    ),
  };
}
