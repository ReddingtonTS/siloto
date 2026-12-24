import { useState, type FormEvent } from 'react';
import { avancement, lireSousTaches, nomStatut, PRIORITES, STATUTS, themeDe, type Theme } from '../../../partage/projets.ts';
import { dateDe } from '../../../partage/salat.ts';
import type { Coffre, Etape, Mouvement, OptionProjet, Projet } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, texte, useEnvoi, type F } from '../../composants.tsx';
import { style } from '../../decor.tsx';
import { changer, saisir, SANS_COMPTE } from '../../etat.ts';
import { type Champ, type Edition } from '../../formulaire.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { changerPhoto, usePhoto } from '../../photos-projet.ts';
import { Illustration } from './decor.tsx';

export type Ouvert = { quoi: 'nouveau'; p?: undefined } | { quoi: 'options' | 'archiver' | 'supprimer'; p: F<Projet> } | { quoi: 'etape'; p: F<Projet>; fiche?: F<Etape> } | { quoi: 'depenses'; p: F<Projet> } | { quoi: 'option'; p: F<Projet>; genre: OptionProjet['genre']; fiche?: F<OptionProjet> } | { quoi: 'criteres'; p: F<Projet> };
export interface Tout {
  projets: F<Projet>[]; etapes: F<Etape>[]; coffres: F<Coffre>[]; mouvements: F<Mouvement>[]; options: F<OptionProjet>[];
  ouvrir: (o: Ouvert) => void; modifier: (p: F<Projet>) => void;
}

export const court = (j: string) => { const t = dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', ...(j.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) }); return t[0]!.toUpperCase() + t.slice(1); };
export const sommeCourte = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: c % 100 ? 2 : 0 });
export const ICONES: Record<Theme, NomIcone> = { spirituel: 'dome', voyage: 'voyage', auto: 'voiture', maison: 'maison', autre: 'couches' };
const ETATS: Record<Projet['statut'], NomIcone> = { actif: 'lire', avenir: 'calendrier', termine: 'valide', pause: 'pause' };
export const Badge = ({ statut }: { statut: Projet['statut'] }) => <span className="badge-pr"><Icone nom={ETATS[statut]} taille={16} />{nomStatut(statut)}</span>;

export function Couverture({ p }: { p: F<Projet> }) {
  const photo = usePhoto(p.champs.photoId);
  return photo ? <img className="image-pr" src={photo} alt="" draggable={false} /> : <Illustration theme={themeDe(p.champs)} />;
}

export function Avancement({ etapes }: { etapes: F<Etape>[] }) {
  const a = avancement(etapes);
  if (!a) return <p className="avancee-p2">Aucune étape notée</p>;
  return <div className="avancee-p2"><span>Avancement<small>{a.faites} sur {a.total} étape{a.total > 1 ? 's' : ''}</small></span><b>{a.part} %</b><i style={style({ '--part': `${a.part}%` })} /></div>;
}
export const cocher = (id: string) => void changer('etape', id, (a) => ({ faite: !a.faite }));

const CATEGORIES = ['Voyage', 'Voyage et spiritualité', 'Automobile', 'Maison', 'Famille', 'Apprentissage', 'Santé', 'Création'];
export function champsProjet(coffres: F<Coffre>[], p?: Projet): Champ[] {
  const epargnes = coffres.filter((c) => c.champs.genre === 'epargne');
  return [
    { cle: 'nom', nom: 'Nom du projet', genre: 'texte', requis: true }, { cle: 'description', nom: 'Description courte', genre: 'long' }, { cle: 'categorie', nom: 'Catégorie', genre: 'texte', max: 60, suggestions: CATEGORIES },
    { cle: 'statut', nom: 'Statut', genre: 'choix', choix: p?.statut === 'pause' ? [...STATUTS, ['pause', 'En pause']] : STATUTS, requis: true }, { cle: 'priorite', nom: 'Priorité', genre: 'choix', choix: PRIORITES },
    { cle: 'debut', nom: 'Début', genre: 'date' }, { cle: 'fin', nom: 'Échéance', genre: 'date', aide: 'Une échéance paraît aussi dans le Planning.' },
    { cle: 'budgetCentimes', nom: 'Budget cible en euros', genre: 'nombre', echelle: 100 },
    ...(epargnes.length ? [{ cle: 'coffreId', nom: 'Épargne dédiée, dans Finances', genre: 'choix', choix: epargnes.map((c) => [c.id, c.champs.nom] as const) } satisfies Champ] : []),
    ...(p?.objectif ? [{ cle: 'objectif', nom: 'But recherché', genre: 'long' } satisfies Champ] : []), { cle: 'note', nom: 'Notes', genre: 'long' }, { cle: 'lien', nom: 'Lien', genre: 'lien' },
  ];
}
export const nouveau = (coffres: F<Coffre>[]): Edition => ({ type: 'projet', titre: 'Nouveau projet', champs: champsProjet(coffres) });

