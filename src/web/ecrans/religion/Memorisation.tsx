import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { nomSourate, SOURATES, sourate } from '../../../partage/coran.ts';
import { aReviser, ID_REGLAGE_MEMO, idSourate, progressions, sourates, versetsMaitrises, type EtatSourate, type Progression } from '../../../partage/memorisation.ts';
import { jourDe } from '../../../partage/salat.ts';
import type { ReglageMemo, Sourate, VersetMemo } from '../../../partage/types-fiches.ts';
import { visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { jourLong, Vide } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';

// Chargé à part : le lecteur, le texte et leurs empreintes n'alourdissent pas l'ouverture de Siloto.
const SourateMemo = lazy(() => import('./SourateMemo.tsx'));

export const ETATS_SOURATE = [['enCours', 'En cours'], ['memorisee', 'Mémorisée'], ['aRevoir', 'À réviser']] as const;
export const nomEtat = (e: EtatSourate | null) => ETATS_SOURATE.find(([k]) => k === e)?.[1] ?? 'Non renseigné';
const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const n = (x: number, mot: string) => `${x.toLocaleString('fr-FR')} ${mot}${x > 1 ? 's' : ''}`;

const surAdresse = (f: () => void) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));

export function Memorisation() {
  const detail = useSyncExternalStore(surAdresse, () => location.hash).split('/')[3] ?? '', numero = /^\d{1,3}$/.test(detail) ? Number(detail) : 0;
  const fNotes = useFiches('sourate'), fVersets = useFiches('versetMemo'), fReglage = useFiches('reglageMemo');
  if (!fNotes || !fVersets || !fReglage) return null;
  const notes = visibles<Sourate>(fNotes).map((f) => f.champs), versets = visibles<VersetMemo>(fVersets).map((f) => f.champs), reglage = visibles<ReglageMemo>(fReglage).find((f) => f.id === ID_REGLAGE_MEMO)?.champs;
  const l = progressions(versets, notes);
  return (
    <>
      <Resume l={l} />
      {numero >= 1 && numero <= 114 ? <Suspense fallback={null}><SourateMemo key={numero} numero={numero} progression={l[numero - 1]!} versets={versets.filter((v) => v.sourate === numero)} note={notes.find((x) => x.numero === numero)} reglage={reglage} /></Suspense>
        : <Liste l={l} reglage={reglage} versLaRevision={detail === 'reviser'} />}
    </>
  );
}

function Resume({ l }: { l: Progression[] }) {
  const sues = sourates(l, 'memorisee').length, maitrises = versetsMaitrises(l), revoir = aReviser(l, jourDe(new Date())), marques = l.reduce((t, p) => t + p.aReviser, 0);
  return (
    <div className="resume-memo">
      <section className="carte chiffres-memo" aria-label="Vue d'ensemble">
        <p><Icone nom="livre" taille={40} /><strong>{sues}</strong> sourate{sues > 1 ? 's' : ''} mémorisée{sues > 1 ? 's' : ''}{sues > 0 && <span className="rond-coche"><Icone nom="coche" taille={12} /></span>}</p>
        <p><Icone nom="couches" taille={38} /><strong>{maitrises.toLocaleString('fr-FR')}</strong> verset{maitrises > 1 ? 's' : ''} maîtrisé{maitrises > 1 ? 's' : ''}</p>
      </section>
      <a className="carte a-revoir-memo" href="#/religion/memorisation/reviser"><Icone nom="calendrier" taille={36} />
        <span><strong>À réviser aujourd'hui</strong><span>{revoir.length ? `${n(revoir.length, 'sourate')}${marques ? ` • ${n(marques, 'verset')}` : ''}` : 'Rien à réviser'}</span></span><Icone nom="apres" taille={22} /></a>
    </div>
  );
}

