import { useState } from 'react';
import type { Carte, Cours as UnCours } from '../../../partage/types-fiches.ts';
import { pluriel } from '../../../partage/bilans.ts';
import { jourDe } from '../../../partage/salat.ts';
import { Boite, visibles } from '../../composants.tsx';
import { SANS_COMPTE, useFiches } from '../../etat.ts';
import { Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';
import { Bibliotheque } from '../cours/Bibliotheque.tsx';
import { useVue } from '../cours/vues.ts';
import { champsCarte } from './Revisions.tsx';

const CHAMPS: Champ[] = [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'texte', nom: 'Vos notes', genre: 'long' },
  { cle: 'source', nom: 'Source', genre: 'texte', requis: true, aide: "Livre et page, enseignant ou lien. La source est nécessaire." }, { cle: 'lien', nom: 'Lien', genre: 'lien' },
];
const parTitre = (a: { champs: UnCours }, b: { champs: UnCours }) => a.champs.titre.localeCompare(b.champs.titre, 'fr', { numeric: true });

export function Cours() {
  const vue = useVue();
  return <>{SANS_COMPTE && <Bibliotheque />}{!(SANS_COMPTE && vue) && <FichesDeCours />}</>;
}

function FichesDeCours() {
  const cours = visibles<UnCours>(useFiches('cours')).sort(parTitre), cartes = visibles<Carte>(useFiches('carte'));
  const { rendu, ouvrir } = useEditeur(), [lu, setLu] = useState<string | null>(null);
  const ici = cours.find((c) => c.id === lu), questions = (id: string) => cartes.filter((c) => c.champs.coursId === id);
  return (
    <section className="section" aria-label="Mes fiches de cours">
      <Titre nom="Mes fiches de cours" action="Ajouter un cours">{() => ouvrir({ type: 'cours', titre: 'Nouveau cours', champs: CHAMPS })}</Titre>
      {!cours.length ? <Vide>Notez ici vos propres cours, avec leur source. Leurs questions se retrouvent dans Révisions.</Vide>
        : <div className="grille">{cours.map((c) => { const n = questions(c.id).length; return (
          <article className="carte" key={c.id}><button type="button" className="fiche" onClick={() => setLu(c.id)}><span className="tuile"><Icone nom="etude" /></span><span><strong>{c.champs.titre}</strong><span className="discret">{c.champs.source}{n ? `, ${pluriel(n, 'question', 'questions')}` : ''}</span></span></button></article>
        ); })}</div>}
      {ici && <Boite titre={ici.champs.titre} fermer={() => setLu(null)}><div className="section">
        {ici.champs.texte ? <p className="notes-cours">{ici.champs.texte}</p> : <p className="discret">Aucune note.</p>}
        <p className="discret">Source : {ici.champs.source}</p>
        {ici.champs.lien && <p><a href={ici.champs.lien} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a></p>}
        {questions(ici.id).length > 0 && <div><h3>Questions</h3><ul>{questions(ici.id).map((q) => <li key={q.id}>{q.champs.question}</li>)}</ul></div>}
        <div className="actions">
          <button type="button" className="bouton principal" onClick={() => { setLu(null); ouvrir({ type: 'cours', titre: 'Cours', champs: CHAMPS, fiche: ici }); }}><Icone nom="modifier" taille={18} />Modifier</button>
          <button type="button" className="bouton" onClick={() => { setLu(null); ouvrir({ type: 'carte', titre: 'Nouvelle question', champs: champsCarte(cours, ici), fixe: { boite: 0, prochaine: jourDe(new Date()) } }); }}><Icone nom="plus" taille={18} />Ajouter une question</button>
        </div>
      </div></Boite>}
      {rendu}
    </section>
  );
}
