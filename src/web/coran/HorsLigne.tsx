import { useEffect, useState } from 'react';
import { PAGES } from '../../partage/mushaf.ts';
import { OCTETS, pagesGardees, retirerPages, textesGardes, toutGarder } from './pages.ts';

const mo = (o: number) => `${Math.round(o / 1e6)} Mo`;

/** Garder tout le Coran sur l'appareil. L'hébergeur ne voit alors plus quelle page est ouverte. */
export function HorsLigne() {
  const [gardees, setGardees] = useState<number | null>(null), [textes, setTextes] = useState(true), [cours, setCours] = useState<AbortController | null>(null), [mot, setMot] = useState('');
  const relire = () => { void pagesGardees().then(setGardees); void textesGardes().then(setTextes); };
  useEffect(relire, []);
  useEffect(() => () => cours?.abort(), [cours]);
  const garder = () => {
    const c = new AbortController();
    setCours(c); setMot('');
    // La dernière page ouverte peut s'ajouter pendant le téléchargement : le compte exact est relu à la fin.
    toutGarder((n) => setGardees((x) => Math.max(x ?? 0, n)), c.signal).catch((e: unknown) => { if (!c.signal.aborted) setMot(e instanceof Error ? e.message : 'Le téléchargement a été interrompu.'); })
      .finally(() => { setCours(null); relire(); });
  };
  return (
    <div role="group" aria-label="Lecture hors ligne"><h3>Lecture hors ligne</h3>
      <p className="discret">{gardees === null ? 'Les pages ouvertes restent sur cet appareil.' : gardees === PAGES ? `Les 604 pages${textes ? ' et les traductions' : ''} sont sur cet appareil.` : `${gardees} page${gardees > 1 ? 's' : ''} sur 604 ${gardees > 1 ? 'sont' : 'est'} sur cet appareil. Chaque page ouverte s'y ajoute.`}</p>
      {cours && <progress max={PAGES} value={gardees ?? 0} aria-label="Pages gardées" />}
      {mot && <p role="alert" className="alerte">{mot}</p>}
      <div className="actions">{cours ? <button type="button" className="bouton" onClick={() => cours.abort()}>Arrêter</button> : <>
        {(gardees !== PAGES || !textes) && <button type="button" className="bouton" onClick={garder}>Tout garder ({mo(OCTETS)})</button>}
        {!!gardees && <button type="button" className="bouton" onClick={() => void retirerPages().then(relire)}>Retirer les pages gardées</button>}</>}</div>
    </div>
  );
}