function Liste({ l, reglage, versLaRevision }: { l: Progression[]; reglage: ReglageMemo | undefined; versLaRevision: boolean }) {
  const [filtre, setFiltre] = useState(''), [cherche, setCherche] = useState(''), section = useRef<HTMLElement>(null);
  const jour = jourDe(new Date()), revoir = aReviser(l, jour), derniere = reglage?.sourate;
  const vues = SOURATES.filter((s) => (!filtre || l[s.numero - 1]!.etat === filtre) && plat(`${s.numero} ${s.nom} ${s.francais}`).includes(plat(cherche.trim())));
  useEffect(() => { if (versLaRevision) section.current?.scrollIntoView({ block: 'start' }); }, [versLaRevision]);
  const revue = (p: Progression) => void saisir('sourate', idSourate(p.numero), 'modifier', { numero: p.numero, revueLe: jour, ...(p.parVerset ? {} : { etat: 'memorisee' }) });
  return (
    <>
      {derniere && <a className="carte reprise-memo" href={`#/religion/memorisation/${derniere}`}><span className="tuile"><Icone nom="casque" taille={22} /></span>
        <span><strong>Reprendre {sourate(derniere).nom}</strong><span className="discret">{!reglage.de || !reglage.a ? 'Dernière sourate ouverte' : reglage.de === reglage.a ? `Dernière sélection : verset ${reglage.de}` : `Dernière sélection : versets ${reglage.de} à ${reglage.a}`}</span></span><Icone nom="apres" /></a>}
      <section className="carte mosaique-carte" aria-label="Toutes les sourates"><p>Touchez une sourate pour l'écouter et suivre vos versets.</p>
        <div className="mosaique">{l.map((p) => <a key={p.numero} className={p.etat ?? undefined} href={`#/religion/memorisation/${p.numero}`} aria-label={`${nomSourate(p.numero)}${p.etat ? `, ${nomEtat(p.etat).toLowerCase()}` : ''}`} title={sourate(p.numero).nom}>{p.numero}</a>)}</div>
        <p className="discret legende">{ETATS_SOURATE.map(([k, nom]) => <span key={k}><i className={k} />{nom}</span>)}</p></section>
      {(revoir.length > 0 || versLaRevision) && <section ref={section} className="section ancre-memo" aria-label="À réviser"><h2>À réviser en premier</h2>
        {!revoir.length && <p className="carte discret">Rien à réviser aujourd'hui.</p>}
        {revoir.length > 0 && <ul className="carte">{revoir.slice(0, versLaRevision ? 114 : 5).map((p) => (
          <li className="ligne" key={p.numero}><a className="fiche" href={`#/religion/memorisation/${p.numero}`}><span><strong>{sourate(p.numero).nom}</strong><span className="discret">{p.aReviser ? `${n(p.aReviser, 'verset')} à réviser. ` : ''}{p.revueLe ? `Dernière révision le ${jourLong(p.revueLe)}` : 'Aucune révision notée'}</span></span></a>
            {p.aReviser ? <a className="bouton" href={`#/religion/memorisation/${p.numero}`}>Ouvrir</a> : <button type="button" className="bouton" onClick={() => revue(p)}>Revue aujourd'hui</button>}</li>
        ))}</ul>}</section>}
      <input type="search" aria-label="Rechercher une sourate" placeholder="Nom ou numéro" value={cherche} onChange={(e) => setCherche(e.target.value)} />
      <div className="filtres" role="group" aria-label="Filtrer">{[['', 'Toutes'] as const, ...ETATS_SOURATE].map(([k, nom]) => <button type="button" key={k} className="bouton" aria-pressed={filtre === k} onClick={() => setFiltre(k)}>{nom}</button>)}</div>
      {!vues.length && <Vide>Aucune sourate ici.</Vide>}
      <div className="grille sourates">{vues.map((s) => {
        const p = l[s.numero - 1]!;
        return (
          <article className="carte" key={s.numero} aria-label={s.nom}><a className="fiche" href={`#/religion/memorisation/${s.numero}`}><span className="tuile">{s.numero}</span><span><strong>{s.nom}</strong><span className="discret">{s.francais}, {s.versets} versets</span>{p.etat && <span className="pastille">{nomEtat(p.etat)}{p.parVerset && p.memorises < p.total ? `, ${p.memorises} sur ${p.total}` : ''}</span>}</span><span className="arabe" lang="ar" dir="rtl">{s.arabe}</span></a></article>
        );
      })}</div>
    </>
  );
}

/** Décor de l'en-tête, d'après la maquette 3 : une coupole verte et un minaret dans une arche dorée. */
export function Coupole() {
  return (
    <svg className="coupole" aria-hidden="true" viewBox="0 0 360 150" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <linearGradient id="cp-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5f9e9a" /><stop offset=".6" stopColor="#c9dcc6" /><stop offset="1" stopColor="#f7e6bd" /></linearGradient>
        <linearGradient id="cp-dome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#2f8f5d" /><stop offset=".35" stopColor="#1f7a4c" /><stop offset="1" stopColor="#0b4a30" /></linearGradient>
        <linearGradient id="cp-mur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fdf6e4" /><stop offset="1" stopColor="#dccfae" /></linearGradient>
        <clipPath id="cp-arche"><path d="M360 0H98c2 20-8 26-20 32 8 14 0 28-20 36 6 22-10 34-18 48-6 12-8 22-8 34h328z" /></clipPath>
      </defs>
      <g clipPath="url(#cp-arche)">
        <path fill="url(#cp-ciel)" d="M0 0h360v150H0z" />
        <g fill="#fff" opacity=".5"><ellipse cx="150" cy="58" rx="46" ry="6" /><ellipse cx="124" cy="66" rx="34" ry="5" /><ellipse cx="318" cy="40" rx="40" ry="5" /></g>
        <path fill="url(#cp-mur)" d="M186 104h100v46H186z" /><path fill="#cdbd94" d="M182 101h108v5H182z" />
        <path fill="url(#cp-dome)" d="M236 34c5 9 14 13 25 21 14 11 21 24 19 46h-88c-2-22 5-35 19-46 11-8 20-12 25-21z" />
        <g fill="none" stroke="#0a3d28" strokeOpacity=".35"><path d="M236 36c-20 18-28 40-28 65M236 36c20 18 28 40 28 65M236 36c-7 20-10 42-10 65M236 36c7 20 10 42 10 65" /></g>
        <path fill="none" stroke="#d9a33a" strokeWidth="2" strokeLinecap="round" d="M236 34V20" /><circle cx="236" cy="27" r="2.6" fill="#d9a33a" /><path fill="#d9a33a" d="M239.500 11.500a5 5 0 1 0 0 8 5.600 5.600 0 0 1 0-8z" />
        <path fill="url(#cp-mur)" d="M308 60h20v90h-20zM311 32h14v25h-14zM314 17h8v13h-8z" /><path fill="#cdbd94" d="M304 56h28v5h-28zM308 29h20v4h-20z" /><path fill="#1f7a4c" d="M318 5c4 5 5 8 5 12h-10c0-4 1-7 5-12z" />
        <g fill="#8a7a4e" opacity=".55"><path d="M196 128a6 6 0 0 1 12 0v22h-12zM219 128a6 6 0 0 1 12 0v22h-12zM242 128a6 6 0 0 1 12 0v22h-12zM265 128a6 6 0 0 1 12 0v22h-12z" /><path d="M315 72a3 3 0 0 1 6 0v12h-6zM315 98a3 3 0 0 1 6 0v12h-6z" /></g>
        <path fill="#2c5d3b" d="M20 150c10-22 26-26 40-20 8-16 30-18 42-4 16-10 36-4 42 10 14-6 30-2 40 14zM284 150c6-14 20-18 32-10 10-10 30-8 44 4v6z" /><path fill="#1c4a2f" d="M30 150c14-14 34-14 48-4 18-12 42-8 56 4z" />
      </g>
      <path fill="none" stroke="#d9a94a" strokeWidth="4" d="M98 0c2 20-8 26-20 32 8 14 0 28-20 36 6 22-10 34-18 48-6 12-8 22-8 34" /><path fill="none" stroke="#f0d79a" strokeWidth="1.500" d="M90 0c1 16-10 22-21 28 8 16-2 28-20 36 6 22-8 32-17 48-6 12-9 24-9 38" />
    </svg>
  );
}
