import { Adhkar } from './religion/Adhkar.tsx';
import { LectureCoran, Memorisation } from './religion/Coran.tsx';
import { Dons } from './religion/Dons.tsx';
import { Jeunes } from './religion/Jeunes.tsx';
import { Revisions } from './religion/Revisions.tsx';

const PARTIES = [['coran', 'Lecture', LectureCoran], ['memorisation', 'Mémorisation', Memorisation], ['adhkar', 'Adhkar', Adhkar], ['jeunes', 'Jeûnes', Jeunes], ['revisions', 'Révisions', Revisions], ['dons', 'Dons et zakat', Dons]] as const;

export function Religion({ partie }: { partie: string | undefined }) {
  const [ici, , Ecran] = PARTIES.find(([k]) => k === partie) ?? PARTIES[0];
  return (
    <main className="page">
      <div className="tete"><h1>Religion</h1></div>
      <div className="filtres" role="group" aria-label="Parties de Religion">{PARTIES.map(([k, n]) => <a key={k} className="bouton" href={`#/religion/${k}`} aria-current={k === ici ? 'page' : undefined}>{n}</a>)}</div>
      <Ecran />
    </main>
  );
}
