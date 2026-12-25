import { useState, type FormEvent } from 'react';
import { nomSourate, rang, SOURATES, sourate, VERSETS } from '../../../partage/coran.ts';
import { enAttente, ID_REGLAGE_CORAN, objectifsPages, pageReprise, seances, suites } from '../../../partage/lecture-coran.ts';
import { nomsPage, pageDuVerset, passages, passagesReunis } from '../../../partage/mushaf.ts';
import { jourDe } from '../../../partage/salat.ts';
import type { Lecture, PageCoran, ReglageCoran, SignetCoran } from '../../../partage/types-fiches.ts';
import { ErreurSaisie, nombre, useEnvoi, visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { jourLong, useEditeur } from '../../formulaire.tsx';
import { Juz } from '../../decor.tsx';
import { Icone } from '../../icones.tsx';
import { Groupe, Panneaux } from '../../panneaux.tsx';
import { ConfirmerPages } from './ConfirmerPages.tsx';

export const derniereLecture = (l: { id: string; champs: Lecture }[]) => [...l].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));

export function LectureCoran() {
  const lectures = derniereLecture(visibles<Lecture>(useFiches('lecture'))), ici = lectures[0]?.champs;
  const reglage = visibles<ReglageCoran>(useFiches('reglageCoran'))[0], vues = visibles<PageCoran>(useFiches('pageCoran')).map((p) => p.champs), page = pageReprise(vues, reglage?.champs);
  const attente = enAttente(vues, jourDe(new Date())), [confirmer, setConfirmer] = useState(false);
  const signets = visibles<SignetCoran>(useFiches('signetCoran')).sort((a, b) => a.champs.page - b.champs.page);
  const { rendu, ouvrir, supprimer } = useEditeur();
  const [choisie, setChoisie] = useState<number | null>(null);
  const s = choisie ?? ici?.sourate ?? 1;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const v = nombre(d, 'verset');
    if (!v || !Number.isInteger(v) || v > sourate(s).versets) throw new ErreurSaisie(`${sourate(s).nom} compte ${sourate(s).versets} versets. Indiquez un verset entre 1 et ${sourate(s).versets}.`);
    await saisir('lecture', crypto.randomUUID(), 'modifier', { jour: jourDe(new Date()), sourate: s, verset: v, creeLe: new Date().toISOString() });
  }, () => setChoisie(null));
  return (
    <>
      <Panneaux page="religion">
      <Groupe>
      <section className="carte profonde lutrin" aria-label="Où vous en êtes">
        <p className="arabe" lang="ar" dir="rtl">{sourate(page ? passages(page)[0]!.sourate : ici?.sourate ?? 1).arabe}</p>
        <div className="section">
          {page ? <div><p className="discret">Dernière page lue, confirmée par vous</p><p className="chiffre">Page {page}</p><p className="discret">{nomsPage(page)}</p></div>
            : ici ? <div><p className="discret">Vous en êtes à</p><p className="chiffre">{sourate(ici.sourate).nom}, verset {ici.verset}</p></div>
            : <div><p className="chiffre">Lire le Coran</p><p className="discret">Mushaf de Médine, page par page. Siloto retiendra la dernière page que vous confirmez comme lue.</p></div>}
          {ici && <div><Juz part={rang(ici.sourate, ici.verset)} /><p className="discret">Repère noté le {jourLong(ici.jour)} : {sourate(ici.sourate).nom}, verset {ici.verset}. Verset {rang(ici.sourate, ici.verset).toLocaleString('fr-FR')} sur {VERSETS.toLocaleString('fr-FR')}.</p></div>}
          <div className="actions"><a className="bouton principal" href={`#/lire/${page ?? (ici ? pageDuVerset(ici.sourate, ici.verset) : 1)}`}><Icone nom="livre" taille={20} />{page || ici ? 'Reprendre la lecture' : 'Ouvrir le Coran'}</a></div>
        </div>
      </section>
      {attente && <section className="carte" aria-label="Pages à confirmer"><p>{attente.pages.length > 1 ? `${attente.pages.length} pages parcourues` : 'Une page parcourue'} {attente.jour === jourDe(new Date()) ? "aujourd'hui" : 'hier'} : {suites(attente.pages)}. {attente.pages.length > 1 ? 'Les avez-vous lues' : "L'avez-vous lue"} ?</p>
        <div className="actions"><button type="button" className="bouton principal" onClick={() => setConfirmer(true)}>Répondre</button></div></section>}
      </Groupe>
      {confirmer && attente && <ConfirmerPages pages={attente.pages.map((p) => ({ jour: attente.jour, page: p }))} plusTard={() => setConfirmer(false)} fermer={() => setConfirmer(false)} suite={() => setConfirmer(false)} />}
      <div className="colonnes moities">
        <Objectifs vues={vues} reglage={reglage} modifier={() => ouvrir({
          type: 'reglageCoran', titre: 'Objectifs de lecture', id: ID_REGLAGE_CORAN, sansDate: true, sansSuppression: true, fiche: reglage,
          avant: <p className="discret">En nombre de pages. Laissez vide ce que vous ne souhaitez pas suivre.</p>,
          champs: ([['objectifJour', 'Par jour'], ['objectifSemaine', 'Par semaine'], ['objectifMois', 'Par mois']] as const).map(([cle, nom]) => ({ cle, nom, genre: 'nombre', echelle: 1, min: 1, max: 604 })),
        })} />
        <Historique vues={vues} />
      </div>
      {signets.length > 0 && <section className="section" aria-label="Signets"><h2>Signets</h2><ul className="carte">{signets.map((x) => (
        <li className="ligne" key={x.id}><a className="fiche" href={`#/lire/${x.champs.page}`}><span className="tuile">{x.champs.page}</span><span><strong>{nomsPage(x.champs.page)}</strong><span className="discret">Page {x.champs.page}</span></span></a>
          <button type="button" className="rond nu" aria-label={`Supprimer le signet de la page ${x.champs.page}`} onClick={() => supprimer('signetCoran', x.id)}><Icone nom="corbeille" /></button></li>
      ))}</ul></section>}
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
      </Panneaux>
      {rendu}
    </>
  );
}

