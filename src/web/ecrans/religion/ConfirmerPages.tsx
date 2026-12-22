import { useState } from 'react';
import { idPage, ID_REGLAGE_CORAN, suites } from '../../../partage/lecture-coran.ts';
import { nomsPage } from '../../../partage/mushaf.ts';
import { Boite } from '../../composants.tsx';
import { changer } from '../../etat.ts';

export interface PageDuJour { jour: string; page: number }

/** Enregistre la réponse de la personne. Seule cette fonction déplace la reprise de lecture. */
export async function repondre(pages: PageDuJour[], lue: boolean) {
  for (const { jour, page } of pages) await changer('pageCoran', idPage(jour, page), (x) => ({ ...(x.jour ? {} : { jour, page, creeLe: new Date().toISOString() }), lue }));
  if (!pages.length) return;
  const derniere = Math.max(...pages.map((p) => p.page));
  await changer('reglageCoran', ID_REGLAGE_CORAN, (r) => (lue ? { page: derniere, pageLe: new Date().toISOString() }
    : pages.some((p) => p.page === r.page) ? { page: null, pageLe: null } : null));
}

/** Une seule question pour toutes les pages parcourues. Rien n'est confirmé sans un appui. */
export function ConfirmerPages({ pages, suite, plusTard, fermer }: { pages: PageDuJour[]; suite: () => void; plusTard: () => void; fermer: () => void }) {
  // La liste reste celle de l'ouverture, même pendant l'enregistrement.
  const [liste] = useState(() => [...pages].sort((a, b) => a.page - b.page || a.jour.localeCompare(b.jour)));
  const [non, setNon] = useState<ReadonlySet<PageDuJour>>(new Set()), [choix, setChoix] = useState(false), [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState(false);
  const oui = liste.filter((p) => !non.has(p)), n = oui.length, plusieurs = liste.length > 1;
  const valider = async () => {
    setOccupe(true);
    setErreur(false);
    try { await repondre([...non], false); await repondre(oui, true); suite(); } catch { setErreur(true); setOccupe(false); }
  };
  return (
    <Boite titre={plusieurs ? 'Avez-vous lu ces pages ?' : 'Avez-vous lu cette page ?'} fermer={fermer}>
      <div className="confirmer-pages">
        <p>{plusieurs ? `${liste.length} pages parcourues : ${suites([...new Set(liste.map((p) => p.page))])}.` : `Page ${liste[0]!.page}, ${nomsPage(liste[0]!.page)}.`}</p>
        {choix && <ul>{liste.map((p) => <li key={idPage(p.jour, p.page)}><label className="case"><input type="checkbox" checked={!non.has(p)} onChange={() => setNon((s) => { const r = new Set(s); if (!r.delete(p)) r.add(p); return r; })} /><span>Page {p.page}<span className="discret"> {nomsPage(p.page)}</span></span></label></li>)}</ul>}
        <p className="discret">{n ? `Vous reprendrez à la page ${oui.at(-1)!.page}.` : 'Votre position de lecture ne changera pas.'}</p>
        {erreur && <p role="alert" className="alerte">La réponse n'a pas pu être enregistrée. Réessayez.</p>}
        <div className="actions">
          <button type="button" className="bouton principal" disabled={occupe} onClick={() => void valider()}>{!n ? 'Aucune page lue' : n > 1 ? `Confirmer les ${n} pages` : 'Confirmer la page'}</button>
          {plusieurs && !choix && <button type="button" className="bouton" onClick={() => setChoix(true)}>Choisir</button>}
          {!plusieurs && <button type="button" className="bouton" disabled={occupe} onClick={() => void repondre(liste, false).then(suite, () => setErreur(true))}>Pas lue</button>}
          <button type="button" className="bouton" disabled={occupe} onClick={plusTard}>Plus tard</button>
        </div>
      </div>
    </Boite>
  );
}
