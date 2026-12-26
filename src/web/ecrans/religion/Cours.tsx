import { useState } from 'react';
import type { Carte, Cours as UnCours } from '../../../partage/types-fiches.ts';
import { pluriel } from '../../../partage/bilans.ts';
import { jourDe } from '../../../partage/salat.ts';
import { Boite, visibles, type F } from '../../composants.tsx';
import { SANS_COMPTE, useFiches } from '../../etat.ts';
import { Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';
import { Panneaux, useEtroit } from '../../panneaux.tsx';
import { Bibliotheque } from '../cours/Bibliotheque.tsx';
import { useCles } from '../cours/ouvrages.ts';
import { useVue } from '../cours/vues.ts';
import { FichesFeuilletees } from './Fiches.tsx';
import { champsCarte } from './Revisions.tsx';

const CHAMPS: Champ[] = [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'texte', nom: 'Vos notes', genre: 'long' },
  { cle: 'source', nom: 'Source', genre: 'texte', requis: true, aide: "Livre et page, enseignant ou lien. La source est nécessaire." }, { cle: 'lien', nom: 'Lien', genre: 'lien' },
];
const parTitre = (a: { champs: UnCours }, b: { champs: UnCours }) => a.champs.titre.localeCompare(b.champs.titre, 'fr', { numeric: true });

export function Cours() {
  const vue = useVue(), cles = useCles(), etroit = useEtroit();
  if (SANS_COMPTE && vue) return <Bibliotheque />;
  // Sur téléphone, sans livre, tout tient d'un coup. Avec un livre, un bloc par écran, que l'on fait glisser.
  if (etroit && SANS_COMPTE && !cles) return null;
  if (etroit && !(SANS_COMPTE && cles!.length)) return <div className="corps-t corps-r">{SANS_COMPTE && <Bibliotheque />}<FichesDeCours feuillets /></div>;
  return <Panneaux page="cours">{SANS_COMPTE && <Bibliotheque />}<FichesDeCours /></Panneaux>;
}

function FichesDeCours({ feuillets = false }: { feuillets?: boolean }) {
  const cours = visibles<UnCours>(useFiches('cours')).sort(parTitre), cartes = visibles<Carte>(useFiches('carte'));
  const { rendu, ouvrir } = useEditeur(), [lu, setLu] = useState<string | null>(null);
  const ici = cours.find((c) => c.id === lu), questions = (id: string) => cartes.filter((c) => c.champs.coursId === id);
  const fiche = (c: F<UnCours>) => { const n = questions(c.id).length; return (
    <article className="carte" key={c.id}><button type="button" className="fiche" onClick={() => setLu(c.id)}><span className="tuile"><Icone nom="etude" /></span><span><strong>{c.champs.titre}</strong><span className="discret">{c.champs.source}{n ? `, ${pluriel(n, 'question', 'questions')}` : ''}</span></span></button></article>
  ); };
  return (
    <section className={`section${feuillets ? ' liste-r' : ''}`} aria-label="Mes fiches de cours">
      <Titre nom="Mes fiches de cours" action="Ajouter un cours">{() => ouvrir({ type: 'cours', titre: 'Nouveau cours', champs: CHAMPS })}</Titre>
      {!cours.length ? <Vide>Notez ici vos propres cours, avec leur source. Leurs questions se retrouvent dans Révisions.</Vide>
        : feuillets ? <FichesFeuilletees l={cours} nom="Fiches" rendre={fiche} /> : <div className="grille">{cours.map(fiche)}</div>}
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
