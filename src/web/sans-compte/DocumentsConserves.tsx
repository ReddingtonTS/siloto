import { useEffect, useState, type FormEvent } from 'react';
import type { DocumentFiche } from '../../partage/types-fiches.ts';
import { local } from '../base-locale.ts';
import { Boite, visibles, type F } from '../composants.tsx';
import { useFiches } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';
import { ouvrirCoffre, sortir, useCoffreOuvert } from './coffre.ts';
import { ErreurCopie, remettre } from './sauvegarde.ts';

const dire = (e: unknown) => (e instanceof ErreurCopie ? e.message : 'Une erreur est survenue. Réessayez.');

/** La rubrique Documents est retirée, mais ses fichiers sont chiffrés : sans cet accès, ils ne pourraient plus être relus. Rien ne s'affiche s'il n'y en a pas. */
export function DocumentsConserves() {
  const documents = visibles<DocumentFiche>(useFiches('document')).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const ouvert = useCoffreOuvert(), [vu, setVu] = useState<F<DocumentFiche> | null>(null);
  useEffect(() => { if (!ouvert) setVu(null); }, [ouvert]);
  if (!documents.length) return null;
  return (
    <section className="section" aria-label="Documents conservés"><h2>Documents conservés</h2><div className="carte">
      <p>La rubrique Documents n'existe plus. Vos fichiers restent chiffrés sur cet appareil et dans vos copies. Vous pouvez les enregistrer ailleurs.</p>
      {!ouvert && <Ouverture />}
      <ul>{documents.map((d) => (
        <li className="ligne" key={d.id}><span className="fiche"><span className="tuile"><Icone nom="papier" /></span><span><strong>{d.champs.nom}</strong><span className="discret">{d.champs.echeance ? `Échéance le ${jourLong(d.champs.echeance)}` : 'Échéance non renseignée'}</span></span></span>
          <button type="button" className="bouton" disabled={!ouvert} aria-label={`Voir le fichier ${d.champs.nom}`} onClick={() => setVu(d)}><Icone nom={ouvert ? 'vers' : 'cadenas'} taille={18} />Voir</button></li>
      ))}</ul>
    </div>
      {ouvert && vu && <Apercu document={vu} fermer={() => setVu(null)} />}
    </section>
  );
}

function Ouverture() {
  const [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const phrase = String(new FormData(e.currentTarget).get('phrase'));
    setErreur(''); setOccupe(true);
    try { await ouvrirCoffre(local, phrase); } catch (x) { setErreur(dire(x)); }
    setOccupe(false);
  }
  return (
    <form className="section" aria-label="Coffre-fort" onSubmit={(e) => void envoi(e)}>
      <label>Phrase du coffre-fort<input name="phrase" type="password" required autoComplete="current-password" /></label>
      <button className="bouton principal" disabled={occupe}>{occupe ? 'Ouverture en cours' : 'Ouvrir le coffre-fort'}</button>
      {erreur && <p role="alert" className="alerte">{erreur}</p>}
    </form>
  );
}

/** Seules les images s'affichent ici. Un SVG ou une page pourrait contenir du code : ils sont seulement remis en fichier. */
const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function Apercu({ document: d, fermer }: { document: F<DocumentFiche>; fermer: () => void }) {
  const [adresse, setAdresse] = useState('');
  const [erreur, setErreur] = useState('');
  const image = IMAGES.includes(d.champs.mime);
  useEffect(() => {
    if (!image) return;
    let url = '', fini = false;
    sortir(local, d.id).then((o) => { if (!fini) setAdresse(url = URL.createObjectURL(new Blob([o], { type: d.champs.mime }))); }, (e) => setErreur(dire(e)));
    return () => { fini = true; URL.revokeObjectURL(url); };
  }, [d, image]);
  const enregistrer = () => void sortir(local, d.id).then((o) => remettre(d.champs.fichierNom, o, d.champs.mime || 'application/octet-stream')).catch((e) => setErreur(dire(e)));
  return (
    <Boite titre={d.champs.nom} fermer={fermer}>
      <div className="section">
        {adresse && <img className="apercu" src={adresse} alt={d.champs.nom} />}
        {!image && <p>Ce type de fichier s'ouvre avec une autre application de votre appareil.</p>}
        <p className="discret">Le fichier enregistré hors de Siloto n'est plus chiffré.</p>
        <button type="button" className="bouton principal" onClick={enregistrer}>Enregistrer ou partager le fichier</button>
        {erreur && <><p role="alert" className="alerte">{erreur}</p>{erreur.includes('autre phrase') && <Ouverture />}</>}
      </div>
    </Boite>
  );
}
