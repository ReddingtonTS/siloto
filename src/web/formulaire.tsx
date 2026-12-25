import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { direDuree, dureeMinutes, erreurHoraire } from '../partage/agenda.ts';
import type { Champs, TypeFiche } from '../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, nombre, texte, useEnvoi } from './composants.tsx';
import { saisir } from './etat.ts';
import { Icone } from './icones.tsx';

export interface Champ {
  cle: string;
  nom: string;
  genre: 'texte' | 'long' | 'date' | 'heure' | 'nombre' | 'choix' | 'case' | 'lien';
  requis?: boolean;
  choix?: readonly (readonly [string, string])[];
  aide?: ReactNode;
  /** Propositions d'un texte libre. */
  suggestions?: readonly string[];
  /** Champ montré seulement quand cette case est cochée. Décochée, la valeur enregistrée ne change pas. */
  si?: string;
  /** Mot d'un choix laissé vide. */
  vide?: string;
  /** La valeur enregistrée est un entier : montant saisi multiplié par l'échelle (100 pour des centimes). */
  echelle?: number;
  /** Bornes d'un nombre, telles que saisies, ou longueur maximale d'un texte. */
  min?: number;
  max?: number;
  /** Un choix enregistré comme nombre. */
  entier?: boolean;
  defaut?: string | number | boolean | null;
}
export interface Edition {
  type: TypeFiche;
  titre: string;
  champs: Champ[];
  fiche?: { id: string; champs: object } | undefined;
  /** Identifiant imposé, pour les fiches uniques par jour. */
  id?: string;
  /** Valeurs ajoutées à la création. */
  fixe?: Champs;
  /** Vrai pour les fiches sans date de création. */
  sansDate?: boolean;
  sansSuppression?: boolean;
  avant?: ReactNode;
  /** Ce que la saisie entraîne d'autre sur la même fiche. */
  completer?: (valeurs: Champs) => Champs;
}

/** La durée entre les champs « heure » et « heureFin » du même formulaire, tenue à jour pendant la saisie. */
export function DureeSaisie() {
  const ici = useRef<HTMLSpanElement>(null), [mot, setMot] = useState('');
  useEffect(() => {
    const f = ici.current!.closest('form')!;
    const lire = () => { const d = new FormData(f), x = { heure: texte(d, 'heure'), heureFin: texte(d, 'heureFin') }, n = dureeMinutes(x); setMot(n === null ? 'Heure de fin facultative. Elle sert à voir la durée et les moments libres.' : `Durée : ${direDuree(n)}${x.heureFin! < x.heure! ? ', fin le lendemain' : ''}.`); };
    lire();
    f.addEventListener('input', lire);
    return () => f.removeEventListener('input', lire);
  }, []);
  return <span ref={ici} aria-live="polite">{mot}</span>;
}
/** Arrête l'enregistrement si l'heure de fin ne peut pas être comprise. */
export function verifierHoraire(x: { heure?: unknown; heureFin?: unknown }) {
  const e = erreurHoraire(x as Parameters<typeof erreurHoraire>[0]);
  if (e) throw new ErreurSaisie(e);
}

