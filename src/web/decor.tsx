import type { CSSProperties, ReactNode } from 'react';
import { avanceeJuz } from '../partage/coran.ts';
import { horaires, jourDe } from '../partage/salat.ts';
import { PRIERES, type NomPriere, type ReglagePriere } from '../partage/types-fiches.ts';
import { Icone, type NomIcone } from './icones.tsx';
import type { Teinte } from './modules.ts';

/** Un silo vu en coupe : les différentes strates d'une vie, rangées au même endroit. */
export function Logo({ taille = 32, clair = false }: { taille?: number; clair?: boolean }) {
  const id = clair ? 'silo-clair' : 'silo';
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 40 40">
      <clipPath id={id}><path d="M7 35.500V16a13 13 0 0 1 26 0v19.500a2.500 2.500 0 0 1-2.500 2.500h-21A2.500 2.500 0 0 1 7 35.500z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0h40v15.500c-7 5-13 5-20 0s-13-5-20 0z" fill="#e5ab43" />
        <path d="M0 18.500c7-5 13-5 20 0s13 5 20 0v7.500c-7-5-13-5-20 0s-13 5-20 0z" fill="#d2643f" />
        <path d="M0 29c7 5 13 5 20 0s13-5 20 0v11H0z" fill={clair ? '#cfe5d8' : 'var(--marque)'} />
      </g>
    </svg>
  );
}

export type Moment = 'aube' | 'jour' | 'soir' | 'nuit';
/** Moment de la journée : d'après les horaires réglés, sinon d'après l'heure. */
export function momentDe(maintenant: Date, reglage?: ReglagePriere): Moment {
  if (reglage) {
    const h = horaires(reglage, jourDe(maintenant)), t = maintenant.getTime(), m = 60_000;
    return t < h.fajr.getTime() || t > h.isha.getTime() ? 'nuit' : t < h.lever.getTime() + 40 * m ? 'aube' : t < h.maghrib.getTime() - 50 * m ? 'jour' : 'soir';
  }
  const h = maintenant.getHours();
  return h < 6 || h >= 22 ? 'nuit' : h < 9 ? 'aube' : h < 18 ? 'jour' : 'soir';
}

const ETOILES = [[90, 60], [210, 34], [330, 92], [455, 40], [540, 110], [640, 28], [735, 78], [860, 44], [960, 104], [1090, 36], [1150, 92], [150, 130], [400, 140]] as const;
/** Paysage de l'accueil : les silos et leurs champs, sous le ciel du moment. */
export function Paysage({ moment = 'jour' }: { moment?: Moment }) {
  return (
    <svg className="paysage" data-moment={moment} aria-hidden="true" viewBox="0 0 1200 360" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="ciel-a" /><stop offset=".58" className="ciel-b" /><stop offset="1" className="ciel-c" /></linearGradient>
        <radialGradient id="halo"><stop offset="0" className="halo" stopOpacity=".55" /><stop offset="1" className="halo" stopOpacity="0" /></radialGradient>
        <clipPath id="silo-a"><path d="M966 330V158a37 37 0 0 1 74 0v172z" /></clipPath><clipPath id="silo-b"><path d="M1050 330V198a29 29 0 0 1 58 0v132z" /></clipPath>
      </defs>
      <rect width="1200" height="360" fill="url(#ciel)" />
      {moment === 'nuit' && <g className="etoiles">{ETOILES.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1.4 : 2.2} />)}</g>}
      <g className="astre"><circle cx="838" cy="196" r="150" fill="url(#halo)" />{moment === 'nuit' ? <path d="M852 74a40 40 0 1 0 36 58 33 33 0 1 1-36-58z" /> : <circle cx="838" cy="196" r="44" />}</g>
      <path className="relief-1" d="M0 250c170-64 320-34 470-8s280 14 420-24 230-30 310-8v150H0z" />
      <path className="relief-2" d="M0 286c200-44 330-14 520 4s330-42 680-22v92H0z" />
      <g className="silos">
        <g clipPath="url(#silo-a)"><rect x="960" y="110" width="90" height="230" className="bande-1" /><path className="bande-2" d="M960 190c22-14 42-14 44 0s22 14 40 0v150h-84z" /><path className="bande-3" d="M960 246c22 14 42 14 44 0s22-14 40 0v100h-84z" /><rect x="960" y="110" width="22" height="230" className="lumiere" /></g>
        <g clipPath="url(#silo-b)"><rect x="1046" y="160" width="70" height="180" className="bande-2" /><path className="bande-1" d="M1046 232c16-11 30-11 34 0s18 11 32 0v110h-66z" /><path className="bande-3" d="M1046 276c16 11 30 11 34 0s18-11 32 0v70h-66z" /><rect x="1046" y="160" width="17" height="180" className="lumiere" /></g>
      </g>
      <path className="relief-3" d="M0 326c220-40 480-18 700-10s360-22 500-8v52H0z" />
      <path className="sillons" d="M0 344c260-26 520-10 740-6s320-14 460-6M120 360c220-14 420-12 620-4s300-8 440-6" />
    </svg>
  );
}

