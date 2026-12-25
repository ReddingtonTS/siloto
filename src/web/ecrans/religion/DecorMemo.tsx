/** Décor de l'en-tête de Mémorisation, d'après la maquette du 25 décembre 2026 : une arche ajourée, une mosquée au couchant, un livre sur son lutrin et une lanterne. */
export function DecorMemo() {
  const minaret = (x: number, y: number, h: number, e = 1) => <path key={x} d={`M${x - 4 * e} ${y}V${y - h}h${-2.5 * e}v${-3 * e}h${2 * e}v${-15 * e}h${-1.5 * e}v${-3 * e}h${2 * e}l${4 * e} ${-15 * e} ${4 * e} ${15 * e}h${2 * e}v${3 * e}h${-1.5 * e}v${15 * e}h${2 * e}v${3 * e}h${-2.5 * e}V${y}z`} />;
  const dome = (x: number, y: number, r: number) => <path key={x} d={`M${x - r} ${y}c${-r * 0.22}${-r * 0.7} ${r * 0.42}${-r} ${r}${-r * 1.38} ${r * 0.58} ${r * 0.38} ${r * 1.22} ${r * 0.68} ${r} ${r * 1.38}zM${x - 0.9} ${y - r * 1.3}h1.800v${-r * 0.42}h-1.800z`} />;
  const page = <><path fill="url(#dm-page)" d="M0 0c-15-20-52-27-92-13l13-52c33-11 65-5 79 12z" /><path fill="none" stroke="#b98a3c" strokeWidth="1.100" d="M-6-11c-17-14-46-18-75-9l9-37c25-7 50-3 66 9z" />
    <g fill="none" stroke="#7a5a30" strokeWidth="1.500" strokeDasharray="9 2.500 5 2 12 3" opacity=".72">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${-12} ${-16 - i * 6.6}c-15-10-38-13-${60 - i}-8`} />)}</g></>;
  return (
    <svg className="decor-memo" aria-hidden="true" viewBox="0 0 760 190" preserveAspectRatio="xMaxYMin slice">
      <defs>
        <linearGradient id="dm-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d4a48" /><stop offset=".45" stopColor="#4d7a63" /><stop offset=".78" stopColor="#e0a551" /><stop offset="1" stopColor="#f3c878" /></linearGradient>
        <radialGradient id="dm-soleil"><stop offset="0" stopColor="#fff0bd" /><stop offset=".3" stopColor="#ffd27a" stopOpacity=".75" /><stop offset="1" stopColor="#f0a84a" stopOpacity="0" /></radialGradient>
        <radialGradient id="dm-lueur"><stop offset="0" stopColor="#ffd98a" stopOpacity=".95" /><stop offset=".35" stopColor="#f2a53c" stopOpacity=".5" /><stop offset="1" stopColor="#e08a20" stopOpacity="0" /></radialGradient>
        <linearGradient id="dm-or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe3a0" /><stop offset=".5" stopColor="#d59a3c" /><stop offset="1" stopColor="#8a5a1c" /></linearGradient>
        <linearGradient id="dm-page" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff6dc" /><stop offset=".75" stopColor="#f3deae" /><stop offset="1" stopColor="#c99f5f" /></linearGradient>
        <linearGradient id="dm-bois" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c07c3a" /><stop offset="1" stopColor="#4b260e" /></linearGradient>
        <linearGradient id="dm-verre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffb84a" /><stop offset=".55" stopColor="#fff2c0" /><stop offset="1" stopColor="#f79a2c" /></linearGradient>
        <pattern id="dm-jour" width="22" height="22" patternUnits="userSpaceOnUse"><path fill="none" stroke="#c89545" strokeWidth="1.300" d="M11 1l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM0 0l8 8M22 0l-8 8M0 22l8-8M22 22l-8-8" /></pattern>
        <linearGradient id="dm-g"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".2" stopColor="#fff" /></linearGradient><linearGradient id="dm-b" x1="0" y1="0" x2="0" y2="1"><stop offset=".62" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <mask id="dm-m1"><path fill="url(#dm-g)" d="M0 0h760v190H0z" /></mask><mask id="dm-m2"><path fill="url(#dm-b)" d="M0 0h760v190H0z" /></mask>
      </defs>
      <g mask="url(#dm-m1)"><g mask="url(#dm-m2)">
        <path fill="url(#dm-ciel)" d="M0 0h760v190H0z" /><circle cx="330" cy="128" r="150" fill="url(#dm-soleil)" />
        <g fill="#fff3cf" opacity=".28"><ellipse cx="300" cy="46" rx="70" ry="4" /><ellipse cx="430" cy="30" rx="54" ry="3.500" /><ellipse cx="390" cy="62" rx="84" ry="4" /></g>
        <g fill="#3f7a68" opacity=".75">{minaret(262, 160, 70, 0.8)}{minaret(446, 160, 74, 0.8)}{dome(290, 140, 15)}{dome(418, 140, 15)}<path d="M200 160v-20h20v-9h26v9h40v-8h140v8h34v-7h30v7h40v20z" /></g>
        <g fill="#0c4a40">{minaret(306, 170, 92)}{minaret(404, 170, 92)}{dome(355, 116, 32)}{dome(323, 134, 11)}{dome(387, 134, 11)}{dome(240, 150, 13)}{dome(470, 150, 15)}<path d="M200 190v-32h30v-8h22v8h48v-26h26v-17h58v17h26v26h44v-8h32v8h40v32z" /></g>
        <g fill="#ffd98a" opacity=".9">{[332, 343, 367, 378].map((x) => <path key={x} d={`M${x - 2.5} 152v-9a2.500 2.500 0 0 1 5 0v9z`} />)}<path d="M349 160v-14a6 6 0 0 1 12 0v14z" /></g>
        <path fill="#08362c" d="M0 0h232v190h-36V104c0-34-30-44-54-84-24 40-54 50-54 84v86H0z" /><path fill="url(#dm-jour)" d="M0 0h232v190h-36V104c0-34-30-44-54-84-24 40-54 50-54 84v86H0z" />
        <path fill="none" stroke="url(#dm-or)" strokeWidth="5" d="M88 190v-86c0-34 30-44 54-84 24 40 54 50 54 84v86" /><path fill="none" stroke="#ffe6ab" strokeWidth="1.200" d="M97 190v-85c0-29 26-40 45-70 19 30 45 41 45 70v85M232 0v190" />
        <path fill="#07332a" d="M460 190c40-34 100-44 170-44s110 14 130 22v22z" opacity=".85" />
      </g></g>
      <circle cx="702" cy="104" r="112" fill="url(#dm-lueur)" />
      <g transform="translate(572 112)">
        <path fill="url(#dm-bois)" d="M-74-4l12-7L62 66l-14 8z" /><path fill="url(#dm-bois)" d="M74-4l-12-7L-62 66l14 8z" /><path fill="none" stroke="#e8b566" strokeWidth="1.200" opacity=".7" d="M-68-5L54 70M68-5L-54 70" />
        <path fill="#5a2f12" d="M0 9C-18-10-58-17-100-3l-1-9 14-55 87 14 87-14 14 55-1 9C58-17 18-10 0 9z" />
        <path fill="#d9b373" d="M0 5C-16-15-54-22-96-8l0-5L0 0l96-13v5C54-22 16-15 0 5z" />
        {page}<g transform="scale(-1 1)">{page}</g><path stroke="#9c6b2e" strokeWidth="1.500" d="M0 0v-53" />
      </g>
      <g transform="translate(702 0)">
        <path fill="none" stroke="url(#dm-or)" strokeWidth="2.500" d="M0-2v10" /><circle cy="13" r="6" fill="none" stroke="url(#dm-or)" strokeWidth="2.500" />
        <path fill="url(#dm-or)" d="M-3 19h6l2 6c12 5 22 12 24 24h-58c2-12 12-19 24-24zM-33 49h66l-4 8h-58zM-29 131h58l6 8h-70zM-28 139h56l5 14h-66z" />
        <path fill="url(#dm-verre)" d="M-26 57h52l4 74h-60z" /><path fill="#fffbe6" d="M0 82c8 11 9 17 8 23a8 8 0 0 1-16 0c-1-6 1-12 8-23z" />
        <g fill="none" stroke="#7a4a12" strokeWidth="2.400"><path d="M-26 57l-4 74M26 57l4 74M-9 57l-2 74M9 57l2 74" /><path strokeWidth="1.300" d="M-28 78c8-14 16-14 18 0 2-14 18-14 20 0 2-14 10-14 18 0M-29 112c8 12 17 12 19 0 2 12 18 12 20 0 2 12 11 12 19 0" /></g>
        <path fill="none" stroke="#ffe9b5" strokeWidth="1.200" d="M-22 43c4-8 10-12 18-15M-31 53h62M-31 135h62" />
      </g>
    </svg>
  );
}

/** Écoinçon doré, en haut du cadre. */
export const Ecoincon = () => (
  <svg className="ecoincon" aria-hidden="true" viewBox="0 0 100 100"><defs><linearGradient id="ec" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe09a" /><stop offset="1" stopColor="#b98532" /></linearGradient></defs><g fill="none" stroke="url(#ec)" strokeWidth="1.800" strokeLinecap="round">
    <path d="M96 3H34C16 3 3 16 3 34v62" strokeWidth="2.600" /><path d="M96 3C80 14 76 30 62 34c-8 3-14 0-18 6s-1 12-6 18C32 70 14 78 3 96" strokeWidth="2.200" />
    <path d="M12 38c0-15 11-26 26-26M20 20c8 0 14 6 14 14M20 20c0 8 6 14 14 14M34 34c-8 2-13-2-14-6M34 34c2-8-2-13-6-14M44 12c2 8 10 10 16 6M12 44c8 2 10 10 6 16M52 28c-2-8 4-14 10-12s4 10-1 9M28 52c-8-2-14 4-12 10s10 4 9-1M70 10c-2 6 2 10 7 9M10 70c6-2 10 2 9 7" />
  </g></svg>
);
