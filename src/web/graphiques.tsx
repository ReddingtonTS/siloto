import { useEffect, useRef, useState, type PointerEvent } from 'react';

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
const HAUT = 170, BAS = 26, GAUCHE = 52;
export interface Point { nom: string; valeur: number | null }

function Axe({ marques, y, l, dire }: { marques: number[]; y: (v: number) => number; l: number; dire: (v: number) => string }) {
  return <>{marques.map((m) => <g key={m}><line x1={GAUCHE} x2={l} y1={y(m)} y2={y(m)} className="grille-trait" /><text x={GAUCHE - 8} y={y(m) + 4} textAnchor="end">{dire(m)}</text></g>)}</>;
}

/** Une mesure dans le temps. `points` est daté et trié ; `x` va de 0 à 1. */
export function Courbe({ titre, points, dire }: { titre: string; points: { nom: string; valeur: number; x: number }[]; dire: (v: number) => string }) {
  const [cadre, l] = useLargeur();
  const [vise, setVise] = useState<number | null>(null);
  const marques = reperes(Math.min(...points.map((p) => p.valeur)), Math.max(...points.map((p) => p.valeur)));
  const y = (v: number) => HAUT - ((v - marques[0]!) / (marques.at(-1)! - marques[0]!)) * (HAUT - 14), x = (p: { x: number }) => GAUCHE + 6 + p.x * (l - GAUCHE - 12);
  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const ici = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setVise(points.reduce((m, p, i) => (Math.abs(x(p) - ici) < Math.abs(x(points[m]!) - ici) ? i : m), 0));
  };
  const p = points[vise ?? points.length - 1]!;
  return (
    <figure className="graphique"><figcaption>{titre}<span className="discret">{p.nom} : <strong>{dire(p.valeur)}</strong></span></figcaption>
      <div ref={cadre}>{l > 0 && <svg width={l} height={HAUT + BAS} role="img" aria-label={`${titre}, de ${dire(points[0]!.valeur)} à ${dire(points.at(-1)!.valeur)}`} onPointerMove={viser} onPointerDown={viser} onPointerLeave={() => setVise(null)}>
        <Axe marques={marques} y={y} l={l} dire={dire} />
        {vise !== null && <line x1={x(p)} x2={x(p)} y1={8} y2={HAUT} className="viseur" />}
        <polyline points={points.map((q) => `${x(q)},${y(q.valeur)}`).join(' ')} className="courbe" />
        <circle cx={x(p)} cy={y(p.valeur)} r="5" className="repere" />
        <text x={GAUCHE} y={HAUT + 20}>{points[0]!.nom}</text><text x={l - 2} y={HAUT + 20} textAnchor="end">{points.at(-1)!.nom}</text>
      </svg>}</div>
    </figure>
  );
}

/** Une quantité par période. Une période sans donnée n'a pas de barre : elle n'est pas présentée comme un zéro. */
export function Barres({ titre, points, dire }: { titre: string; points: Point[]; dire: (v: number) => string }) {
  const [cadre, l] = useLargeur();
  const [vise, setVise] = useState<number | null>(null);
  const marques = reperes(0, Math.max(...points.map((p) => p.valeur ?? 0)));
  const y = (v: number) => HAUT - (v / marques.at(-1)!) * (HAUT - 14), pas = (l - GAUCHE) / points.length, large = Math.min(24, Math.max(2, pas - 2)), saut = Math.ceil(28 / pas);
  const viser = (e: PointerEvent<SVGSVGElement>) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - GAUCHE) / pas); setVise(points[i] ? i : null); };
  const p = vise === null ? null : points[vise];
  return (
    <figure className="graphique"><figcaption>{titre}<span className="discret">{p ? <>{p.nom} : <strong>{p.valeur === null ? 'rien de noté' : dire(p.valeur)}</strong></> : 'Touchez une barre pour le détail'}</span></figcaption>
      <div ref={cadre}>{l > 0 && <svg width={l} height={HAUT + BAS} role="img" aria-label={titre} onPointerMove={viser} onPointerDown={viser} onPointerLeave={() => setVise(null)}>
        <Axe marques={marques} y={y} l={l} dire={dire} />
        {points.map((q, i) => {
          const g = GAUCHE + i * pas + (pas - large) / 2, h = HAUT - y(q.valeur ?? 0), r = Math.min(4, h, large / 2);
          return <g key={i}>{q.valeur !== null && h > 0 && <path className="barre" opacity={vise === null || vise === i ? 1 : 0.45} d={`M${g} ${HAUT}V${HAUT - h + r}q0 ${-r} ${r} ${-r}h${large - 2 * r}q${r} 0 ${r} ${r}V${HAUT}z`} />}
            {i % saut === 0 && <text x={g + large / 2} y={HAUT + 20} textAnchor="middle">{q.nom.split(' ')[0]!.slice(0, 4)}</text>}</g>;
        })}
      </svg>}</div>
      <details><summary>Voir les chiffres</summary><ul>{points.filter((q) => q.valeur !== null).map((q) => <li className="ligne" key={q.nom}><span>{q.nom}</span><span className="montant">{dire(q.valeur!)}</span></li>)}</ul></details>
    </figure>
  );
}
