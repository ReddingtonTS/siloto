const TRACES = {
  accueil: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  idee: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3z',
  plus: 'M12 5v14M5 12h14',
  reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  recherche: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  coche: 'M5 12.5l4.5 4.5L19 7.500',
  fermer: 'M6 6l12 12M18 6L6 18',
  epingle: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  corbeille: 'M5 7h14M10 4h4M7 7l1 13h8l1-13',
  lien: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  cle: 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h9M18 12v4M15 12v3',
  salat: 'M12 3c3 2.500 5 4.500 5 7H7c0-2.500 2-4.500 5-7zM5 10h14v10H5zM10 20v-4a2 2 0 0 1 4 0v4',
  sport: 'M6 19.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM18 19.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM6 16l4-7h5l3 7M10 9l3 7H6M14 6h2',
  finances: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7a2 2 0 0 1 2-2h10v2M20 11.500h-4a2 2 0 0 0 0 4h4',
  menu: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  famille: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.500 19a5.500 5.500 0 0 1 11 0M16.500 11.500a2.500 2.500 0 1 0 0-5M17 14.500a4.500 4.500 0 0 1 3.500 4.500',
  calendrier: 'M5 6h14v14H5zM5 10.500h14M9 3.500V8M15 3.500V8',
  projet: 'M4 7a2 2 0 0 1 2-2h4l2 2.500h6a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z',
  objectif: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM12 12h.01',
  document: 'M7 3.500h7l4 4V20.500H7zM14 3.500V8h4M10 12.500h5M10 16h5',
  livre: 'M12 6.500C10 5 7 4.500 4 5v13c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.500-6 0-8 1.500zM12 6.500v13',
  corps: 'M12 20s-7.500-4.500-7.500-10A4 4 0 0 1 12 7.500 4 4 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10z',
  bilan: 'M5 20V11M12 20V4M19 20v-6M3 20h18',
  cadenas: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  avant: 'M15 5l-7 7 7 7',
  apres: 'M9 5l7 7-7 7',
  outil: 'M14.500 6.500a4 4 0 0 1 5-1l-3 3 1 2 2 0 2-2a4 4 0 0 1-5.500 4L8 20a2 2 0 0 1-3-3l7.500-7.500a4 4 0 0 1 2-3z',
  nuage: 'M7 18a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500-1A4.500 4.500 0 0 1 17 18z',
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, taille = 22 }: { nom: NomIcone; taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACES[nom]} />
    </svg>
  );
}

export function Logo({ taille = 30, clair = false }: { taille?: number; clair?: boolean }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 40 40">
      <path d="M4 36V16a7 7 0 0 1 14 0v20z" fill={clair ? '#fff' : 'var(--marque)'} />
      <path d="M22 36V11a7 7 0 0 1 14 0v25z" fill="#f08a5d" />
      <path d="M4 26h14M22 22h14" stroke={clair ? '#5a2350' : 'var(--carte)'} strokeWidth="2.5" />
    </svg>
  );
}

/** Paysage de l'accueil : deux silos au crépuscule. */
export function Paysage() {
  return (
    <svg className="paysage" aria-hidden="true" viewBox="0 0 1200 300" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--ciel-1)" /><stop offset=".62" stopColor="var(--ciel-2)" /><stop offset="1" stopColor="var(--ciel-3)" />
        </linearGradient>
      </defs>
      <rect width="1200" height="300" fill="url(#ciel)" />
      <circle cx="1078" cy="196" r="38" fill="#ffd9a3" />
      <path d="M0 230C240 180 480 240 720 216S1080 190 1200 224V300H0z" fill="var(--colline-1)" />
      <path d="M1108 270V162a21 21 0 0 1 42 0v108z" fill="var(--colline-2)" /><path d="M1108 270V162a21 21 0 0 1 14-19.800V270z" fill="#f08a5d" />
      <path d="M1154 270V192a17 17 0 0 1 34 0v78z" fill="var(--colline-3)" /><path d="M1154 270V192a17 17 0 0 1 11-16v94z" fill="#d96f58" />
      <path d="M0 266C300 234 660 286 1200 254V300H0z" fill="var(--colline-3)" />
    </svg>
  );
}
