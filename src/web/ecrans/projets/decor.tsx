import type { ReactNode } from 'react';
import type { Theme } from '../../../partage/projets.ts';

/** Un chemin au soleil couchant, d'après la maquette. Décoratif : rien ici n'est une donnée. */
export function PaysageProjets() {
  return (
    <svg className="paysage-fa" aria-hidden="true" viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id="pr-ciel" cx=".73" cy=".54" r=".62"><stop offset="0" stopColor="#ffb08a" /><stop offset=".25" stopColor="#ef7c78" /><stop offset=".6" stopColor="#7d3a4c" stopOpacity=".62" /><stop offset="1" stopColor="#3a1c28" stopOpacity="0" /></radialGradient>
        <linearGradient id="pr-loin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8d4454" /><stop offset="1" stopColor="#3b1d29" /></linearGradient>
        <linearGradient id="pr-pres" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a1b27" /><stop offset="1" stopColor="#1d1016" stopOpacity="0" /></linearGradient>
        <linearGradient id="pr-bord"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".42" stopColor="#fff" /></linearGradient><mask id="pr-masque"><rect width="640" height="260" fill="url(#pr-bord)" /></mask>
      </defs>
      <g mask="url(#pr-masque)">
        <rect width="640" height="260" fill="url(#pr-ciel)" /><circle cx="462" cy="136" r="33" fill="#ffe3b8" />
        <path fill="url(#pr-loin)" d="M0 172c80-20 140-46 220-28 60-40 120-34 180-4 60-10 150-22 240 14v106H0z" />
        <path fill="url(#pr-pres)" d="M130 214c100-40 190-44 280-46 60-18 110-52 150-52 34 0 58 20 80 34v110H130z" />
        <path fill="#f08f7d" opacity=".82" d="M548 118c-34 10-52 18-40 30 14 12 42 12 30 26-20 20-120 24-170 66h62c30-36 128-40 148-66 10-16-30-22-38-32-6-10 8-18 16-24z" />
        <path stroke="#2a121b" strokeWidth="4" strokeLinecap="round" d="M561 118V62" /><path fill="#4a1d29" d="M563 62c12-6 22 6 36 0v19c-14 6-24-6-36 0z" />
      </g>
    </svg>
  );
}

