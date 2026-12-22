import { useId, type CSSProperties, type ReactNode } from 'react';
import { avanceeJuz } from '../partage/coran.ts';
import { horaires, jourDe } from '../partage/salat.ts';
import { PRIERES, type NomPriere, type ReglagePriere } from '../partage/types-fiches.ts';
import { Icone, type NomIcone } from './icones.tsx';
import type { Teinte } from './modules.ts';

/** Le dôme de Siloto, doré. */
export function Logo({ taille = 32 }: { taille?: number }) {
  const id = useId();
  return (
    <svg className="logo" aria-hidden="true" width={taille} height={taille} viewBox="0 0 40 40">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd876" /><stop offset="1" stopColor="#e9a42c" /></linearGradient></defs>
      <g fill={`url(#${id})`}><path d="M20 2.500c.5 2.300 1.900 3 1.900 4.700 0 1-.5 1.600-1.100 2 2.300 4.300 14.200 6.800 14.200 17 0 1.300-.2 2.500-.6 3.800H5.600C5.200 28.700 5 27.500 5 26.200c0-10.200 11.900-12.700 14.200-17-.6-.4-1.100-1-1.100-2 0-1.700 1.400-2.400 1.900-4.700z" /><path d="M4 32.600c10.600 1.500 21.400 1.500 32 0 .9-.1 1.500.6 1.300 1.500-.2.900-.7 1.400-1.500 1.500-10.500 1.300-21.100 1.300-31.600 0-.8-.1-1.300-.6-1.500-1.500-.2-.9.400-1.600 1.300-1.500z" /></g>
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

const ETOILES = [[900, 40], [1010, 96], [1120, 24], [1230, 70], [1330, 18], [1420, 88], [1500, 40], [1590, 12], [1900, 60], [1960, 20], [2080, 84], [600, 60], [300, 30], [40, 80]] as const;
// Les lignes de crête débordent largement du cadre : le paysage reste entier quelle que soit la largeur de l'écran.
const CRETES = {
  loin: 'M-1500 176c420-40 760 16 1180-14 260-18 420-52 700-40s420 58 700 34 380-62 620-34 520 30 1500 20',
  milieu: 'M-1500 210c300 50 700-60 1100-40 160 8 280 30 400 20 150-60 260-52 400-10s230 26 360-14 220-34 330 4 190 40 300 20 150-24 260 6 200-34 350-22c200 10 500 60 1200 20',
  pres: 'M-1500 250c400-50 900 10 1500-24 190-34 330-20 520 6s320-34 480-28 260 44 420 36 180-32 330-32 160 14 250 10c300 24 700 20 1200 0',
};
const pied = (d: string) => `${d}V620H-1500z`;
const cypres = (x: number, y: number, h: number) => `M${x} ${y}c${-h * 0.17} ${-h * 0.2} ${-h * 0.13} ${-h * 0.62} 0 ${-h} ${h * 0.13} ${h * 0.38} ${h * 0.17} ${h * 0.8} 0 ${h}z`;
/** Paysage de l'accueil : un chemin entre les collines, vers la silhouette d'une mosquée devant le soleil. Le ciel suit le moment ; rien ici n'est une donnée. */
export function Paysage({ moment = 'jour' }: { moment?: Moment }) {
  return (
    <svg className="paysage" data-moment={moment} aria-hidden="true" viewBox="0 0 2000 620" preserveAspectRatio="xMaxYMin slice">
      <defs>
        <radialGradient id="halo"><stop offset="0" className="halo" stopOpacity=".9" /><stop offset=".3" className="halo" stopOpacity=".5" /><stop offset=".62" className="halo" stopOpacity=".14" /><stop offset="1" className="halo" stopOpacity="0" /></radialGradient>
        <linearGradient id="disque" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="astre-a" /><stop offset="1" className="astre-b" /></linearGradient>
        <linearGradient id="relief-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="r1" /><stop offset=".5" className="r2" /></linearGradient>
        <linearGradient id="relief-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="r2" /><stop offset=".6" className="r3" /></linearGradient>
        <linearGradient id="fondu" x1="0" y1="0" x2="0" y2="1"><stop offset=".4" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id="sentier" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6d27c" stopOpacity=".95" /><stop offset=".3" stopColor="#c8b166" stopOpacity=".55" /><stop offset="1" stopColor="#7fa06a" stopOpacity="0" /></linearGradient>
        <mask id="estompe" maskUnits="userSpaceOnUse" x="-1500" y="0" width="5000" height="620"><rect x="-1500" width="5000" height="620" fill="url(#fondu)" /></mask>
      </defs>
      {moment === 'nuit' && <g className="etoiles">{ETOILES.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1.4 : 2.2} />)}</g>}
      <ellipse cx="1690" cy="172" rx="400" ry="225" fill="url(#halo)" />
      <g mask="url(#estompe)">
        <path d={pied(CRETES.loin)} fill="url(#relief-a)" opacity=".42" />
        <path d={pied(CRETES.milieu)} fill="url(#relief-a)" opacity=".86" /><path d={CRETES.milieu} className="crete" />
      </g>
      <circle cx="1690" cy="180" r="70" fill="url(#disque)" />
      <g mask="url(#estompe)">
        <path d={pied(CRETES.pres)} fill="url(#relief-b)" />
      </g>
      <path d={CRETES.pres} className="crete vive" />
      <path className="courbes" d="M1130 262c120-10 210 14 330 8M1040 290c150-14 260 22 420 8M1850 246c70 10 180 4 330-4M1880 272c90 12 200 4 340-6M700 262c110 18 220 14 320-6" />
      <path fill="url(#sentier)" d="M1716 212c44 4 78 9 74 22-6 20-150 22-214 48-60 25 8 40 22 66 18 36-120 52-226 100-70 32-130 90-160 172h170c4-70 40-122 110-156 96-46 208-70 190-118-10-28-70-36-20-58 60-26 170-28 176-56 3-16-50-20-122-20z" />
      <g className="mosquee">
        <path d={[cypres(1700, 214, 34), cypres(1712, 215, 24), cypres(1884, 214, 40), cypres(1900, 215, 28)].join('')} />
        <path d="M1718 214v-11h7v-9c0-9 11-12 14-19 3 7 14 10 14 19v9h4c-3-26 27-31 34-48 7 17 37 22 34 48h9v-82h-4v-6h4v-15h-3v-5h3c0-9 6-12 8.500-20 2.500 8 8.500 11 8.500 20h3v5h-3v15h4v6h-4v93z" />
        <path d="M1791 156v-9M1739 176v-7M1842.500 76V67" className="fleche" />
        <path d="M1794.600 138.400a4.600 4.600 0 1 0 .1 7.200 5.200 5.200 0 0 1-.1-7.200zM1741.700 162.200a3.500 3.500 0 1 0 .1 5.400 4 4 0 0 1-.1-5.400zM1845.700 58.900a4 4 0 1 0 .1 6.200 4.600 4.600 0 0 1-.1-6.200z" />
        <path className="lueurs" d="M1787.500 212v-13a3.500 3.500 0 0 1 7 0v13zM1772 212v-9a2.500 2.500 0 0 1 5 0v9zM1805 212v-9a2.500 2.500 0 0 1 5 0v9zM1841 113v-7a1.500 1.500 0 0 1 3 0v7z" />
      </g>
    </svg>
  );
}

/**
 * La journée d'un seul regard : la courbe du soleil, l'horizon entre le lever et le maghrib, les cinq prières et l'instant présent.
 * Tout vient des horaires calculés ; le tracé de la hauteur est schématique.
 */
export function ArcJour({ reglage, jour, maintenant, faites, large = false }: { reglage: ReglagePriere; jour: string; maintenant: Date; faites?: (n: NomPriere) => boolean; large?: boolean }) {
  const h = horaires(reglage, jour), debut = new Date(`${jour}T00:00:00`).getTime(), L = large ? 1100 : 640, H = 178, haut = 22, bas = 156;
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
export function Juz({ part, mot = "d'après votre dernier repère" }: { part: number; mot?: string | undefined }) {
  const j = avanceeJuz(part), entames = j.filter((x) => x > 0).length;
  return <div className="juz"><div role="img" aria-label={`Juz ${entames} sur 30`}>{j.map((x, i) => <i key={i} style={style({ '--p': `${x * 100}%` })} />)}</div><p className="discret">Juz {entames} sur 30, {mot}</p></div>;
}
