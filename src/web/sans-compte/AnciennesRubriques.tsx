import { useEffect, useState, type FormEvent } from 'react';
import { archiver, autresMesures, type Anciennes } from '../../partage/archive.ts';
import { pluriel } from '../../partage/bilans.ts';
import { jourDe } from '../../partage/salat.ts';
import type { DhikrJour, DocumentFiche, Mesure } from '../../partage/types-fiches.ts';
import { lireFiches, local } from '../base-locale.ts';
import { Boite, visibles, type F } from '../composants.tsx';
import { useFiches } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { ouvrirCoffre, sortir, useCoffreOuvert } from './coffre.ts';
import { ErreurCopie, remettre } from './sauvegarde.ts';

const dire = (e: unknown) => (e instanceof ErreurCopie ? e.message : 'Une erreur est survenue. Réessayez.');

/**
 * Idées, objectifs, documents, invocations, sommeil et mensurations : suivis retirés, données gardées. Tout reste replié ici, sans rien afficher ailleurs.
 * Rien ne paraît s'il n'y a rien à récupérer.
 */
export function AnciennesRubriques() {
  const idees = visibles(useFiches('idee')).length, objectifs = visibles(useFiches('objectif')).length;
  const documents = visibles<DocumentFiche>(useFiches('document')).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const mesures = visibles<Mesure>(useFiches('mesure')).filter((m) => autresMesures(m.champs).length).length;
  const invocations = visibles(useFiches('dhikr')).length, comptes = visibles<DhikrJour>(useFiches('dhikrJour')).filter((c) => c.champs.compte > 0).length;
  const [erreur, setErreur] = useState('');
  if (!idees && !objectifs && !mesures && !invocations && !comptes && !documents.length) return null;
  const enregistrer = async () => {
    setErreur('');
    try {
      const [idee, objectif, avancee, etape, document, projet, mesure, dhikr, dhikrJour] = await Promise.all((['idee', 'objectif', 'avancee', 'etape', 'document', 'projet', 'mesure', 'dhikr', 'dhikrJour'] as const).map((t) => lireFiches(local, t)));
      await remettre(`siloto-archive-${jourDe(new Date())}.txt`, `\uFEFF${archiver({ idee, objectif, avancee, etape, document, projet, mesure, dhikr, dhikrJour } as unknown as Anciennes)}`, 'text/plain');
    } catch (e) { setErreur(dire(e)); }
  };
  return (
    <details className="carte" aria-label="Archive des anciennes rubriques"><summary>Archive des anciennes rubriques</summary>
      <div className="section">
        <p>Vos anciennes données sont gardées sur cet appareil : {[idees && pluriel(idees, 'idée', 'idées'), objectifs && pluriel(objectifs, 'objectif', 'objectifs'), documents.length && pluriel(documents.length, 'document', 'documents'), invocations && pluriel(invocations, 'invocation', 'invocations'), comptes && pluriel(comptes, 'compte d’invocations', 'comptes d’invocations'), mesures && `sommeil ou mensurations sur ${pluriel(mesures, 'jour', 'jours')}`].filter(Boolean).join(', ')}.</p>
        <div className="actions"><button type="button" className="bouton" onClick={() => void enregistrer()}>Enregistrer l'archive</button></div>
        <p className="discret">Un texte lisible partout, non chiffré.{documents.length > 0 && ' Les fichiers se récupèrent un par un ci-dessous.'}</p>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        {documents.length > 0 && <Fichiers documents={documents} />}
      </div>
    </details>
  );
}

/** Les fichiers sont chiffrés : sans cet accès, ils ne pourraient plus être relus. */
function Fichiers({ documents }: { documents: F<DocumentFiche>[] }) {
  const ouvert = useCoffreOuvert(), [vu, setVu] = useState<F<DocumentFiche> | null>(null);
  useEffect(() => { if (!ouvert) setVu(null); }, [ouvert]);
  return (
    <>
      {!ouvert && <Ouverture />}
      <ul>{documents.map((d) => (
        <li className="ligne" key={d.id}><span className="fiche"><span className="tuile"><Icone nom="papier" /></span><strong>{d.champs.nom}</strong></span>
          <button type="button" className="bouton" disabled={!ouvert} aria-label={`Voir le fichier ${d.champs.nom}`} onClick={() => setVu(d)}><Icone nom={ouvert ? 'vers' : 'cadenas'} taille={18} />Voir</button></li>
      ))}</ul>
      {ouvert && vu && <Apercu document={vu} fermer={() => setVu(null)} />}
    </>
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
