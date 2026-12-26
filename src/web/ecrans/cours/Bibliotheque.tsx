import { useState } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { seanceA } from '../../../partage/ouvrage.ts';
import { Icone } from '../../icones.tsx';
import { useEtroit } from '../../panneaux.tsx';
import { empreinte, ErreurCopie, remettre } from '../../sans-compte/sauvegarde.ts';
import type { OuvrageLocal } from '../../base-locale.ts';
import { Explorer } from './Explorer.tsx';
import { useQuestions } from '../revisions/donnees.ts';
import { ErreurOuvrage, importer, importerInventaire, useCles, useInventaire, useOuvrage, useReprise, type OuvragePret } from './ouvrages.ts';
import { Parcours } from './Parcours.tsx';
import { adresseVue, useHauteur, useVue } from './vues.ts';
import { PROTEGEE } from '../../mode.ts';

export function Bibliotheque() {
  const cles = useCles(), etroit = useEtroit();
  if (!cles) return null;
  return cles.length ? <>{cles.map((c) => <Livre key={c} cle={c} />)}</> : (
    <section className="section" aria-label="Livre de cours"><div className="carte ajout-livre">
      <span className="couverture-livre" aria-hidden="true"><Icone nom="dome" taille={40} /></span>
      <div><h2>Ajouter votre livre de cours</h2>
        <p>{etroit ? "Le PDF d'origine de vos cours, en 29 séances et 80 pages. Siloto le vérifie, puis prépare son sommaire et sa recherche." : "Choisissez le PDF d'origine de vos cours de sciences islamiques, en 29 séances et 80 pages. Siloto vérifie qu'il est identique à l'original, puis prépare son sommaire, ses thèmes et sa recherche."}</p>
        <Importer />
        <p className="discret">{PROTEGEE ? 'Le livre rejoint vos autres appareils, chiffré avant de partir.' : "Le livre reste sur cet appareil et n'est envoyé nulle part."} Il fait partie de vos copies de sauvegarde.</p></div>
    </div></section>
  );
}

function Importer() {
  const [etat, setEtat] = useState<'repos' | 'lecture'>('repos'), [erreur, setErreur] = useState('');
  const choisir = async (f: File | undefined) => {
    if (!f) return;
    setErreur(''); setEtat('lecture');
    try { await importer(f); } catch (e) { setErreur(e instanceof ErreurOuvrage ? e.message : "Ce livre n'a pas pu être lu ou enregistré. Rien n'a été modifié."); }
    setEtat('repos');
  };
  return <>
    <label>Votre PDF<input type="file" accept="application/pdf,.pdf" disabled={etat === 'lecture'} onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} /></label>
    {etat === 'lecture' && <p role="status">Vérification et préparation du livre…</p>}
    {erreur && <p role="alert" className="alerte">{erreur}</p>}
  </>;
}

/** Rend les octets d'origine, après avoir vérifié qu'ils n'ont pas changé. */
export async function telecharger(o: OuvrageLocal) {
  if ((await empreinte(o.octets)) !== o.empreinte) throw new ErreurCopie("Le livre gardé sur cet appareil n'est plus identique à l'original.");
  await remettre(o.nomFichier, o.octets, 'application/pdf');
}

