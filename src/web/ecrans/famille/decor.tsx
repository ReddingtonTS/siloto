/** Une maison éclairée au crépuscule, d'après la maquette. Décoratif : rien ici n'est une donnée. */
export function PaysageFamille() {
  return (
    <svg className="paysage-fa" aria-hidden="true" viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id="fa-ciel" cx=".68" cy=".62" r=".62"><stop offset="0" stopColor="#e58ea6" /><stop offset=".4" stopColor="#a9536f" stopOpacity=".7" /><stop offset="1" stopColor="#5a2c40" stopOpacity="0" /></radialGradient>
        <linearGradient id="fa-loin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8c4660" stopOpacity=".75" /><stop offset="1" stopColor="#4a2536" stopOpacity="0" /></linearGradient>
        <linearGradient id="fa-pres" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#331a27" /><stop offset="1" stopColor="#331a27" stopOpacity="0" /></linearGradient>
        <linearGradient id="fa-bord"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".42" stopColor="#fff" /></linearGradient><mask id="fa-masque"><rect width="640" height="260" fill="url(#fa-bord)" /></mask>
      </defs>
      <g mask="url(#fa-masque)">
        <rect width="640" height="260" fill="url(#fa-ciel)" />
        <path fill="url(#fa-loin)" d="M0 150c90-40 160-54 250-30 60-34 110-52 170-22 60-20 130-10 220 26v136H0z" />
        <path fill="url(#fa-pres)" d="M0 214c140-8 230-34 360-34 110 0 190-6 280 4v76H0z" />
        <g fill="#25121c"><path d="M412 186v-34h-10l34-34h62v-10h9v10h8l28 34h-9v34z" /><path d="M566 184c2-20 2-34 0-48-26 6-42-12-32-30-10-20 8-38 26-34 10-18 38-16 46 0 20-2 30 18 20 34 10 20-8 36-30 30-6 0-10 0-16-2 0 18 0 32 4 50z" /><path d="M372 186c0-14 12-18 18-12 8-10 22-2 20 12z" /></g>
        <path fill="#ffcf73" d="M440 158h9v9h-9zM451 158h9v9h-9zM440 169h9v9h-9zM451 169h9v9h-9zM481 160h11v14h-11zM505 160h11v12h-11z" />
      </g>
    </svg>
  );
}
