import { Entete } from '../decor.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { Adhkar } from './religion/Adhkar.tsx';
import { LectureCoran, Memorisation } from './religion/Coran.tsx';
import { Dons } from './religion/Dons.tsx';
import { Jeunes } from './religion/Jeunes.tsx';
import { Revisions } from './religion/Revisions.tsx';

const PARTIES: readonly (readonly [string, string, () => React.ReactNode, NomIcone])[] = [['coran', 'Lecture', LectureCoran, 'livre'], ['memorisation', 'Mémorisation', Memorisation, 'menu'], ['adhkar', 'Adhkar', Adhkar, 'salat'], ['jeunes', 'Jeûnes', Jeunes, 'lever'], ['revisions', 'Révisions', Revisions, 'repeter'], ['dons', 'Dons et zakat', Dons, 'don']];

export function Religion({ partie }: { partie: string | undefined }) {
  const [ici, , Ecran] = PARTIES.find(([k]) => k === partie) ?? PARTIES[0]!;
  return (
    <main className="page religion">
      <Entete plein teinte="religion" icone="livre" titre="Religion" mot="Un temps pour lire, réciter et apprendre">
        <div className="onglets" role="group" aria-label="Parties de Religion">{PARTIES.map(([k, n, , i]) => <a key={k} href={`#/religion/${k}`} aria-current={k === ici ? 'page' : undefined}><Icone nom={i} taille={18} />{n}</a>)}</div>
      </Entete>
      <Ecran />
    </main>
  );
}
