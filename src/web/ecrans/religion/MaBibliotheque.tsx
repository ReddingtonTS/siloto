import { useState, type ReactNode } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { CATEGORIES, nomCategorie, pourcentage, taille } from '../../../partage/bibliotheque.ts';
import type { CategorieLivre } from '../../../partage/types-fiches.ts';
import { Boite } from '../../composants.tsx';
import { PROTEGEE } from '../../mode.ts';
import { useEditeur, Vide } from '../../formulaire.tsx';
import { useFeuillets } from '../../feuillets.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { useEtroit } from '../../panneaux.tsx';
import { AjouterLivre, CHAMPS_LIVRE } from '../bibliotheque/AjouterLivre.tsx';
import { Couverture } from '../bibliotheque/Couverture.tsx';
import { messageLivre, telechargerLivre, useApercu, useLivres, type UnLivre } from '../bibliotheque/livres.ts';

const ICONES: Record<CategorieLivre | 'tous', NomIcone> = { tous: 'menu', hadith: 'livre', sira: 'dome', prophetes: 'parchemin', autre: 'couches' };
const jour = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
type Ouverte = { quoi: 'details' | 'options' | 'supprimer'; id: string } | null;

/** Lire et consulter, sans plus : ni questions, ni objectif, ni lien avec « Mes cours ». */
export function MaBibliotheque({ children }: { children: ReactNode }) {
  const livres = useLivres(), [filtre, setFiltre] = useState<CategorieLivre | 'tous'>('tous'), [ajout, setAjout] = useState(false), [boite, setBoite] = useState<Ouverte>(null), [retour, setRetour] = useState(''), [erreur, setErreur] = useState('');
  const { rendu, ouvrir, supprimer } = useEditeur(), etroit = useEtroit(), choix = [['tous', 'Tous', 'Tous'], ...CATEGORIES] as const, ajouter = () => { setRetour(''); setErreur(''); setAjout(true); };
  const nombre = (c: CategorieLivre | 'tous') => (livres ?? []).filter((l) => c === 'tous' || l.champs.categorie === c).length;
  const vus = (livres ?? []).filter((l) => filtre === 'tous' || l.champs.categorie === filtre), choisi = livres?.find((l) => l.id === boite?.id);
  const fermer = () => setBoite(null);
  const telecharger = (l: UnLivre) => { fermer(); setErreur(''); setRetour(''); telechargerLivre(l).catch((e: unknown) => setErreur(messageLivre(e))); };
  const modifier = (l: UnLivre) => { fermer(); setRetour(''); ouvrir({ type: 'livre', titre: 'Informations du livre', champs: CHAMPS_LIVRE, fiche: l, sansSuppression: true }); };
  return (
    <main className="page religion page-vert page-cours page-biblio tient-r">
      {children}
      {etroit ? <div className="barre-biblio">
        <select aria-label="Catégories" value={filtre} onChange={(e) => setFiltre(e.target.value as typeof filtre)}>{choix.map(([k, long]) => <option key={k} value={k}>{k === 'tous' ? 'Tous les livres' : long} ({nombre(k)})</option>)}</select>
        <button type="button" className="bouton principal" aria-label="Ajouter un livre" onClick={ajouter}><Icone nom="plus" taille={24} /></button>
      </div> : <div className="barre-biblio">
        <div className="filtres-biblio" role="group" aria-label="Catégories">{choix.map(([k, long, n]) => (
        <button key={k} type="button" aria-pressed={filtre === k} aria-label={`${long} (${nombre(k)})`} onClick={() => setFiltre(k)}><Icone nom={ICONES[k]} taille={21} />{n} ({nombre(k)})</button>))}</div>
        <button type="button" className="bouton principal" onClick={ajouter}><Icone nom="plus" taille={19} />Ajouter un livre</button>
      </div>}
      {(retour || erreur) && <p role={erreur ? 'alert' : 'status'} className={erreur ? 'alerte' : 'retour-biblio'}>{erreur || retour}</p>}
      {livres && (vus.length ? etroit ? <Etagere key={filtre} l={vus} ouvrir={(quoi, id) => setBoite({ quoi, id })} /> : <section className="livres-biblio" aria-label="Livres">{vus.map((l) => <CarteLivre key={l.id} l={l} ouvrir={(quoi) => setBoite({ quoi, id: l.id })} />)}</section>
        : <Vide icone="livre">{livres.length ? 'Aucun livre dans cette catégorie.' : `Votre bibliothèque est vide. Ajoutez un livre au format PDF : il ${PROTEGEE ? 'rejoint vos autres appareils, chiffré avant de partir,' : 'reste sur cet appareil'} et se lit même hors ligne.`}</Vide>)}
      {!etroit && <Horizon />}
      {ajout && <AjouterLivre fermer={() => setAjout(false)} fini={(m) => { setAjout(false); setFiltre('tous'); setRetour(m); }} />}
      {boite?.quoi === 'options' && choisi && <Boite titre="Options du livre" fermer={fermer}><div className="options-biblio">
        <p className="discret">{choisi.champs.titre}</p>
        <button type="button" onClick={() => modifier(choisi)}><Icone nom="modifier" />Modifier les informations</button>
        <button type="button" onClick={() => telecharger(choisi)}><Icone nom="telecharger" />Télécharger le PDF d'origine</button>
        <button type="button" onClick={() => setBoite({ quoi: 'supprimer', id: choisi.id })}><Icone nom="corbeille" />Retirer de ma bibliothèque</button>
      </div></Boite>}
      {boite?.quoi === 'supprimer' && choisi && <Boite titre="Retirer ce livre ?" fermer={fermer}><div className="section">
        <p>« {choisi.champs.titre} » ira dans la corbeille pendant 30 jours, avec son PDF et votre dernière page consultée. Vous pourrez le restaurer depuis la corbeille, dans Réglages. Ensuite, son PDF sera effacé de cet appareil.</p>
        <div className="actions"><button type="button" className="bouton principal" onClick={() => { fermer(); setRetour(''); supprimer('livre', choisi.id); }}>Retirer le livre</button><button type="button" className="bouton" onClick={fermer}>Annuler</button></div>
      </div></Boite>}
      {boite?.quoi === 'details' && choisi && <Details l={choisi} fermer={fermer} modifier={() => modifier(choisi)} telecharger={() => telecharger(choisi)} />}
      {rendu}
    </main>
  );
}

