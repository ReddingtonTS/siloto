import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';

function useLargeur() {
  const cadre = useRef<HTMLDivElement>(null);
  const [l, setL] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setL(Math.floor(e!.contentRect.width)));
    o.observe(cadre.current!);
    return () => o.disconnect();
  }, []);
  return [cadre, l] as const;
}

/** Deux ou trois repères ronds qui encadrent les valeurs. */
function reperes(min: number, max: number): number[] {
  const brut = (max - min || Math.abs(max) || 1) / 2, dix = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 5, 10].map((n) => n * dix).find((p) => p >= brut)!;
  const r = [];
  for (let v = Math.floor(min / pas) * pas; ; v += pas) { r.push(v); if (v >= max) return r; }
}
const HAUT = 178, BAS = 26, GAUCHE = 54;
export interface Point { nom: string; valeur: number | null }

function Axe({ marques, y, l, dire }: { marques: number[]; y: (v: number) => number; l: number; dire: (v: number) => string }) {
  return <>{marques.map((m) => <g key={m}><line x1={GAUCHE} x2={l} y1={y(m)} y2={y(m)} className="grille-trait" /><text x={GAUCHE - 10} y={y(m) + 4} textAnchor="end">{dire(m)}</text></g>)}</>;
}

/** Une mesure dans le temps. `points` est daté et trié ; `x` va de 0 à 1. */
export function Courbe({ titre, points, dire, zero = false }: { titre: string; points: { nom: string; valeur: number; x: number }[]; dire: (v: number) => string; zero?: boolean }) {
  const [cadre, l] = useLargeur(), id = useId();
  const [vise, setVise] = useState<number | null>(null);
  const marques = reperes(zero ? 0 : Math.min(...points.map((p) => p.valeur)), Math.max(...points.map((p) => p.valeur)));
  const y = (v: number) => HAUT - ((v - marques[0]!) / (marques.at(-1)! - marques[0]!)) * (HAUT - 14), x = (p: { x: number }) => GAUCHE + 8 + p.x * (l - GAUCHE - 18);
  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const ici = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setVise(points.reduce((m, p, i) => (Math.abs(x(p) - ici) < Math.abs(x(points[m]!) - ici) ? i : m), 0));
  };
  const p = points[vise ?? points.length - 1]!, trace = points.map((q) => `${x(q)},${y(q.valeur)}`).join(' ');
  return (
    <figure className="graphique"><figcaption>{titre}<span className="discret">{p.nom} : <strong>{dire(p.valeur)}</strong></span></figcaption>
      <div ref={cadre}>{l > 0 && <svg width={l} height={HAUT + BAS} role="img" aria-label={`${titre}, de ${dire(points[0]!.valeur)} à ${dire(points.at(-1)!.valeur)}`} onPointerMove={viser} onPointerDown={viser} onPointerLeave={() => setVise(null)}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--m)" stopOpacity=".26" /><stop offset="1" stopColor="var(--m)" stopOpacity="0" /></linearGradient></defs>
        <Axe marques={marques} y={y} l={l} dire={dire} />
        <polygon points={`${x(points[0]!)},${HAUT} ${trace} ${x(points.at(-1)!)},${HAUT}`} fill={`url(#${id})`} className="surface" />
        {vise !== null && <line x1={x(p)} x2={x(p)} y1={8} y2={HAUT} className="viseur" />}
        <polyline points={trace} className="courbe" />
        {points.length < 16 && points.map((q, i) => <circle key={i} cx={x(q)} cy={y(q.valeur)} r="4" className="point-mesure" />)}
        <circle cx={x(p)} cy={y(p.valeur)} r="6" className="repere" />
        <text x={GAUCHE} y={HAUT + 20}>{points[0]!.nom}</text><text x={Math.min(l - 2, x(points.at(-1)!) + 34)} y={HAUT + 20} textAnchor="end">{points.at(-1)!.nom}</text>
      </svg>}</div>
    </figure>
  );
}

