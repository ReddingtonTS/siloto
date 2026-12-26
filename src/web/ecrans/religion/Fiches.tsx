import type { Key, ReactNode } from 'react';
import { useFeuillets } from '../../feuillets.tsx';

/** Sur téléphone : les fiches qui tiennent à l'écran, et des flèches pour les autres. */
export function FichesFeuilletees<T extends { id: Key }>({ l, nom, rendre }: { l: T[]; nom: string; rendre: (x: T) => ReactNode }) {
  const { liste, vues, commande } = useFeuillets<HTMLDivElement>(l.length, `${nom} précédentes`, `${nom} suivantes`);
  return <><div ref={liste} className="grille">{vues(l).map(rendre)}</div>{commande}</>;
}