export function BoiteOptions({ p, tout, fermer, monter, descendre, fait }: { p: F<Projet>; tout: Tout; fermer: () => void; monter?: (() => void) | undefined; descendre?: (() => void) | undefined; fait: (mot: string, annuler: () => Promise<void>) => void }) {
  const [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const photo = async (f: File | null) => {
    setOccupe(true); setErreur('');
    try { const annuler = await changerPhoto(p, f); fermer(); fait(f ? 'Photo enregistrée' : 'Photo retirée', annuler); } catch (e) { setErreur(e instanceof ErreurSaisie ? e.message : 'La photo n’a pas pu être enregistrée. Rien n’a changé.'); } finally { setOccupe(false); }
  };
  const Action = ({ icone, nom, faire }: { icone: NomIcone; nom: string; faire: () => void }) => <button type="button" className="bouton" onClick={faire}><Icone nom={icone} />{nom}</button>;
  return (
    <Boite titre={p.champs.nom} fermer={fermer}><div className="options-pr">
      <Action icone="modifier" nom="Modifier le projet" faire={() => { fermer(); tout.modifier(p); }} />
      {SANS_COMPTE && <label className="bouton"><Icone nom="photo" />{occupe ? 'Enregistrement…' : p.champs.photoId ? 'Remplacer la photo' : 'Ajouter une photo'}<input type="file" accept="image/*" className="invisible" disabled={occupe} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void photo(f); }} /></label>}
      {p.champs.photoId && <Action icone="corbeille" nom="Retirer la photo" faire={() => void photo(null)} />}
      {monter && <Action icone="monte" nom="Déplacer vers le haut" faire={monter} />}
      {descendre && <Action icone="descend" nom="Déplacer vers le bas" faire={descendre} />}
      {p.champs.archive ? <Action icone="archive" nom="Sortir des archives" faire={() => { void saisir('projet', p.id, 'modifier', { archive: false }); fermer(); }} /> : <Action icone="archive" nom="Archiver" faire={() => tout.ouvrir({ quoi: 'archiver', p })} />}
      <Action icone="corbeille" nom="Supprimer" faire={() => tout.ouvrir({ quoi: 'supprimer', p })} />
      {erreur && <p role="alert">{erreur}</p>}
    </div></Boite>
  );
}

export function Confirmer({ titre, texte: t, oui, faire, fermer }: { titre: string; texte: string; oui: string; faire: () => void; fermer: () => void }) {
  return <Boite titre={titre} fermer={fermer}><div className="options-pr"><p>{t}</p><div className="actions"><button type="button" className="bouton principal" onClick={faire}>{oui}</button><button type="button" className="bouton" onClick={fermer}>Garder</button></div></div></Boite>;
}

/** Donne une place à toutes les étapes, dans l'ordre reçu. */
export async function ranger(type: 'etape' | 'projet', l: { id: string; champs: { rang?: number | null | undefined } }[]) { for (const [i, x] of l.entries()) if (x.champs.rang !== i) await saisir(type, x.id, 'modifier', { rang: i }); }
export async function ajouterEtape(parentId: string, siennes: F<Etape>[], champs: { titre: string; jour: string | null; description?: string | null; sousTaches?: Etape['sousTaches'] }) {
  await ranger('etape', siennes);
  await saisir('etape', crypto.randomUUID(), 'modifier', { parentId, ...champs, rang: siennes.length, creeLe: new Date().toISOString() });
}

export function SaisieEtape({ p, siennes, fiche, fermer, supprimer }: { p: F<Projet>; siennes: F<Etape>[]; fiche: F<Etape> | undefined; fermer: () => void; supprimer: () => void }) {
  const e = fiche?.champs;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const titre = texte(d, 'titre');
    if (!titre) throw new ErreurSaisie('Étape : ce champ est nécessaire.');
    const champs = { titre, description: texte(d, 'description'), jour: texte(d, 'jour'), sousTaches: lireSousTaches(texte(d, 'sousTaches'), e?.sousTaches) };
    if (fiche) await saisir('etape', fiche.id, 'modifier', champs); else await ajouterEtape(p.id, siennes, champs);
  }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier l’étape' : 'Nouvelle étape'} fermer={fermer}><form onSubmit={(x: FormEvent<HTMLFormElement>) => envoi(x)}>
      <label>Étape<input name="titre" required maxLength={200} defaultValue={e?.titre ?? ''} autoComplete="off" /></label>
      <label>Description, facultative<textarea name="description" rows={3} maxLength={20_000} defaultValue={e?.description ?? ''} /></label>
      <label>Échéance, facultative<input type="date" name="jour" defaultValue={e?.jour ?? ''} /></label>
      <label>Sous-tâches, une par ligne<textarea name="sousTaches" rows={4} maxLength={20_000} defaultValue={(e?.sousTaches ?? []).map((s) => s.titre).join('\n')} /></label>
      {erreur}
      <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>
    </form></Boite>
  );
}
