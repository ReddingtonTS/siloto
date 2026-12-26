import { useState, type ReactNode } from 'react';
import { rang, sourate, VERSETS } from '../../../partage/coran.ts';
import { enAttente, pageReprise, suites } from '../../../partage/lecture-coran.ts';
import { nomsPage, pageDuVerset, passages } from '../../../partage/mushaf.ts';
import { jourDe } from '../../../partage/salat.ts';
import type { Lecture, PageCoran, ReglageCoran, SignetCoran } from '../../../partage/types-fiches.ts';
import { visibles, type F } from '../../composants.tsx';
import { Juz } from '../../decor.tsx';
import { useFiches } from '../../etat.ts';
import { jourLong, useEditeur } from '../../formulaire.tsx';
import { useFeuillets } from '../../feuillets.tsx';
import { Icone } from '../../icones.tsx';
import { useEtroit } from '../../panneaux.tsx';
import { ConfirmerPages } from './ConfirmerPages.tsx';

export const derniereLecture = (l: { id: string; champs: Lecture }[]) => [...l].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));

type UnSignet = F<SignetCoran>;
/** Sur téléphone : les signets qui tiennent à l'écran, et des flèches pour les autres. */
function Signets({ l, ligne }: { l: UnSignet[]; ligne: (x: UnSignet) => ReactNode }) {
  const { liste, vues, commande } = useFeuillets(l.length, 'Signets précédents', 'Signets suivants');
  return <section className="section liste-r" aria-label="Signets"><div className="ligne"><h2>Signets</h2>{commande}</div><ul ref={liste} className="carte">{vues(l).map(ligne)}</ul></section>;
}

export function LectureCoran() {
  // Un repère noté avant le lecteur sert encore de départ, tant qu'aucune page n'est confirmée.
  const ici = derniereLecture(visibles<Lecture>(useFiches('lecture')))[0]?.champs;
  const reglage = visibles<ReglageCoran>(useFiches('reglageCoran'))[0], vues = visibles<PageCoran>(useFiches('pageCoran')).map((p) => p.champs), page = pageReprise(vues, reglage?.champs);
  const attente = enAttente(vues, jourDe(new Date())), [confirmer, setConfirmer] = useState(false);
  const signets = visibles<SignetCoran>(useFiches('signetCoran')).sort((a, b) => a.champs.page - b.champs.page);
  const { rendu, supprimer } = useEditeur(), etroit = useEtroit();
  const ligne = (x: UnSignet) => (
    <li className="ligne" key={x.id}><a className="fiche" href={`#/lire/${x.champs.page}`}><span className="tuile">{x.champs.page}</span><span><strong>{nomsPage(x.champs.page)}</strong><span className="discret">Page {x.champs.page}</span></span></a>
      <button type="button" className="rond nu" aria-label={`Supprimer le signet de la page ${x.champs.page}`} onClick={() => supprimer('signetCoran', x.id)}><Icone nom="corbeille" /></button></li>
  );
  return (
    <>
      <section className="carte profonde lutrin" aria-label="Où vous en êtes">
        <p className="arabe" lang="ar" dir="rtl">{sourate(page ? passages(page)[0]!.sourate : ici?.sourate ?? 1).arabe}</p>
        <div className="section">
          {page ? <div><p className="discret">Dernière page lue, confirmée par vous</p><p className="chiffre">Page {page}</p><p className="discret">{nomsPage(page)}</p></div>
            : ici ? <div><p className="discret">Vous en êtes à</p><p className="chiffre">{sourate(ici.sourate).nom}, verset {ici.verset}</p></div>
            : <div><p className="chiffre">Lire le Coran</p><p className="discret">Mushaf de Médine, page par page. Siloto retiendra la dernière page que vous confirmez comme lue.</p></div>}
          {!page && ici && <div><Juz part={rang(ici.sourate, ici.verset)} /><p className="discret">Repère noté le {jourLong(ici.jour)} : {sourate(ici.sourate).nom}, verset {ici.verset}. Verset {rang(ici.sourate, ici.verset).toLocaleString('fr-FR')} sur {VERSETS.toLocaleString('fr-FR')}.</p></div>}
          <div className="actions"><a className="bouton principal" href={`#/lire/${page ?? (ici ? pageDuVerset(ici.sourate, ici.verset) : 1)}`}><Icone nom="livre" taille={20} />{page || ici ? 'Reprendre la lecture' : 'Ouvrir le Coran'}</a></div>
        </div>
      </section>
      {attente && <section className="carte" aria-label="Pages à confirmer"><p>{attente.pages.length > 1 ? `${attente.pages.length} pages parcourues` : 'Une page parcourue'} {attente.jour === jourDe(new Date()) ? "aujourd'hui" : 'hier'} : {suites(attente.pages)}. {attente.pages.length > 1 ? 'Les avez-vous lues' : "L'avez-vous lue"} ?</p>
        <div className="actions"><button type="button" className="bouton principal" onClick={() => setConfirmer(true)}>Répondre</button></div></section>}
      {confirmer && attente && <ConfirmerPages pages={attente.pages.map((p) => ({ jour: attente.jour, page: p }))} plusTard={() => setConfirmer(false)} fermer={() => setConfirmer(false)} suite={() => setConfirmer(false)} />}
      {signets.length > 0 && (etroit ? <Signets l={signets} ligne={ligne} /> : <section className="section" aria-label="Signets"><h2>Signets</h2><ul className="carte">{signets.map(ligne)}</ul></section>)}
      {rendu}
    </>
  );
}