function Objectifs({ vues, reglage, modifier }: { vues: PageCoran[]; reglage: { champs: ReglageCoran } | undefined; modifier: () => void }) {
  const l = objectifsPages(vues, reglage?.champs, jourDe(new Date()));
  return (
    <section className="section" aria-label="Objectifs de lecture"><div className="ligne"><h2>Objectifs</h2><button type="button" className="bouton" onClick={modifier}>{l.some((o) => o.vise) ? 'Modifier' : 'Fixer un objectif'}</button></div>
      <div className="carte">{l.map((o) => (
        <div key={o.cle} className="objectif-pages"><p><strong>{o.nom}</strong><span>{o.vise ? `${o.fait} sur ${o.vise} page${o.vise > 1 ? 's' : ''}` : o.fait ? `${o.fait} page${o.fait > 1 ? 's' : ''}` : 'Aucune page confirmée'}</span></p>
          {!!o.vise && <progress max={o.vise} value={Math.min(o.fait, o.vise)} aria-label={`${o.nom}, ${o.fait} sur ${o.vise} pages`} />}</div>))}
        <p className="discret">Pages différentes, que vous avez confirmées comme lues. Revenir sur une page ne la compte pas deux fois.</p></div></section>
  );
}

const pages = (n: number, mot: string) => `${n} page${n > 1 ? 's' : ''} ${mot}${n > 1 ? 's' : ''}`;
function Historique({ vues }: { vues: PageCoran[] }) {
  const [tout, setTout] = useState(false), l = seances(vues), montrees = tout ? l : l.slice(0, 5);
  return (
    <section className="section" aria-label="Historique de lecture"><div className="ligne"><h2>Historique</h2></div>
      {!l.length ? <p className="carte discret">Les pages ouvertes dans le lecteur apparaîtront ici, jour par jour.</p> : <ul className="carte">{montrees.map((s) => (
        <li key={s.jour}><strong>{jourLong(s.jour)}</strong>
          {s.parcourues.length > 0 && <p>{pages(s.parcourues.length, 'parcourue')} : {suites(s.parcourues)}</p>}
          {s.consultees.length > 0 && <p className="discret">{pages(s.consultees.length, 'seulement consultée')} : {suites(s.consultees)}</p>}
          {s.lues.length > 0 && <p className="discret">{pages(s.lues.length, 'marquée')} comme lue{s.lues.length > 1 ? 's' : ''} : {suites(s.lues)}</p>}
          <p className="discret">{passagesReunis([...s.parcourues, ...s.consultees].sort((a, b) => a - b)).map((p) => `${sourate(p.sourate).nom}, ${p.de === p.a ? `verset ${p.de}` : `versets ${p.de} à ${p.a}`}`).join(' ; ')}</p></li>
      ))}</ul>}
      {l.length > 5 && <button type="button" className="bouton" onClick={() => setTout(!tout)}>{tout ? 'Réduire' : `Voir les ${l.length} jours`}</button>}
    </section>
  );
}