/** Ajoute le classement par notion, ou le remplace par une édition plus récente. */
function AjouterInventaire({ ouvrage, illisible }: { ouvrage: OuvragePret; illisible: boolean }) {
  const [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState(''), deja = !!ouvrage.inventaire;
  const choisir = async (f: File | undefined) => {
    if (!f) return;
    setErreur(''); setOccupe(true);
    try { await importerInventaire(f, ouvrage); } catch (e) { setErreur(e instanceof ErreurOuvrage ? e.message : "Cet inventaire n'a pas pu être enregistré. Rien n'a été modifié."); }
    setOccupe(false);
  };
  return (
    <section className="carte carnet-revision" aria-label="Inventaire de vos cours">
      <h3>{deja ? "Remplacer l'inventaire" : "Ajouter l'inventaire de vos cours"}</h3>
      {illisible && <p role="alert" className="alerte">L'inventaire gardé sur cet appareil ne correspond plus au livre. Il n'est pas utilisé.</p>}
      <p>{deja ? 'Choisissez une édition plus récente. Vos notes et vos révisions sont conservées.' : "Il classe le livre par matière, thème et notion, avec le vocabulaire et les points à vérifier. Chaque passage cité est contrôlé dans votre livre."} {PROTEGEE ? 'Il rejoint vos autres appareils, chiffré avant de partir, et figure' : 'Il reste sur cet appareil et'} dans vos copies de sauvegarde.</p>
      <label>Fichier de l'inventaire<input type="file" accept="application/json,.json" disabled={occupe} onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {occupe && <p role="status">Contrôle des passages…</p>}
      {erreur && <p role="alert" className="alerte">{erreur}</p>}
    </section>
  );
}

function Livre({ cle }: { cle: string }) {
  const etroit = useEtroit(), { ouvrage, altere } = useOuvrage(cle), reprise = useReprise(cle), [erreur, setErreur] = useState('');
  const inv = useInventaire(ouvrage), q = useQuestions(ouvrage), ouverte = useVue(), vue = ouverte?.cle === cle ? ouverte.vue : null;
  useHauteur(inv && reprise !== undefined && vue ? adresseVue(cle, vue) : null);
  if (altere) return <section className="section" aria-label="Livre de cours"><div className="carte"><h2>Livre à importer de nouveau</h2><p role="alert" className="alerte">Le livre gardé sur cet appareil ne peut plus être lu ou n'est plus identique à l'original. Vos autres données ne sont pas touchées.</p><Importer /></div></section>;
  if (!ouvrage || reprise === undefined) return <p role="status" className="discret">Préparation du livre…</p>;
  const { index } = ouvrage, ici = reprise && seanceA(index, reprise), dates = index.seances.flatMap((s) => s.date ?? []);
  // Une vue ouverte occupe tout l'écran : la couverture attend à « Mes cours ».
  if (inv && vue) return <section className="section" aria-label="Livre de cours"><p className="fil-livre retour-livre"><a href="#/religion/cours"><Icone nom="avant" taille={18} />{ouvrage.titre}</a></p><div className="carte"><Parcours index={index} cle={cle} inv={inv} vue={vue} questions={q?.questions} /></div></section>;
  const couverture = (
    <div className="carte livre">
      <span className="couverture-livre" aria-hidden="true"><Icone nom="dome" taille={44} /></span>
      <div><h2>{ouvrage.titre}</h2>
        <p>{pluriel(index.seances.length, 'séance', 'séances')}, {index.formats.length} pages{dates.length > 1 ? `, du ${dates[0]} au ${dates.at(-1)}` : ''}</p>
        <p className="integrite-livre"><Icone nom="valide" taille={18} />Identique à l'original</p>
        {reprise && <p className="discret">Dernière lecture : page {reprise.page}{ici ? `, séance ${ici.n}` : ''}</p>}
        <div className="actions">
          <a className="bouton principal" href={`#/religion/cours/${cle}`}><Icone nom="livre" taille={19} />{reprise ? 'Reprendre la lecture' : 'Commencer la lecture'}</a>
          <button type="button" className="bouton" onClick={() => { setErreur(''); telecharger(ouvrage).catch((e: unknown) => setErreur(e instanceof ErreurCopie ? e.message : "Le livre n'a pas pu être remis.")); }}><Icone nom="telecharger" taille={19} />PDF d'origine</button>
        </div>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}</div>
    </div>
  );
  const fiabilite = (
    <details className="carte fiabilite-livre"><summary>Fiabilité du sommaire et des thèmes</summary>
      <p>Le PDF n'est jamais modifié et fait foi. Le sommaire, les définitions et les thèmes en sont tirés automatiquement : chacun mène à sa page, pour vérifier.</p>
      <ul>{index.signalements.map((s) => <li key={s}>{s}</li>)}</ul>
      <p className="discret">Empreinte SHA-256 : <code>{ouvrage.empreinte}</code></p>
      {inv && <><p>L'inventaire (édition {inv.source.edition}) range ce que dit le livre. Entre guillemets : le texte exact. Au-dessus : une description écrite pour s'y retrouver, qui n'est pas une citation.</p><AjouterInventaire ouvrage={ouvrage} illisible={false} /></>}</details>
  );
  return (
    <section className="section contenu-livre" aria-label="Livre de cours">
      {etroit ? <div className="groupe-p">{couverture}{fiabilite}</div> : couverture}
      <div className="carte">{inv ? <Parcours index={index} cle={cle} inv={inv} vue={{ o: 'themes' }} questions={q?.questions} /> : <Explorer index={index} cle={cle} />}</div>
      {!inv && <AjouterInventaire ouvrage={ouvrage} illisible={!!ouvrage.inventaire} />}
      {!etroit && fiabilite}
    </section>
  );
}