const adresse = (l: UnLivre) => `#/religion/bibliotheque/${l.id}`;

/** Sur téléphone : les livres qui tiennent à l'écran, et des flèches pour les autres. */
function Etagere({ l, ouvrir }: { l: UnLivre[]; ouvrir: (quoi: 'details' | 'options', id: string) => void }) {
  const { liste, vues, commande } = useFeuillets<HTMLDivElement>(l.length, 'Livres précédents', 'Livres suivants');
  return <section className="liste-r" aria-label="Livres"><div ref={liste} className="livres-biblio">{vues(l).map((x) => <CarteLivre key={x.id} l={x} ouvrir={(quoi) => ouvrir(quoi, x.id)} />)}</div>{commande}</section>;
}

function CarteLivre({ l, ouvrir }: { l: UnLivre; ouvrir: (quoi: 'details' | 'options') => void }) {
  const { champs: c, lecture } = l, apercu = useApercu(l.id), part = lecture && pourcentage(lecture.page, c.pages), titre = `livre-${l.id}`;
  return (
    <article className="carte livre-biblio" aria-labelledby={titre}>
      <Couverture image={apercu?.couverture} titre={c.titre} />
      <div className="infos-biblio"><h2 id={titre}>{c.titre}</h2>
        <p><Icone nom="personne" /><span className="lu-biblio">Auteur : </span>{c.auteur}</p>
        <p><Icone nom="couches" /><span className="long-biblio">Catégorie :</span><span className="pastille-biblio">{nomCategorie(c.categorie)}</span></p>
        <p><Icone nom="papier" /><span><span className="long-biblio">Document : </span>PDF – {pluriel(c.pages, 'page', 'pages')}</span></p></div>
      <button type="button" className="rond suite-biblio" aria-label={`Options : ${c.titre}`} onClick={() => ouvrir('options')}><Icone nom="suite" /></button>
      <div className="suivi-biblio">
        {part === null ? <p className="discret">Aucune page consultée pour l'instant.</p> : <>
          <p className="ligne-biblio"><strong>Progression<span className="long-biblio"> de lecture</span></strong><span>Page {lecture!.page} sur {c.pages}</span></p>
          <div className="ligne-biblio"><progress max={100} value={part} aria-label="Dernière page consultée" /><span className="part-biblio">{part} %</span></div>
          <p className="discret">Dernière lecture le {jour(lecture!.luLe)}</p></>}
        {apercu === null && <p role="alert" className="alerte">Le PDF de ce livre manque ou ne peut pas être lu sur cet appareil. Ajoutez de nouveau le même fichier : vos informations et votre page seront retrouvées.</p>}
        <div className="actions">
          {apercu !== null && <a className="bouton principal" href={adresse(l)}><Icone nom="livre" />{lecture ? 'Reprendre la lecture' : 'Commencer la lecture'}</a>}
          <button type="button" className="bouton" aria-label="Voir les détails" onClick={() => ouvrir('details')}><Icone nom="info" /><span>Voir les détails</span></button></div>
      </div>
    </article>
  );
}

