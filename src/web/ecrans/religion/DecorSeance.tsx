/** Décor de l'espace de mémorisation, d'après la maquette : une mosquée au crépuscule. */
export function Crepuscule() {
  const minaret = (x: number, h: number) => <path key={x} d={`M${x - 5} 170V${170 - h}h-3v-4h3v-22h-2v-4h3l4-13 4 13h3v4h-2v22h3v4h-3V170z`} />;
  const dome = (x: number, y: number, r: number) => <path key={`${x}-${y}`} d={`M${x - r} ${y}c-${r * 0.24}-${r * 0.72} ${r * 0.42}-${r * 1.02} ${r}-${r * 1.42} ${r * 0.58} ${r * 0.4} ${r * 1.24} ${r * 0.7} ${r} ${r * 1.42}zM${x - 0.8} ${y - r * 1.36}h1.600v-${r * 0.34}h-1.600z`} />;
  return (
    <svg className="crepuscule" aria-hidden="true" viewBox="0 0 520 170" preserveAspectRatio="xMaxYMax meet">
      <defs>
        <radialGradient id="cs-lueur" cx=".62" cy=".86" r=".62"><stop offset="0" stopColor="#ffe2a0" /><stop offset=".28" stopColor="#edb964" stopOpacity=".95" /><stop offset=".62" stopColor="#97955c" stopOpacity=".5" /><stop offset="1" stopColor="#0b3a2d" stopOpacity="0" /></radialGradient>
        <linearGradient id="cs-dome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3f7a58" /><stop offset=".4" stopColor="#1d5a41" /><stop offset="1" stopColor="#08281e" /></linearGradient>
        <linearGradient id="cs-mur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8f7f4d" /><stop offset="1" stopColor="#27402e" /></linearGradient>
        <linearGradient id="cs-pied" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#04251c" stopOpacity="0" /><stop offset="1" stopColor="#04251c" /></linearGradient>
        <linearGradient id="cs-bord"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".34" stopColor="#fff" /></linearGradient><mask id="cs-fondu"><path fill="url(#cs-bord)" d="M0 0h520v170H0z" /></mask>
      </defs>
      <g mask="url(#cs-fondu)">
        <path fill="url(#cs-lueur)" d="M0 0h520v170H0z" />
        <path fill="#234d39" opacity=".75" d="M0 150c40-14 62-44 98-46 26-2 40 22 66 24 30 2 40-20 70-20 40 0 60 24 100 22 44-2 60-38 96-38 36 0 54 26 90 34v44H0z" />
        <g fill="url(#cs-mur)">{minaret(196, 96)}{minaret(420, 96)}{minaret(244, 70)}{minaret(372, 70)}<path d="M214 134h188v36H214zM262 112h92v26h-92z" /></g>
        <g fill="url(#cs-dome)">{dome(308, 114, 42)}{dome(236, 136, 15)}{dome(380, 136, 15)}{dome(268, 134, 12)}{dome(348, 134, 12)}</g>
        <path fill="#f0c56d" d="M312 38a7 7 0 1 0 0 11 8 8 0 0 1 0-11z" />
        <g fill="#ffdf9a" opacity=".8">{[224, 242, 260, 278, 326, 344, 362, 380].map((x) => <path key={x} d={`M${x} 160v-9a4 4 0 0 1 8 0v9z`} />)}<path d="M298 164v-16a10 10 0 0 1 20 0v16z" /></g>
        <path fill="#0a3024" d="M0 170v-10c40-8 70 2 110-4 36-6 60 4 96 2 60 4 150 4 206 0 40-6 70-2 108-8v20z" /><path fill="url(#cs-pied)" d="M0 120h520v50H0z" />
      </g>
    </svg>
  );
}

/** Aile dorée du cartouche. L'autre côté est son reflet. */
export const Aile = () => (
  <svg className="aile" aria-hidden="true" viewBox="0 0 110 60"><g fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round">
    <path d="M108 4C92 4 92 14 82 17 70 20 66 9 56 13c-9 4-5 15 3 13 6-2 4-9-1-8M108 56c-16 0-16-10-26-13-12-3-16 8-26 4-9-4-5-15 3-13 6 2 4 9-1 8" />
    <path d="M50 30c-7-11-19-13-24-6-4 6 2 12 7 9 3-2 2-6-1-6M50 30c-7 11-19 13-24 6M25 30C18 23 10 25 3 30c7 5 15 7 22 0z" /><path d="M84 17c-3 6-3 20 0 26M72 30c6-7 14-7 20 0-6 7-14 7-20 0zM50 30h22" />
    <path d="M44 14c-6-6-13-4-15 2 6 2 11 2 15-2zM44 46c-6 6-13 4-15-2 6-2 11-2 15 2zM74 9c-3-6-10-6-14-2 4 4 9 5 14 2zM74 51c-3 6-10 6-14 2 4-4 9-5 14-2z" />
  </g><circle cx="82" cy="30" r="2.600" fill="currentColor" /><circle cx="3" cy="30" r="2" fill="currentColor" /></svg>
);
