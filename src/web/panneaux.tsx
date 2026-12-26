import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

const ETROIT = matchMedia('(max-width: 619px)'), HAUT = matchMedia('(min-width: 760px) and (min-height: 950px)');
const useEcran = (m: MediaQueryList) => useSyncExternalStore((f) => { m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => m.matches);
/** Un téléphone tenu droit : la même limite que dans les feuilles de style. */
export const useEtroit = () => useEcran(ETROIT);
/** Une tablette droite ou un grand écran : deux graphiques tiennent sous le reste. */
export const useHaut = () => useEcran(HAUT);

/** Où l'on en est, sous ce que l'on fait glisser. */
export const Place = ({ ici, total }: { ici: number; total: number }) => (total < 2 ? null : <p className="place-p">{total <= 12 && <span aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} data-ici={i === ici || undefined} />)}</span>}{ici + 1} sur {total}</p>);

/** Les panneaux d'un défilé : ses enfants, ou les leurs quand un cadre ne sert qu'à la mise en page des grands écrans. */
const panneauxDe = (e: Element): HTMLElement[] => ([...e.children] as HTMLElement[]).flatMap((c) => (c.tagName === 'DIALOG' ? [] : getComputedStyle(c).display === 'contents' ? panneauxDe(c) : c.getClientRects().length ? [c] : []));
/** Le dernier panneau regardé de chaque page : au retour d'un détail, on le retrouve. */
const regardes = new Map<string, number>();

/** Sur téléphone, un bloc par écran : on glisse vers la gauche ou la droite. Ailleurs, la page reste telle quelle. */
export function Panneaux({ page, children }: { page: string; children: ReactNode }) {
  return useEtroit() ? <Defile page={page}>{children}</Defile> : <>{children}</>;
}
/** Des petits blocs qui partagent un même panneau sur téléphone. */
export const Groupe = ({ children }: { children: ReactNode }) => (useEtroit() ? <div className="groupe-p">{children}</div> : <>{children}</>);

function Defile({ page, children }: { page: string; children: ReactNode }) {
  const cadre = useRef<HTMLDivElement>(null), [place, setPlace] = useState({ ici: 0, total: 0 });
  useLayoutEffect(() => {
    const c = cadre.current!, debut = (l: HTMLElement[], i: number) => l[i]!.offsetLeft - l[0]!.offsetLeft;
    const voulu = regardes.get(page) ?? 0;
    let touche = false, connus = -1;
    const suivre = () => {
      const l = panneauxDe(c);
      // Des panneaux arrivés après coup (un livre qui se lit) décaleraient ce que l'on voit : tant que personne n'a rien fait glisser, on reste où l'on voulait arriver.
      if (!touche && l.length !== connus && l.length > 1) c.scrollLeft = debut(l, Math.min(voulu, l.length - 1));
      connus = l.length;
      const ici = l.length > 1 ? Math.min(l.length - 1, Math.round(c.scrollLeft / debut(l, 1))) : 0;
      setPlace((p) => (p.ici === ici && p.total === l.length ? p : { ici, total: l.length }));
      if (touche) regardes.set(page, ici);
      // Un panneau trop long défile chez lui. Un fondu signale qu'il en reste dessous.
      for (const p of l) p.toggleAttribute('data-suite', p.scrollHeight - p.clientHeight - p.scrollTop > 6);
    };
    suivre();
    const tailles = new ResizeObserver(suivre), contenu = new MutationObserver(suivre);
    tailles.observe(c); contenu.observe(c, { childList: true, subtree: true });
    // En capture : le défilement d'un panneau ne remonte pas.
    // Au clavier, l'aimantation ramènerait au bloc précédent : celui qui reçoit le focus vient à l'écran.
    const gestes = ['pointerdown', 'touchstart', 'wheel'] as const, agir = () => { touche = true; };
    for (const g of gestes) c.addEventListener(g, agir, { passive: true });
    const viser = (e: FocusEvent) => { agir(); const l = panneauxDe(c), i = l.findIndex((p) => p.contains(e.target as Node)); if (i >= 0 && l.length > 1 && i !== Math.round(c.scrollLeft / debut(l, 1))) c.scrollLeft = debut(l, i); };
    c.addEventListener('focusin', viser); c.addEventListener('scroll', suivre, true); c.addEventListener('toggle', suivre, true);
    return () => { tailles.disconnect(); contenu.disconnect(); for (const g of gestes) c.removeEventListener(g, agir); c.removeEventListener('focusin', viser); c.removeEventListener('scroll', suivre, true); c.removeEventListener('toggle', suivre, true); };
  }, [page]);
  return <><div ref={cadre} className="defile-p">{children}</div><Place {...place} /></>;
}