function Details({ l, fermer, modifier, telecharger }: { l: UnLivre; fermer: () => void; modifier: () => void; telecharger: () => void }) {
  const { champs: c, lecture } = l, apercu = useApercu(l.id);
  const lignes: [string, string | null | undefined][] = [
    ['Auteur', c.auteur], ['Catégorie', nomCategorie(c.categorie)], ['Traduction', c.traducteur], ['Rédaction', c.redacteur], ['Révision du texte', c.reviseur], ['Éditeur', c.editeur], ['Édition', c.edition],
    ['Dernière page consultée', lecture && `Page ${lecture.page} sur ${c.pages}, le ${jour(lecture.luLe)}`],
    ['Note personnelle', c.note], ['Document', `PDF, ${pluriel(c.pages, 'page', 'pages')}, ${taille(c.octets)}`], ['Fichier', c.nomFichier], ['Ajouté le', jour(c.creeLe)],
    ['Recherche de mots', apercu ? (apercu.texte ? 'Possible dans ce PDF' : 'Impossible : les pages sont des images') : null],
  ];
  return (
    <Boite titre={c.titre} fermer={fermer}><div className="details-biblio">
      <Couverture image={apercu?.couverture} titre={c.titre} />
      <dl>{lignes.map(([n, v]) => <div key={n}><dt>{n}</dt><dd className={v ? undefined : 'discret'}>{v || 'Non renseigné'}</dd></div>)}</dl>
      <p className="discret">La progression indique la dernière page consultée. Elle ne dit pas qu'une page est étudiée ou sue. Le PDF est gardé tel quel sur cet appareil et fait partie de vos copies de sauvegarde.</p>
      <div className="actions">{apercu && <a className="bouton principal" href={adresse(l)}><Icone nom="livre" />{lecture ? 'Reprendre la lecture' : 'Commencer la lecture'}</a>}
        <button type="button" className="bouton" onClick={telecharger}><Icone nom="telecharger" />PDF d'origine</button><button type="button" className="bouton" onClick={modifier}><Icone nom="modifier" />Modifier</button></div>
    </div></Boite>
  );
}

/** Collines et mosquée, en bas de page. Décoratif. */
const Horizon = () => (
  <svg className="horizon-biblio" aria-hidden="true" viewBox="0 0 1200 170" preserveAspectRatio="xMidYMax slice">
    <path className="hz1" d="M-400 104c190-10 300-66 480-66s270 62 470 62 300-58 480-58 330 58 570 60V200H-400z" />
    <path className="hz2" d="M-400 142c220-6 340-38 520-34s270 40 480 40 300-36 480-40 300 28 520 34V200H-400z" />
    <path className="hz3" d="M500 168V72h5l5-13 5 13h5v96zm180 0V72h5l5-13 5 13h5v96zM530 168v-50c0-10 8-14 14-20 6 6 14 10 14 20v50zm112 0v-50c0-10 8-14 14-20 6 6 14 10 14 20v50zM556 168v-68h88v68z" />
    <path className="hz4" d="M552 100c-2-40 38-46 48-72 10 26 50 32 48 72zM498 72h24v-5h-24zm180 0h24v-5h-24zM598.500 28V14h3v14z" />
    <path className="hz5" d="M590 168v-28c0-7 6-10 10-15 4 5 10 8 10 15v28z" />
  </svg>
);
