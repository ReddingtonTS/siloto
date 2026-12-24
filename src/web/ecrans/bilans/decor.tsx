/** Un lac calme sous la lune. Décoratif : rien ici n'est une donnée. */
export function PaysageBilans() {
  return (
    <svg className="paysage-fa" aria-hidden="true" viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id="bi-ciel" cx=".74" cy=".38" r=".6"><stop offset="0" stopColor="#8b97ea" /><stop offset=".42" stopColor="#4b569f" stopOpacity=".7" /><stop offset="1" stopColor="#232a54" stopOpacity="0" /></radialGradient>
        <linearGradient id="bi-mont" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#39427f" /><stop offset="1" stopColor="#252c58" /></linearGradient>
        <linearGradient id="bi-eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6873c4" stopOpacity=".6" /><stop offset="1" stopColor="#1b2040" stopOpacity="0" /></linearGradient>
        <linearGradient id="bi-bord"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".42" stopColor="#fff" /></linearGradient><mask id="bi-masque"><rect width="640" height="260" fill="url(#bi-bord)" /></mask>
      </defs>
      <g mask="url(#bi-masque)">
        <rect width="640" height="260" fill="url(#bi-ciel)" /><circle cx="474" cy="74" r="27" fill="#f6cf7d" />
        <path fill="url(#bi-mont)" d="M0 170c70-26 130-44 200-30 60-46 104-58 160-18 50-30 92-24 130 4 52-34 98-30 150-6v54H0z" />
        <path fill="url(#bi-eau)" d="M0 170h640v90H0z" /><path stroke="#f6cf7d" strokeWidth="3" strokeLinecap="round" opacity=".8" d="M452 184h44M440 196h66M458 208h34M448 221h50" />
      </g>
    </svg>
  );
}
