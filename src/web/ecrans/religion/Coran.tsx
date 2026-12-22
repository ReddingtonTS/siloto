import { useState, type FormEvent } from 'react';
import { lienVerset, nomSourate, rang, SOURATES, sourate, VERSETS } from '../../../partage/coran.ts';
import { decaler, idFixe, jourDe } from '../../../partage/salat.ts';
import type { Lecture, Sourate } from '../../../partage/types-fiches.ts';
import { ErreurSaisie, nombre, useEnvoi, visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { jourLong, useEditeur, Vide } from '../../formulaire.tsx';
import { Juz } from '../../decor.tsx';
import { Icone } from '../../icones.tsx';

export const derniereLecture = (l: { id: string; champs: Lecture }[]) => [...l].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));

export function LectureCoran() {
  const lectures = derniereLecture(visibles<Lecture>(useFiches('lecture'))), ici = lectures[0]?.champs;
  const { rendu, supprimer } = useEditeur();
  const [choisie, setChoisie] = useState<number | null>(null);
  const s = choisie ?? ici?.sourate ?? 1;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const v = nombre(d, 'verset');
    if (!v || !Number.isInteger(v) || v > sourate(s).versets) throw new ErreurSaisie(`${sourate(s).nom} compte ${sourate(s).versets} versets. Indiquez un verset entre 1 et ${sourate(s).versets}.`);
    await saisir('lecture', crypto.randomUUID(), 'modifier', { jour: jourDe(new Date()), sourate: s, verset: v, creeLe: new Date().toISOString() });
  }, () => setChoisie(null));
  return (
    <>
      <section className="carte profonde lutrin" aria-label="Où vous en êtes">
        {ici ? <><p className="arabe" lang="ar" dir="rtl">{sourate(ici.sourate).arabe}</p>
          <div className="section"><div><p className="discret">Vous en êtes à</p><p className="chiffre">{sourate(ici.sourate).nom}, verset {ici.verset}</p><p className="discret">{sourate(ici.sourate).francais}, noté le {jourLong(ici.jour)}</p></div>
            <Juz part={rang(ici.sourate, ici.verset)} /><p className="discret">Verset {rang(ici.sourate, ici.verset).toLocaleString('fr-FR')} sur {VERSETS.toLocaleString('fr-FR')}</p>
            <div className="actions"><a className="bouton principal" href={lienVerset(ici.sourate, ici.verset)} target="_blank" rel="noopener noreferrer">Continuer sur quran.com<Icone nom="vers" taille={18} /></a></div></div></>
          : <div className="section"><p className="chiffre">Aucun repère noté</p><p className="discret">Notez le dernier verset lu, Siloto s'en souviendra.</p></div>}
      </section>
      <div className="colonnes moities">
      <form className="carte" onSubmit={(e: FormEvent<HTMLFormElement>) => { const f = e.currentTarget; envoi(e); if (f.checkValidity()) (f.elements.namedItem('verset') as HTMLInputElement).select(); }}>
        <h2>Noter ma lecture</h2>
        <label>Sourate<select value={s} onChange={(e) => setChoisie(Number(e.target.value))}>{SOURATES.map((x) => <option key={x.numero} value={x.numero}>{nomSourate(x.numero)}, {x.francais}</option>)}</select></label>
        <label>Dernier verset lu, sur {sourate(s).versets}<input name="verset" inputMode="numeric" required autoComplete="off" /></label>
        {erreur}
        <button className="bouton principal">Enregistrer</button>
      </form>
      {lectures.length > 0 && <section className="section" aria-label="Lectures notées"><h2>Lectures notées</h2><ul className="carte">{lectures.slice(0, 10).map((l) => (
        <li className="ligne" key={l.id}><span className="tuile">{l.champs.sourate}</span><span>{sourate(l.champs.sourate).nom}, verset {l.champs.verset}<span className="discret sous">{jourLong(l.champs.jour)}</span></span>
          <button type="button" className="rond nu" aria-label={`Supprimer la lecture du ${jourLong(l.champs.jour)}`} onClick={() => supprimer('lecture', l.id)}><Icone nom="corbeille" /></button></li>
      ))}</ul></section>}
      </div>
      {rendu}
    </>
  );
}