/**
 * La journée d'un seul regard : la courbe du soleil, l'horizon entre le lever et le maghrib, les cinq prières et l'instant présent.
 * Tout vient des horaires calculés ; le tracé de la hauteur est schématique.
 */
export function ArcJour({ reglage, jour, maintenant, faites }: { reglage: ReglagePriere; jour: string; maintenant: Date; faites?: (n: NomPriere) => boolean }) {
  const h = horaires(reglage, jour), debut = new Date(`${jour}T00:00:00`).getTime(), L = 640, H = 178, haut = 22, bas = 156;
  const x = (t: number) => ((t - debut) / 86_400_000) * L, midi = h.dhuhr.getTime();
  const y = (t: number) => bas - ((Math.cos(((t - midi) / 86_400_000) * 2 * Math.PI) + 1) / 2) * (bas - haut);
  const trace = Array.from({ length: 97 }, (_, i) => debut + i * 900_000).map((t) => `${x(t).toFixed(1)},${y(t).toFixed(1)}`).join(' ');
  const horizon = y(h.maghrib.getTime()), ici = maintenant.getTime(), visible = jourDe(maintenant) === jour, eveille = ici > h.lever.getTime() && ici < h.maghrib.getTime();
  return (
    <svg className="arc-jour" viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Course du soleil et prières de la journée">
      <defs><linearGradient id="clarte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--m-eclat)" stopOpacity=".42" /><stop offset="1" stopColor="var(--m-eclat)" stopOpacity="0" /></linearGradient><clipPath id="au-dessus"><rect width={L} height={horizon} /></clipPath></defs>
      <polygon points={`0,${H} ${trace} ${L},${H}`} fill="url(#clarte)" clipPath="url(#au-dessus)" />
      <line x1="0" x2={L} y1={horizon} y2={horizon} className="horizon" />
      <polyline points={trace} className="course" />
      <polyline points={trace} className="course vive" clipPath="url(#au-dessus)" />
      {PRIERES.map((n) => { const t = h[n].getTime(); return t < debut + 86_400_000 && <circle key={n} cx={x(t)} cy={y(t)} r="6.5" className={`station${faites?.(n) ? ' faite' : ''}`} />; })}
      {visible && <g><circle cx={x(ici)} cy={y(ici)} r="22" className="aura" /><circle cx={x(ici)} cy={y(ici)} r="10" className={eveille ? 'soleil' : 'soleil bas'} /></g>}
    </svg>
  );
}

const etoile = (cx: number, cy: number, r: number) => {
  // Étoile à huit branches, faite de deux carrés tournés de 45 degrés.
  const carre = (a: number) => Array.from({ length: 4 }, (_, i) => { const t = a + (i * Math.PI) / 2; return `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`; }).join('L');
  return `M${carre(0)}zM${carre(Math.PI / 4)}z`;
};
const grille = (n: number, m: number, f: (i: number, j: number) => ReactNode) => Array.from({ length: n * m }, (_, k) => f(k % n, Math.floor(k / n)));