/** Une quantité par période. Une période sans donnée n'a pas de barre : elle n'est pas présentée comme un zéro. `unite` : repères ronds dans cette unité, 60 pour des heures. */
export function Barres({ titre, points, dire, court, unite = 1 }: { titre: string; points: Point[]; dire: (v: number) => string; court?: ((nom: string) => string) | undefined; unite?: number }) {
  const [cadre, l] = useLargeur();
  const [vise, setVise] = useState<number | null>(null);
  const marques = reperes(0, Math.max(...points.map((p) => p.valeur ?? 0)) / unite).map((m) => m * unite);
  const y = (v: number) => HAUT - (v / marques.at(-1)!) * (HAUT - 14), pas = (l - GAUCHE) / points.length, large = Math.min(24, Math.max(3, pas - 2)), saut = Math.ceil(30 / pas);
  const viser = (e: PointerEvent<SVGSVGElement>) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - GAUCHE) / pas); setVise(points[i] ? i : null); };
  const p = vise === null ? null : points[vise];
  return (
    <figure className="graphique"><figcaption>{titre}<span className="discret">{p ? <>{p.nom} : <strong>{p.valeur === null ? 'rien de noté' : dire(p.valeur)}</strong></> : 'Touchez une barre pour le détail'}</span></figcaption>
      <div ref={cadre}>{l > 0 && <svg width={l} height={HAUT + BAS} role="img" aria-label={titre} onPointerMove={viser} onPointerDown={viser} onPointerLeave={() => setVise(null)}>
        <Axe marques={marques} y={y} l={l} dire={dire} />
        {points.map((q, i) => {
          const g = GAUCHE + i * pas + (pas - large) / 2, h = HAUT - y(q.valeur ?? 0), r = Math.min(4, h, large / 2);
          return <g key={i}>{q.valeur !== null && h > 0 && <path className="barre-g" opacity={vise === null || vise === i ? 1 : 0.4} d={`M${g} ${HAUT}V${HAUT - h + r}q0 ${-r} ${r} ${-r}h${large - 2 * r}q${r} 0 ${r} ${r}V${HAUT}z`} />}
            {i % saut === 0 && <text x={g + large / 2} y={HAUT + 20} textAnchor="middle">{court ? court(q.nom) : q.nom.split(' ')[0]!.slice(0, 4)}</text>}</g>;
        })}
      </svg>}</div>
      <details><summary>Voir les chiffres</summary><ul>{points.filter((q) => q.valeur !== null).map((q) => <li className="ligne" key={q.nom}><span>{q.nom}</span><span className="montant">{dire(q.valeur!)}</span></li>)}</ul></details>
    </figure>
  );
}

/** Quelques barres sans axe, pour une carte de l'accueil. Une case sans donnée garde un simple trait. */
export function MiniBarres({ points, titre }: { titre: string; points: (Point & { ici?: boolean })[] }) {
  const max = Math.max(1, ...points.map((p) => p.valeur ?? 0));
  return <div className="mini" role="img" aria-label={titre}>{points.map((p, i) => <span key={i} className={p.ici ? 'ici' : undefined}><i className={p.valeur ? undefined : 'rien'} style={p.valeur ? { height: `${Math.max(8, (p.valeur / max) * 74)}%` } : undefined} />{p.nom}</span>)}</div>;
}

/** Part atteinte, de 0 à 1. */
export function Anneau({ part, taille = 64, trait = 7, nom, children }: { part: number; taille?: number; trait?: number; nom: string; children?: ReactNode }) {
  const r = (taille - trait) / 2, tour = 2 * Math.PI * r, p = Math.min(1, Math.max(0, part));
  return (
    <span className="anneau" role="img" aria-label={nom}>
      <svg width={taille} height={taille} aria-hidden="true"><circle className="piste" cx={taille / 2} cy={taille / 2} r={r} strokeWidth={trait} />{p > 0 && <circle className="part" cx={taille / 2} cy={taille / 2} r={r} strokeWidth={trait} strokeDasharray={`${p * tour} ${tour}`} />}</svg>
      {children && <span aria-hidden="true">{children}</span>}
    </span>
  );
}

/** Une somme et ce qui la compose, dans un ordre fixe : la couleur suit toujours la même part. */
export function Repartition({ titre, parts, dire }: { titre: string; parts: { nom: string; valeur: number; serie: 1 | 2 | 3 }[]; dire: (v: number) => string }) {
  const vues = parts.filter((p) => p.valeur > 0);
  return (
    <figure className="graphique"><figcaption>{titre}</figcaption>
      <div className="repartition" role="img" aria-label={vues.map((p) => `${p.nom} ${dire(p.valeur)}`).join(', ')}>{vues.map((p) => <i key={p.nom} className={`s${p.serie}`} style={{ flexGrow: p.valeur, flexBasis: 0 }} />)}</div>
      <ul className="legende-r">{parts.map((p) => <li key={p.nom}><i className={`s${p.serie}`} />{p.nom} <strong>{dire(p.valeur)}</strong></li>)}</ul>
    </figure>
  );
}
