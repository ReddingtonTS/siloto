import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icone } from './icones.tsx';

export function Boite({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const boite = useRef<HTMLDialogElement>(null);
  useEffect(() => { boite.current?.showModal(); }, []);
  return (
    <dialog ref={boite} onClose={fermer} aria-label={titre}>
      <div className="ligne tete-boite"><h2>{titre}</h2><button type="button" className="rond" aria-label="Fermer" onClick={fermer}><Icone nom="fermer" /></button></div>
      {children}
    </dialog>
  );
}

/** Heure actuelle, rafraîchie sans vider la batterie. */
export function useMaintenant() {
  const [m, setM] = useState(() => new Date());
  useEffect(() => {
    const lire = () => setM(new Date());
    const t = setInterval(lire, 20_000);
    document.addEventListener('visibilitychange', lire);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', lire); };
  }, []);
  return m;
}

/** Suppression réversible pendant huit secondes, puis par la corbeille. */
export function Annulable({ texte, annuler, fin }: { texte: string; annuler: () => void; fin: () => void }) {
  const suite = useRef(fin);
  suite.current = fin;
  useEffect(() => {
    const t = setTimeout(() => suite.current(), 8000);
    return () => clearTimeout(t);
  }, []);
  return <div className="message" role="status">{texte}<button type="button" onClick={() => { annuler(); fin(); }}>Annuler</button></div>;
}
