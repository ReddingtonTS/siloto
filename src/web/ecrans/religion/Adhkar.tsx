import { idReglement } from '../../../partage/finances.ts';
import { idFixe, jourDe } from '../../../partage/salat.ts';
import type { Dhikr, DhikrJour } from '../../../partage/types-fiches.ts';
import { useMaintenant, visibles } from '../../composants.tsx';
import { changer, useFiches } from '../../etat.ts';
import { Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';
import { Anneau } from '../../graphiques.tsx';
import { Icone } from '../../icones.tsx';

/** Chaque invocation proposée renvoie au recueil d'où elle vient. */
const PROPOSES = [
  { n: 1, nom: 'Subḥāna Llāh', texte: 'Après chaque prière', compte: 33, source: 'Sahih Muslim 597', lien: 'https://sunnah.com/muslim:597a' },
  { n: 2, nom: 'Al-ḥamdu li-Llāh', texte: 'Après chaque prière', compte: 33, source: 'Sahih Muslim 597', lien: 'https://sunnah.com/muslim:597a' },
  { n: 3, nom: 'Allāhu akbar', texte: 'Après chaque prière. La centaine se complète par l’attestation d’unicité, à lire à la source.', compte: 33, source: 'Sahih Muslim 597', lien: 'https://sunnah.com/muslim:597a' },
  { n: 4, nom: 'Subḥāna Llāhi wa bi-ḥamdih', texte: 'Cent fois dans la journée', compte: 100, source: 'Sahih al-Bukhari 6405', lien: 'https://sunnah.com/bukhari:6405' },
  { n: 5, nom: 'Sayyid al-istighfār', texte: 'Commence par « Allāhumma anta rabbī lā ilāha illā ant ». Le texte complet se lit à la source.', compte: 1, source: 'Sahih al-Bukhari 6306', lien: 'https://sunnah.com/bukhari:6306' },
];
const CHAMPS: Champ[] = [
  { cle: 'nom', nom: 'Invocation', genre: 'texte', requis: true }, { cle: 'texte', nom: 'Texte ou traduction', genre: 'long' }, { cle: 'compte', nom: 'Nombre de fois', genre: 'nombre', echelle: 1, requis: true, defaut: 1, min: 1, max: 10_000 },
  { cle: 'source', nom: 'Source', genre: 'texte', requis: true, aide: 'Recueil et numéro, livre et page, ou lien. La source est nécessaire.' },
];

export function Adhkar() {
  const jour = jourDe(useMaintenant());
  const perso = visibles<Dhikr>(useFiches('dhikr')).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe));
  const comptes = new Map(visibles<DhikrJour>(useFiches('dhikrJour')).filter((c) => c.champs.jour === jour).map((c) => [c.champs.dhikr, c.champs.compte]));
  const { rendu, ouvrir } = useEditeur();
  const carte = (id: string, d: { nom: string; texte?: string | null | undefined; compte: number; source: string; lien?: string }, modifier?: () => void) => {
    const fait = comptes.get(id) ?? 0, series = Math.floor(fait / d.compte), montre = series && fait % d.compte === 0 ? d.compte : fait % d.compte;
    const poser = (calcul: (n: number) => number) => void changer('dhikrJour', idReglement(id, jour), (a) => ({ dhikr: id, jour, compte: Math.min(100_000, calcul(Number(a.compte ?? 0))) }));
    return (
      <article className="carte dhikr" key={id} aria-label={d.nom}>
        <div className="ligne"><h3>{d.nom}</h3>{modifier && <button type="button" className="petit" aria-label={`Modifier ${d.nom}`} onClick={modifier}>Modifier</button>}</div>
        {d.texte && <p className="discret">{d.texte}</p>}
        <button type="button" className="compteur" aria-label={`Compter, ${d.nom}`} onClick={() => poser((n) => n + 1)}><Anneau part={montre / d.compte} taille={150} trait={11} nom=""></Anneau><span className="compteur-mot"><span className="chiffre">{montre}</span><span>sur {d.compte}</span></span></button>
        <div className="ligne"><p className="discret" role="status">{series ? `${series} fois au complet aujourd'hui` : fait ? 'En cours' : "Rien de compté aujourd'hui"}</p>{fait > 0 && <button type="button" className="petit" aria-label={`Remettre à zéro, ${d.nom}`} onClick={() => poser(() => 0)}>Remettre à zéro</button>}</div>
        <p className="discret">Source : {d.lien ? <a href={d.lien} target="_blank" rel="noopener noreferrer">{d.source}</a> : d.source}</p>
      </article>
    );
  };
  return (
    <>
      <p className="discret">Touchez le grand bouton pour compter. Le compte repart chaque jour.</p>
      <div className="grille">{PROPOSES.map((d) => carte(idFixe(2, d.n), d))}</div>
      <section className="section" aria-label="Vos invocations">
        <Titre nom="Vos invocations" action="Ajouter">{() => ouvrir({ type: 'dhikr', titre: 'Nouvelle invocation', champs: CHAMPS })}</Titre>
        {!perso.length && <Vide>Ajoutez celles que vous récitez, avec leur source.</Vide>}
        <div className="grille">{perso.map((d) => carte(d.id, d.champs, () => ouvrir({ type: 'dhikr', titre: d.champs.nom, champs: CHAMPS, fiche: d })))}</div>
      </section>
      <p className="etat"><Icone nom="livre" taille={18} />Les invocations proposées viennent des recueils cités.</p>
      {rendu}
    </>
  );
}