const Palmier = ({ x, y, e = 1 }: { x: number; y: number; e?: number }) => <g transform={`translate(${x} ${y}) scale(${e})`}><path d="M-3 0c2-22 0-44 4-62l5 1c-3 20-1 40-2 61z" fill="#3a1d25" /><path d="M3-62c-14-14-28-10-36 2 12-6 24-4 36-2zM3-62c-6-18-20-22-32-16 14 0 24 6 32 16zM3-62c14-14 28-10 36 2-12-6-24-4-36-2zM3-62c6-18 20-22 32-16-14 0-24 6-32 16zM3-62c-2-14 2-22 10-28 0 12-4 20-10 28z" fill="#4a2a2a" /></g>;
const DESSINS: Record<Theme, ReactNode> = {
  spirituel: <>
    <circle cx="296" cy="64" r="20" fill="#ffe9c4" opacity=".9" />
    <path d="M0 142h400v68H0z" fill="#caa083" /><path d="M0 116h400v30H0z" fill="#8f5b56" />{Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${i * 25 - 2} 146v-16a9 9 0 0 1 18 0v16z`} fill="#5b3338" />)}
    <path d="M52 116V44l6-14 6 14v72zM340 116V44l6-14 6 14v72z" fill="#b98672" /><path d="M48 62h20v6H48zM336 62h20v6h-20zM48 90h20v5H48zM336 90h20v5h-20z" fill="#e6bd94" />
    <path d="M146 84l54-9 54 9v80l-54 14-54-14z" fill="#17100f" /><path d="M200 75l54 9v80l-54 14z" fill="#241817" /><path d="M146 101l54-6 54 6v10l-54-5-54 5z" fill="#d9a94e" /><path d="M214 132l16 2v38l-16 4z" fill="#d9a94e" />
    {Array.from({ length: 36 }, (_, i) => <ellipse key={i} cx={(i * 47) % 400} cy={178 + ((i * 13) % 28)} rx="4" ry="6" fill={i % 3 ? '#fff4e4' : '#eed9c6'} opacity=".92" />)}
  </>,
  voyage: <>
    <circle cx="118" cy="104" r="26" fill="#ffe3b8" /><path d="M0 150c60-22 120-18 180-8s140-14 220-4v72H0z" fill="#9c5058" />
    <path d="M236 178V52h44v126z" fill="#a2553f" /><path d="M258 52h22v126h-22z" fill="#8a4436" /><path d="M232 50h52v7h-52zM246 28h24v22h-24zM252 20h12v8h-12z" fill="#b9684c" /><path d="M258 8v12" stroke="#e8b96a" strokeWidth="3" /><path d="M250 76a8 8 0 0 1 16 0v16h-16zM250 112a8 8 0 0 1 16 0v16h-16z" fill="#5d2b2a" /><path d="M236 98h44v5h-44z" fill="#d99a62" />
    <path d="M0 176c80-14 160-6 240-2s110-6 160 0v36H0z" fill="#542a34" /><Palmier x={330} y={182} e={1.1} /><Palmier x={362} y={188} e={.8} /><Palmier x={196} y={186} e={.85} /><Palmier x={60} y={190} e={1.15} />
    <path d="M70 48l34 10 22-10c6-2 10 2 4 6l-60 24-16-10 8-3 14 4 16-7-26-10z" fill="#fff0dc" opacity=".92" />
  </>,
  auto: <>
    <circle cx="316" cy="92" r="24" fill="#ffe3b8" /><path d="M0 128c70-26 150-20 210-8s130-10 190-2v92H0z" fill="#80404c" /><path d="M0 152h400v58H0z" fill="#33212a" /><path d="M0 178h54M92 178h70M200 178h70M308 178h70" stroke="#d9a48a" strokeWidth="4" opacity=".6" />
    <path d="M78 150c-2-18 4-26 20-29l24-5c16-20 28-28 52-28h54c22 0 36 9 54 28l24 5c14 3 20 12 18 29-1 6-4 8-10 8H88c-6 0-9-3-10-8z" fill="#c9ccd6" /><path d="M136 114c12-14 20-18 38-18h16v18zM198 96h30c16 0 26 6 38 18h-68z" fill="#3b4453" /><path d="M78 138h246v8H78z" fill="#8c90a0" opacity=".7" /><path d="M82 126l18-3-2 9H81zM318 124l-14-3 4 10h14z" fill="#ffe3b8" />
    {[126, 274].map((x) => <g key={x}><circle cx={x} cy="158" r="21" fill="#1b1417" /><circle cx={x} cy="158" r="11" fill="#a9adb9" /><circle cx={x} cy="158" r="4" fill="#4a4d59" /></g>)}
  </>,
  maison: <>
    <path d="M0 0h400v156H0z" fill="#d6b397" /><path d="M0 0h96v156H0z" fill="#c39d82" /><path d="M0 156h400v54H0z" fill="#a4785d" /><path d="M96 156L0 186M190 156l-24 54M290 156l30 54" stroke="#8a614a" strokeWidth="2" /><path d="M0 150h400v7H0z" fill="#efdcc8" />
    <path d="M22 28h54v92H22z" fill="#ffe9cf" /><path d="M22 28h54v92H22zM49 28v92M22 72h54" fill="none" stroke="#f7eee2" strokeWidth="6" /><path d="M76 40l130 116h-86L76 100z" fill="#ffe9cf" opacity=".28" />
    <path d="M150 40h72v46h-72z" fill="#cc8b7a" opacity=".55" />
    <path d="M272 176l34-120h12l34 120M284 142h56M291 116h42M298 90h28M310 56l26 118" fill="none" stroke="#6b4630" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><path d="M186 150h40l-5 32h-30z" fill="#e8e3dc" /><path d="M184 146h44v8h-44z" fill="#cc6f62" />
  </>,
  autre: <>
    <circle cx="270" cy="94" r="30" fill="#ffe3b8" /><path d="M0 138c70-34 130-24 190-6 60-34 140-30 210 6v72H0z" fill="#8d4454" /><path d="M0 170c100-24 210-30 400-14v54H0z" fill="#3a1b27" />
    <path d="M232 158c-26 8-32 14-14 22 22 8-10 16-60 30h64c26-14 48-24 30-34-12-6-18-10-20-18z" fill="#f08f7d" opacity=".85" /><path d="M240 158v-50" stroke="#2a121b" strokeWidth="4" strokeLinecap="round" /><path d="M242 108c10-5 18 5 30 0v16c-12 5-20-5-30 0z" fill="#4a1d29" />
  </>,
};
/** Couverture dessinée, tant que la personne n'a pas choisi de photo. */
export function Illustration({ theme }: { theme: Theme }) {
  return <svg className="image-pr" aria-hidden="true" viewBox="0 0 400 210" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id={`il-${theme}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5a78" /><stop offset=".45" stopColor="#ea9486" /><stop offset=".8" stopColor="#ffcf9d" /></linearGradient></defs><rect width="400" height="210" fill={`url(#il-${theme})`} />{DESSINS[theme]}</svg>;
}
