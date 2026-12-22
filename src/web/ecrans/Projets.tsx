import type { DocumentFiche, Etape, Projet } from '../../partage/types-fiches.ts';
import { euros, visibles } from '../composants.tsx';
import { SANS_COMPTE, useFiches } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';
import { Etapes } from './Etapes.tsx';

const STATUTS = [['actif', 'En cours'], ['pause', 'En pause'], ['termine', 'Terminé']] as const;
export const CHAMPS_PROJET: Champ[] = [
  { cle: 'nom', nom: 'Nom du projet', genre: 'texte', requis: true }, { cle: 'description', nom: 'Description', genre: 'long' }, { cle: 'objectif', nom: 'But recherché', genre: 'long' },
  { cle: 'statut', nom: 'Situation', genre: 'choix', choix: STATUTS, requis: true }, { cle: 'debut', nom: 'Début', genre: 'date' }, { cle: 'fin', nom: 'Date importante ou fin', genre: 'date' },
  { cle: 'budgetCentimes', nom: 'Budget en euros', genre: 'nombre', echelle: 100 }, { cle: 'lien', nom: 'Lien', genre: 'lien' },
];

export function Projets() {
  const projets = visibles<Projet>(useFiches('projet')), etapes = visibles<Etape>(useFiches('etape')), documents = visibles<DocumentFiche>(useFiches('document'));
  const { rendu, ouvrir } = useEditeur();
  return (
    <main className="page">
      <div className="tete"><h1>Projets</h1></div>
      {STATUTS.map(([s, nom]) => {
        const siens = projets.filter((p) => p.champs.statut === s).sort((a, b) => (a.champs.fin ?? '9').localeCompare(b.champs.fin ?? '9') || b.champs.creeLe.localeCompare(a.champs.creeLe));
        if (s !== 'actif' && !siens.length) return null;
        return (
          <section className="section" key={s} aria-label={nom}>
            {s === 'actif' ? <Titre nom={nom} action="Nouveau projet">{() => ouvrir({ type: 'projet', titre: 'Nouveau projet', champs: CHAMPS_PROJET })}</Titre> : <h2>{nom}</h2>}
            {!siens.length && <Vide>Donnez un nom à votre projet. Tout le reste est facultatif.</Vide>}
            <div className="grille">{siens.map((p) => {
              const lies = documents.filter((d) => d.champs.parentId === p.id);
              return (
                <article className="carte" key={p.id} aria-label={p.champs.nom}>
                  <button type="button" className="fiche" onClick={() => ouvrir({ type: 'projet', titre: p.champs.nom, champs: CHAMPS_PROJET, fiche: p })}><span className="tuile"><Icone nom="projet" /></span>
                    <span><strong>{p.champs.nom}</strong>{p.champs.fin && <span className="discret">{jourLong(p.champs.fin)}</span>}{p.champs.budgetCentimes != null && <span className="discret">Budget : {euros(p.champs.budgetCentimes)}</span>}</span></button>
                  {p.champs.description && <p>{p.champs.description}</p>}
                  {p.champs.lien && <a href={p.champs.lien} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}
                  <Etapes parentId={p.id} etapes={etapes} ouvrir={ouvrir} />
                  {lies.length > 0 && <p className="discret">Documents : {lies.map((d) => d.champs.nom).join(', ')}</p>}
                  {SANS_COMPTE && <a className="bouton" href={`#/documents/${p.id}`}>Joindre une photo ou un document</a>}
                </article>
              );
            })}</div>
          </section>
        );
      })}
      {rendu}
    </main>
  );
}
