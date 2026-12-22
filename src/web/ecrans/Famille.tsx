import { decaler, jourDe } from '../../partage/salat.ts';
import type { Echange, Proche, Tache } from '../../partage/types-fiches.ts';
import { visibles } from '../composants.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';

const GENRES = [['appel', 'Appel'], ['message', 'Message'], ['visite', 'Visite'], ['autre', 'Autre']] as const;
const CHAMPS: Champ[] = [
  { cle: 'nom', nom: 'Nom', genre: 'texte', requis: true }, { cle: 'lien', nom: 'Lien', genre: 'texte', aide: 'Parent, sœur, ami proche…' },
  { cle: 'frequenceJours', nom: 'Me le rappeler après combien de jours', genre: 'nombre', echelle: 1, min: 1, max: 730, aide: 'Facultatif. Laissez vide pour ne rien rappeler.' },
  { cle: 'anniversaire', nom: 'Date de naissance', genre: 'date' }, { cle: 'note', nom: 'Note', genre: 'long' },
];

/** Jour à partir duquel un rappel est utile, ou null. */
export function rappelProche(p: Proche, dernier: string | undefined): string | null {
  return p.frequenceJours ? decaler(dernier ?? p.creeLe.slice(0, 10), p.frequenceJours) : null;
}
export const dernierEchange = (id: string, e: { champs: Echange }[]) => e.filter((x) => x.champs.procheId === id).map((x) => x.champs.jour).sort().at(-1);

export function Famille() {
  const proches = visibles<Proche>(useFiches('proche')).sort((a, b) => a.champs.nom.localeCompare(b.champs.nom, 'fr'));
  const echanges = visibles<Echange>(useFiches('echange'));
  const taches = visibles<Tache>(useFiches('tache')).sort((a, b) => Number(!!a.champs.faite) - Number(!!b.champs.faite) || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const { rendu, ouvrir } = useEditeur();
  const aujourdhui = jourDe(new Date());
  return (
    <main className="page">
      <div className="tete"><h1>Famille</h1></div>
      <section className="section" aria-label="Proches">
        <Titre nom="Vos proches" action="Ajouter">{() => ouvrir({ type: 'proche', titre: 'Nouveau proche', champs: CHAMPS })}</Titre>
        {!proches.length && <Vide>Ajoutez les personnes dont vous voulez prendre des nouvelles.</Vide>}
        <div className="grille">{proches.map((p) => {
          const dernier = dernierEchange(p.id, echanges), rappel = rappelProche(p.champs, dernier);
          return (
            <article className="carte" key={p.id} aria-label={p.champs.nom}>
              <button type="button" className="fiche" onClick={() => ouvrir({ type: 'proche', titre: p.champs.nom, champs: CHAMPS, fiche: p })}><span className="tuile"><Icone nom="famille" /></span>
                <span><strong>{p.champs.nom}</strong><span className="discret">{p.champs.lien ? `${p.champs.lien}, ` : ''}{dernier ? `dernier échange noté le ${jourLong(dernier)}` : 'aucun échange noté'}</span></span></button>
              {rappel && rappel <= aujourdhui && <p className="pastille">Peut-être le moment de prendre des nouvelles</p>}
              <button type="button" className="bouton" onClick={() => ouvrir({ type: 'echange', titre: `Échange avec ${p.champs.nom}`, fixe: { procheId: p.id }, champs: [{ cle: 'genre', nom: 'Type', genre: 'choix', choix: GENRES, requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: aujourdhui }, { cle: 'note', nom: 'Note', genre: 'long' }] })}>Noter un échange</button>
            </article>
          );
        })}</div>
      </section>
      <section className="section" aria-label="Moments">
        <h2>Moments à organiser</h2>
        <p className="discret">Repas, sortie ou moment à deux : ils se placent dans le calendrier, avec un rappel si vous voulez.</p>
        <div><a className="bouton" href="#/calendrier/moment"><Icone nom="calendrier" />Prévoir un moment</a></div>
      </section>
      <section className="section" aria-label="Foyer">
        <Titre nom="Foyer" action="Ajouter">{() => ouvrir({ type: 'tache', titre: 'À faire à la maison', champs: [{ cle: 'titre', nom: 'À faire', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date' }] })}</Titre>
        {!taches.length ? <Vide>Courses, réparations, papiers : notez ce qui concerne la maison.</Vide> : (
          <ul className="carte">{taches.map((t) => (
            <li className="ligne" key={t.id}><label className="case"><input type="checkbox" checked={!!t.champs.faite} onChange={() => void changer('tache', t.id, (a) => ({ faite: !a.faite }))} /><span className={t.champs.faite ? 'fini' : ''}>{t.champs.titre}{t.champs.jour ? <span className="discret"> {jourLong(t.champs.jour)}</span> : ''}</span></label>
              <button type="button" className="rond" aria-label={`Retirer ${t.champs.titre}`} onClick={() => void saisir('tache', t.id, 'supprimer')}><Icone nom="corbeille" /></button></li>
          ))}</ul>
        )}
      </section>
      {rendu}
    </main>
  );
}