const ETATS = [['enCours', 'En cours'], ['memorisee', 'Mémorisée'], ['aRevoir', 'À revoir']] as const;
const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function Memorisation() {
  const fiches = visibles<Sourate>(useFiches('sourate'));
  const { rendu, ouvrir } = useEditeur();
  const [filtre, setFiltre] = useState(''), [cherche, setCherche] = useState('');
  const parNumero = new Map(fiches.map((f) => [f.champs.numero, f]));
  const suivies = fiches.filter((f) => f.champs.etat), aujourdhui = jourDe(new Date());
  const sues = suivies.filter((f) => f.champs.etat !== 'enCours');
  // « À revoir » d'abord, puis les plus anciennes révisions.
  const aRevoir = sues.filter((f) => f.champs.etat === 'aRevoir' || !f.champs.revueLe || f.champs.revueLe <= decaler(aujourdhui, -30))
    .sort((a, b) => Number(b.champs.etat === 'aRevoir') - Number(a.champs.etat === 'aRevoir') || (a.champs.revueLe ?? '').localeCompare(b.champs.revueLe ?? '')).slice(0, 5);
  const modifier = (s: (typeof SOURATES)[number]) => ouvrir({
    type: 'sourate', titre: nomSourate(s.numero), id: idFixe(1, s.numero), fixe: { numero: s.numero }, sansDate: true, sansSuppression: true, fiche: parNumero.get(s.numero),
    champs: [{ cle: 'etat', nom: 'Où en êtes-vous ?', genre: 'choix', choix: ETATS }, { cle: 'versets', nom: `Versets appris, sur ${s.versets}`, genre: 'nombre', echelle: 1, max: s.versets }, { cle: 'revueLe', nom: 'Dernière révision', genre: 'date' }],
  });
  const vues = SOURATES.filter((s) => (!filtre || parNumero.get(s.numero)?.champs.etat === filtre) && plat(`${s.numero} ${s.nom} ${s.francais}`).includes(plat(cherche.trim())));
  return (
    <>
      <section className="carte mosaique-carte" aria-label="Vue d'ensemble"><p>{sues.length ? `${sues.length} sourate${sues.length > 1 ? 's' : ''} mémorisée${sues.length > 1 ? 's' : ''}, soit ${sues.reduce((t, f) => t + sourate(f.champs.numero).versets, 0)} versets.` : 'Touchez une sourate pour indiquer où vous en êtes.'}</p>
        <div className="mosaique">{SOURATES.map((x) => { const e = parNumero.get(x.numero)?.champs.etat; return <button type="button" key={x.numero} className={e ?? undefined} aria-label={`${nomSourate(x.numero)}${e ? `, ${ETATS.find(([k]) => k === e)![1].toLowerCase()}` : ''}`} title={x.nom} onClick={() => modifier(x)}>{x.numero}</button>; })}</div>
        <p className="discret legende">{ETATS.map(([k, n]) => <span key={k}><i className={k} />{n}</span>)}</p></section>
      {aRevoir.length > 0 && <section className="section" aria-label="À revoir"><h2>À revoir en premier</h2><ul className="carte">{aRevoir.map((f) => (
        <li className="ligne" key={f.id}><span>{sourate(f.champs.numero).nom}<span className="discret sous">{f.champs.revueLe ? `Revue le ${jourLong(f.champs.revueLe)}` : 'Aucune révision notée'}</span></span>
          <button type="button" className="bouton" onClick={() => void saisir('sourate', f.id, 'modifier', { etat: 'memorisee', revueLe: aujourdhui })}>Revue aujourd'hui</button></li>
      ))}</ul></section>}
      <input type="search" aria-label="Rechercher une sourate" placeholder="Nom ou numéro" value={cherche} onChange={(e) => setCherche(e.target.value)} />
      <div className="filtres" role="group" aria-label="Filtrer">{[['', 'Toutes'] as const, ...ETATS].map(([k, n]) => <button type="button" key={k} className="bouton" aria-pressed={filtre === k} onClick={() => setFiltre(k)}>{n}</button>)}</div>
      {!vues.length && <Vide>Aucune sourate ici.</Vide>}
      <div className="grille sourates">{vues.map((s) => {
        const f = parNumero.get(s.numero), etat = ETATS.find(([k]) => k === f?.champs.etat)?.[1];
        return (
          <article className="carte" key={s.numero} aria-label={s.nom}><button type="button" className="fiche" onClick={() => modifier(s)}><span className="tuile">{s.numero}</span><span><strong>{s.nom}</strong><span className="discret">{s.francais}, {s.versets} versets</span>{etat && <span className="pastille">{etat}{f?.champs.versets != null && f.champs.etat === 'enCours' ? `, ${f.champs.versets} appris` : ''}</span>}</span><span className="arabe" lang="ar" dir="rtl">{s.arabe}</span></button></article>
        );
      })}</div>
      {rendu}
    </>
  );
}
