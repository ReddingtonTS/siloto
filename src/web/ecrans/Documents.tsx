import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { jourDe } from '../../partage/salat.ts';
import type { DocumentFiche, Projet } from '../../partage/types-fiches.ts';
import { local } from '../base-locale.ts';
import { Boite, texte, visibles, type F } from '../composants.tsx';
import { useFiches } from '../etat.ts';
import { jourLong, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { Entete } from '../decor.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { COFFRE_MAX, ouvrirCoffre, ranger, sortir, useCoffreOuvert, verrouiller } from '../sans-compte/coffre.ts';
import { ErreurCopie, remettre } from '../sans-compte/sauvegarde.ts';

export const CATEGORIES = [['personnel', 'Papiers personnels'], ['administratif', 'Administratif'], ['contrat', 'Contrat'], ['facture', 'Facture'], ['justificatif', 'Justificatif'], ['abonnement', 'Abonnement'], ['photo', 'Photo'], ['autre', 'Autre']] as const;
const nomCategorie = (c: DocumentFiche['categorie']) => CATEGORIES.find(([k]) => k === c)![1];
const ICONES_CATEGORIE: Record<DocumentFiche['categorie'], NomIcone> = { personnel: 'identite', administratif: 'dette', contrat: 'papier', facture: 'facture', justificatif: 'coche', abonnement: 'repeter', photo: 'image', autre: 'papier' };
const poids = (o: number) => (o < 1_000_000 ? `${Math.max(1, Math.round(o / 1000))} ko` : `${(o / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
const dire = (e: unknown) => (e instanceof ErreurCopie ? e.message : 'Une erreur est survenue. Vérifiez la place disponible sur cet appareil, puis réessayez.');

export function Documents({ parentId }: { parentId?: string | undefined }) {
  const documents = visibles<DocumentFiche>(useFiches('document')).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const projets = visibles<Projet>(useFiches('projet'));
  const occupe = useLiveQuery(async () => { let t = 0; await local.fichiers.each((f) => { t += f.donnees.byteLength; }); return t; }, []);
  const vide = useLiveQuery(async () => (await local.fichiers.count()) === 0, []);
  const ouvert = useCoffreOuvert();
  const { rendu, ouvrir } = useEditeur();
  const [ajout, setAjout] = useState(!!parentId);
  const [vu, setVu] = useState<F<DocumentFiche> | null>(null);
  const [categorie, setCategorie] = useState('');
  useEffect(() => { if (!ouvert) setVu(null); }, [ouvert]);
  if (vide === undefined || occupe === undefined) return null;
  const aujourdhui = jourDe(new Date());
  const lies = projets.map((p) => [p.id, p.champs.nom] as const);
  const champs: Champ[] = [
    { cle: 'nom', nom: 'Nom', genre: 'texte', requis: true }, { cle: 'categorie', nom: 'Catégorie', genre: 'choix', choix: CATEGORIES, requis: true },
    { cle: 'echeance', nom: 'Date d’échéance', genre: 'date', aide: 'Fin de validité, renouvellement ou résiliation. Elle apparaîtra dans le calendrier.' },
    ...(lies.length ? [{ cle: 'parentId', nom: 'Projet', genre: 'choix', choix: lies } as const] : []), { cle: 'note', nom: 'Note', genre: 'long' },
  ];
  const vus = documents.filter((d) => !categorie || d.champs.categorie === categorie);
  const presentes = CATEGORIES.filter(([k]) => documents.some((d) => d.champs.categorie === k));
  return (
    <main className="page">
      <Entete plein teinte="documents" icone="document" titre="Documents" mot={ouvert ? 'Coffre-fort ouvert' : 'Coffre-fort fermé'}
        actions={ouvert && <><button type="button" className="bouton principal" onClick={() => setAjout(true)}><Icone nom="plus" />Ajouter un document</button><button type="button" className="bouton" onClick={verrouiller}><Icone nom="cadenas" />Refermer</button></>}>
        {ouvert && <section className="place" aria-label="Coffre-fort"><p>Le coffre-fort est ouvert. Il se referme seul après cinq minutes sans usage.</p>
          <progress max={COFFRE_MAX} value={occupe} aria-label="Place utilisée" /><p>{poids(occupe)} utilisés sur {poids(COFFRE_MAX)}.</p></section>}
      </Entete>
      {!ouvert && <Ouverture nouveau={vide} />}
      {presentes.length > 1 && <div className="filtres" role="group" aria-label="Filtrer">{[['', 'Tous'] as const, ...presentes].map(([k, n]) => <button type="button" key={k} className="bouton" aria-pressed={categorie === k} onClick={() => setCategorie(k)}>{n}</button>)}</div>}
      {!documents.length && <Vide>Papiers, contrats, factures et photos se rangent ici, chiffrés sur cet appareil.</Vide>}
      {presentes.filter(([k]) => vus.some((d) => d.champs.categorie === k)).map(([k, n]) => (
        <section className="section" key={k} aria-label={n}><h2 className="rayon"><Icone nom={ICONES_CATEGORIE[k]} />{n}</h2>
          <div className="etagere">{vus.filter((d) => d.champs.categorie === k).map((d) => (
            <article className="dossier" key={d.id} aria-label={d.champs.nom}>
              <button type="button" className="fiche" onClick={() => ouvrir({ type: 'document', titre: d.champs.nom, champs, fiche: d })}>
                <span><strong>{d.champs.nom}</strong><span className="discret">{nomCategorie(d.champs.categorie)}, {poids(d.champs.taille)}</span>{d.champs.parentId && projets.some((p) => p.id === d.champs.parentId) && <span className="discret">Projet : {projets.find((p) => p.id === d.champs.parentId)!.champs.nom}</span>}</span></button>
              {d.champs.echeance && <p className={`pastille${d.champs.echeance < aujourdhui ? ' chaude' : ''}`}>{d.champs.echeance < aujourdhui ? 'Échéance passée le' : 'Échéance le'} {jourLong(d.champs.echeance)}</p>}
              <button type="button" className="bouton" disabled={!ouvert} onClick={() => setVu(d)}><Icone nom={ouvert ? 'vers' : 'cadenas'} taille={18} />{ouvert ? 'Voir le fichier' : 'Coffre-fort fermé'}</button>
            </article>
          ))}</div>
        </section>
      ))}
      <p className="discret">Le contenu des fichiers est chiffré. Le nom, la catégorie, la date et la note restent lisibles sur cet appareil, pour la recherche et le calendrier.</p>
      {ouvert && ajout && <Ajout projets={lies} parentId={parentId} fermer={() => { setAjout(false); if (parentId) history.replaceState(null, '', '#/documents'); }} />}
      {ouvert && vu && <Apercu document={vu} fermer={() => setVu(null)} />}
      {rendu}
    </main>
  );
}

function Ouverture({ nouveau }: { nouveau: boolean }) {
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget), phrase = String(d.get('phrase'));
    if (nouveau && phrase !== d.get('encore')) return setErreur('Les deux phrases sont différentes.');
    setErreur('');
    setOccupe(true);
    try { await ouvrirCoffre(local, phrase); } catch (x) { setErreur(dire(x)); setOccupe(false); }
  }
  return (
    <form className="carte coffre" aria-label="Coffre-fort" onSubmit={(e) => void envoi(e)}>
      <span className="tuile"><Icone nom="cadenas" taille={24} /></span><h2>{nouveau ? 'Créer le coffre-fort' : 'Ouvrir le coffre-fort'}</h2>
      {nouveau && <p>Choisissez une phrase secrète pour vos documents. <strong>Sans elle, personne ne pourra les rouvrir, pas même vous.</strong></p>}
      <label>Phrase du coffre-fort<input name="phrase" type="password" required minLength={nouveau ? 12 : 1} autoComplete={nouveau ? 'new-password' : 'current-password'} /></label>
      {nouveau && <><label>La même phrase, encore une fois<input name="encore" type="password" required autoComplete="new-password" /></label><p className="discret">Au moins 12 caractères. Plusieurs mots sans lien entre eux conviennent très bien.</p></>}
      <button className="bouton principal" disabled={occupe}>{occupe ? 'Ouverture en cours' : nouveau ? 'Créer le coffre-fort' : 'Ouvrir'}</button>
      {erreur && <p role="alert" className="alerte">{erreur}</p>}
    </form>
  );
}

function Ajout({ projets, parentId, fermer }: { projets: (readonly [string, string])[]; parentId?: string | undefined; fermer: () => void }) {
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const nom = useRef<HTMLInputElement>(null);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setErreur('');
    setOccupe(true);
    try {
      await ranger(local, crypto.randomUUID(), d.get('fichier') as File, { nom: texte(d, 'nom'), categorie: d.get('categorie'), echeance: texte(d, 'echeance'), parentId: texte(d, 'parentId') });
      fermer();
    } catch (x) { setErreur(dire(x)); setOccupe(false); }
  }
  return (
    <Boite titre="Nouveau document" fermer={fermer}>
      <form onSubmit={(e) => void envoi(e)}>
        <label>Fichier ou photo<input name="fichier" type="file" required onChange={(e) => { const f = e.target.files?.[0]; if (f && nom.current && !nom.current.value) nom.current.value = f.name.replace(/\.[^.]+$/, '').slice(0, 200); }} /></label>
        <p className="discret">10 Mo au maximum. L'original sur votre appareil n'est pas supprimé.</p>
        <label>Nom<input ref={nom} name="nom" required maxLength={200} pattern=".*\S.*" /></label>
        <label>Catégorie<select name="categorie">{CATEGORIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Date d'échéance<input name="echeance" type="date" /></label>
        {projets.length > 0 && <label>Projet<select name="parentId" defaultValue={parentId ?? ''}><option value="">Aucun</option>{projets.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <button className="bouton principal" disabled={occupe}>{occupe ? 'Chiffrement en cours' : 'Chiffrer et ranger'}</button>
      </form>
    </Boite>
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
        {erreur && <><p role="alert" className="alerte">{erreur}</p>{erreur.includes('autre phrase') && <Ouverture nouveau={false} />}</>}
      </div>
    </Boite>
  );
}