export function lireChamp(d: FormData, c: Champ): unknown {
  if (c.genre === 'case') return d.get(c.cle) !== null;
  if (c.genre === 'nombre') {
    const n = nombre(d, c.cle);
    if (n === null && c.requis) throw new ErreurSaisie(`${c.nom} : indiquez un nombre.`);
    if (n !== null && ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max))) throw new ErreurSaisie(`${c.nom} : indiquez un nombre ${c.min === undefined ? `jusqu'à ${c.max}` : c.max === undefined ? `à partir de ${c.min}` : `entre ${c.min} et ${c.max}`}.`);
    return n === null || !c.echelle ? n : Math.round(n * c.echelle);
  }
  const t = texte(d, c.cle);
  if (c.genre === 'lien' && t && !(/^https?:\/\//i.test(t) && URL.canParse(t))) throw new ErreurSaisie('Le lien doit commencer par https:// ou http://');
  if (c.requis && !t) throw new ErreurSaisie(`${c.nom} : ce champ est nécessaire.`);
  return c.entier && t !== null ? Number(t) : t;
}

export function Saisie({ c, valeur }: { c: Champ; valeur: unknown }) {
  const v = valeur ?? c.defaut ?? null;
  if (c.genre === 'case') return <label className="case"><input type="checkbox" name={c.cle} defaultChecked={!!v} />{c.nom}</label>;
  const t = v === null ? '' : c.genre === 'nombre' ? String(c.echelle ? Math.round((Number(v) / c.echelle) * 1000) / 1000 : v).replace('.', ',') : String(v);
  const commun = { name: c.cle, defaultValue: t, required: !!c.requis };
  return (
    <>
      <label>{c.nom}
        {c.genre === 'long' ? <textarea {...commun} rows={3} maxLength={c.max ?? 20000} />
          : c.genre === 'choix' ? <select {...commun}>{!c.requis && <option value="">{c.vide ?? 'Non renseigné'}</option>}{c.choix!.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          : <input {...commun} type={c.genre === 'date' ? 'date' : c.genre === 'heure' ? 'time' : 'text'} inputMode={c.genre === 'nombre' ? 'decimal' : c.genre === 'lien' ? 'url' : undefined} maxLength={c.genre === 'lien' ? 2000 : c.max ?? 200} autoComplete="off" list={c.suggestions && `liste-${c.cle}`} />}
        {c.suggestions && <datalist id={`liste-${c.cle}`}>{c.suggestions.map((x) => <option key={x} value={x} />)}</datalist>}
      </label>
      {c.aide && <p className="discret">{c.aide}</p>}
    </>
  );
}

function BoiteFiche({ e, fermer, supprimer }: { e: Edition; fermer: () => void; supprimer: (() => void) | undefined }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const valeurs = Object.fromEntries(e.champs.filter((c) => !c.si || d.get(c.si) !== null).map((c) => [c.cle, lireChamp(d, c)]));
    await saisir(e.type, e.id ?? e.fiche?.id ?? crypto.randomUUID(), 'modifier', { ...(e.fiche ? {} : { ...e.fixe, ...(e.sansDate ? {} : { creeLe: new Date().toISOString() }) }), ...valeurs, ...e.completer?.(valeurs) });
  }, fermer);
  const actuel = e.fiche?.champs as Champs | undefined, [cases, setCases] = useState(() => new Set(e.champs.filter((c) => c.genre === 'case' && (actuel ? actuel[c.cle] : c.defaut)).map((c) => c.cle)));
  const suivre = (x: ChangeEvent<HTMLFormElement>) => { const t = x.target as unknown as HTMLInputElement; if (t.type === 'checkbox') setCases((a) => { const n = new Set(a); if (t.checked) n.add(t.name); else n.delete(t.name); return n; }); };
  return (
    <Boite titre={e.titre} fermer={fermer}>
      <form onSubmit={envoi} onChange={suivre}>
        {e.avant}
        {e.champs.map((c) => { const s = <Saisie key={c.cle} c={actuel ? { ...c, defaut: null } : c} valeur={actuel?.[c.cle]} />; return c.si ? <div className="section" key={c.cle} style={cases.has(c.si) ? undefined : { display: 'none' }}>{s}</div> : s; })}
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{supprimer && <button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>
      </form>
    </Boite>
  );
}

/** Formulaire et suppression réversible, communs à tous les modules. */
export function useEditeur() {
  const [e, setE] = useState<Edition | null>(null);
  const [efface, setEfface] = useState<{ type: TypeFiche; id: string } | null>(null);
  const supprimer = (type: TypeFiche, id: string) => { void saisir(type, id, 'supprimer'); setE(null); setEfface({ type, id }); };
  const rendu = (
    <>
      {e && <BoiteFiche e={e} fermer={() => setE(null)} supprimer={e.fiche && !e.sansSuppression ? () => supprimer(e.type, e.fiche!.id) : undefined} />}
      {efface && <Annulable key={efface.id} texte="Élément supprimé" annuler={() => void saisir(efface.type, efface.id, 'restaurer')} fin={() => setEfface(null)} />}
    </>
  );
  return { rendu, ouvrir: setE, supprimer };
}

export { Vide } from './decor.tsx';
export function Titre({ nom, action, children }: { nom: string; action?: string; children?: () => void }) {
  return <div className="ligne"><h2>{nom}</h2>{action && <button type="button" className="bouton" aria-label={`${action}, ${nom}`} onClick={children}><Icone nom="plus" taille={18} />{action}</button>}</div>;
}
export const jourLong = (j: string) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
