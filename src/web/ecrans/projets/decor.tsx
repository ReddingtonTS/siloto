/** Un sentier qui monte vers un sommet, de nuit. Décoratif : rien ici n'est une donnée. */
export function PaysageProjets() {
  return (
    <svg className="paysage-fa" aria-hidden="true" viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id="pr-ciel" cx=".76" cy=".5" r=".6"><stop offset="0" stopColor="#6db6d3" /><stop offset=".42" stopColor="#2c6a88" stopOpacity=".7" /><stop offset="1" stopColor="#163a4e" stopOpacity="0" /></radialGradient>
        <linearGradient id="pr-loin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f6f8c" stopOpacity=".85" /><stop offset="1" stopColor="#153243" stopOpacity="0" /></linearGradient>
        <linearGradient id="pr-pres" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d2431" /><stop offset="1" stopColor="#0d2431" stopOpacity="0" /></linearGradient>
        <linearGradient id="pr-bord"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".42" stopColor="#fff" /></linearGradient><mask id="pr-masque"><rect width="640" height="260" fill="url(#pr-bord)" /></mask>
      </defs>
      <g mask="url(#pr-masque)">
        <rect width="640" height="260" fill="url(#pr-ciel)" />
        <path fill="url(#pr-loin)" d="M0 176l120-44 70 26 96-74 64 48 50-30 90 62 150-60v156H0z" />
        <path fill="url(#pr-pres)" d="M200 224l110-34 74-30 100-96 62 60 94 72v64H200z" />
        <path fill="none" stroke="#f3bb45" strokeWidth="3.500" strokeLinecap="round" strokeDasharray="1 10" d="M424 214c50-8 74-20 44-36-26-14 0-26 26-34 22-8 6-20-8-30-8-8-4-28-2-44" />
        <path stroke="#e8f4f9" strokeWidth="3" strokeLinecap="round" d="M484 66V34" /><path fill="#f3bb45" d="M486 34l26 9-26 10z" />
      </g>
    </svg>
  );
}