/** Un dessin propre à chaque espace, tiré de ce qu'on y fait. Décoratif : il ne représente aucune donnée. */
const MOTIFS: Record<Teinte, ReactNode> = {
  siloto: <><path d="M0 90c60-30 110-30 170 0s110 30 190 0v90H0z" opacity=".5" /><path d="M0 130c60 30 110 30 170 0s110-30 190 0v50H0z" /></>,
  salat: <>{[40, 70, 100, 130].map((r) => <circle key={r} cx="250" cy="170" r={r} className="trait" />)}</>,
  religion: <g className="trait">{grille(5, 3, (i, j) => <path key={`${i}${j}`} d={etoile(60 + i * 70, 20 + j * 70, 34)} />)}{grille(4, 2, (i, j) => <path key={`b${i}${j}`} d={etoile(95 + i * 70, 55 + j * 70, 12)} />)}</g>,
  finances: <>{[40, 66, 54, 88, 76, 112, 132].map((h, i) => <rect key={i} x={70 + i * 40} y={180 - h} width="26" height={h + 8} rx="7" opacity={0.35 + i * 0.1} />)}</>,
  sport: <><path d="M0 180l60-52 34 22 62-84 42 50 34-30 62 62 66-20v52z" opacity=".55" /><path className="trait epais" d="M0 150l60-52 34 22 62-84 42 50 34-30 62 62 66-20" /></>,
  corps: <path className="trait epais" d="M0 100h84l16-34 26 84 26-122 24 96 14-24h170" />,
  famille: <g opacity=".7"><circle cx="150" cy="104" r="52" opacity=".5" /><circle cx="216" cy="74" r="40" opacity=".8" /><circle cx="262" cy="130" r="46" opacity=".6" /><circle cx="316" cy="66" r="26" /></g>,
  projets: <g><rect x="80" y="26" width="74" height="104" rx="12" opacity=".4" /><rect x="166" y="26" width="74" height="72" rx="12" opacity=".65" /><rect x="252" y="26" width="74" height="132" rx="12" opacity=".5" /><rect x="166" y="110" width="74" height="42" rx="12" /></g>,
  objectifs: <g className="trait epais">{[28, 56, 84, 112, 140].map((r) => <circle key={r} cx="268" cy="96" r={r} opacity={1 - r / 190} />)}</g>,
  calendrier: <>{grille(8, 5, (i, j) => <rect key={`${i}${j}`} x={70 + i * 34} y={10 + j * 34} width="24" height="24" rx="8" opacity={(i * 5 + j * 3) % 7 === 0 ? 1 : 0.3} />)}</>,
  documents: <><path d="M96 60h70l16 18h122v110H96z" opacity=".35" /><path d="M126 84h70l16 18h122v90H126z" opacity=".55" /><path d="M156 108h70l16 18h122v70H156z" /></>,
  idees: <g><rect x="110" y="42" width="84" height="84" rx="10" transform="rotate(-9 150 84)" opacity=".5" /><rect x="190" y="26" width="84" height="84" rx="10" transform="rotate(6 230 66)" opacity=".8" /><rect x="256" y="72" width="84" height="84" rx="10" transform="rotate(-4 298 114)" opacity=".6" /></g>,
  bilans: <><path d="M0 120c50-40 90-10 140-34s90-50 220-60v154H0z" opacity=".35" /><path d="M0 146c60-24 120 0 180-26s110-36 180-40v100H0z" opacity=".55" /><path d="M0 166c80-14 150 0 210-14s90-20 150-20v48H0z" /></>,
};
export const Motif = ({ teinte }: { teinte: Teinte }) => <svg className="motif" aria-hidden="true" viewBox="0 0 360 180" preserveAspectRatio="xMaxYMid slice">{MOTIFS[teinte]}</svg>;

/** En-tête d'un espace. `plein` : grand aplat coloré ; sinon, un fond légèrement teinté. */
export function Entete({ teinte, icone, titre, mot, plein = false, actions, children }: { teinte: Teinte; icone: NomIcone; titre: string; mot?: ReactNode; plein?: boolean; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className={`entete${plein ? ' plein' : ''}`}>
      <Motif teinte={teinte} />
      <div className="entete-titre"><span className="tuile"><Icone nom={icone} taille={24} /></span><div><h1>{titre}</h1>{mot && <p>{mot}</p>}</div></div>
      {children}
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

/** Rien à montrer pour l'instant : un petit dessin, une phrase, et une action si elle aide. */
export function Vide({ children, icone, action }: { children: ReactNode; icone?: NomIcone; action?: ReactNode }) {
  return (
    <div className="vide">
      <svg aria-hidden="true" viewBox="0 0 88 64" width="88" height="64"><path className="vide-a" d="M14 62V34a18 18 0 0 1 36 0v28z" /><path className="vide-b" d="M14 48c9-7 17-7 18 0s9 7 18 0v14H14z" /><path className="vide-a" d="M54 62V42a11 11 0 0 1 22 0v20z" /><path className="vide-trait" d="M2 62.500h84" /></svg>
      {icone && <span className="vide-icone"><Icone nom={icone} taille={18} /></span>}
      <p>{children}</p>{action}
    </div>
  );
}

export const style = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

/** Les trente parties du Coran, remplies jusqu'au dernier verset noté. */
export function Juz({ part }: { part: number }) {
  const j = avanceeJuz(part), entames = j.filter((x) => x > 0).length;
  return <div className="juz"><div role="img" aria-label={`Juz ${entames} sur 30`}>{j.map((x, i) => <i key={i} style={style({ '--p': `${x * 100}%` })} />)}</div><p className="discret">Juz {entames} sur 30, d'après votre dernier repère</p></div>;
}
