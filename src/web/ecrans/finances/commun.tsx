import type { ReactNode } from 'react';
import { A_CLASSER, categorieDe, iconeCategorie, plat, SUGGESTIONS } from '../../../partage/categories.ts';
import { aSuivre, effet, estDepense } from '../../../partage/finances.ts';
import { auNet, coutAchat, remboursementsPar, resteARembourser, type CoutAchat } from '../../../partage/remboursements.ts';
import { dateDe, jourDe } from '../../../partage/salat.ts';
import type { Ajustement, Coffre, Correction, Enveloppe, ImportBancaire, Mouvement, Recurrent, Solde, TypeFiche } from '../../../partage/types-fiches.ts';
import type { Fiche } from '../../base-locale.ts';
import { ErreurSaisie, euros, nombre, visibles, type F } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';

/** `ton` donne la couleur : vert, rouge doux, or, bleu pétrole, ou neutre pour ce qui ne change rien à votre argent. */
export type Ton = 'revenu' | 'depense' | 'epargne' | 'pret' | 'neutre';
export const NATURE: Record<Mouvement['sens'], { nom: string; icone: NomIcone; ton: Ton }> = {
  depense: { nom: 'Dépense', icone: 'etiquette', ton: 'depense' }, revenu: { nom: 'Revenu', icone: 'finances', ton: 'revenu' },
  epargne: { nom: 'Versement vers l’épargne', icone: 'pousse', ton: 'epargne' }, retrait: { nom: 'Retrait d’épargne', icone: 'pousse', ton: 'epargne' },
  pret: { nom: 'Prêt accordé', icone: 'pret', ton: 'pret' }, rendu: { nom: 'Prêt remboursé', icone: 'pret', ton: 'pret' }, avoir: { nom: 'Remboursement reçu', icone: 'repeter', ton: 'neutre' },
  virementSortant: { nom: 'Virement vers un de mes comptes', icone: 'echange', ton: 'neutre' }, virementEntrant: { nom: 'Virement depuis un de mes comptes', icone: 'echange', ton: 'neutre' }, remboursement: { nom: 'Paiement d’un crédit', icone: 'dette', ton: 'depense' },
};
export const maintenant = () => new Date().toISOString();
export const jourCourt = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(j.slice(0, 4) === jourDe(new Date()).slice(0, 4) ? {} : { year: 'numeric' }) });
export const jourEntier = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const nomMois = (m: string) => { const n = dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return n[0]!.toUpperCase() + n.slice(1); };
export const connu = (c: number | null | undefined) => (c == null ? 'Non renseigné' : euros(c));
export const enTexte = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace(/\.00$/, '').replace('.', ','));

/** Vide : non renseigné. Au centime près, sans arrondi silencieux. */
export function centimes(d: FormData, k: string): number | null {
  const n = nombre(d, k);
  if (n === null) return null;
  const c = Math.round(n * 100);
  if (Math.abs(c - n * 100) > 1e-6) throw new ErreurSaisie('Un montant a trop de décimales. Exemple attendu : 12,50');
  if (c > 100_000_000_00) throw new ErreurSaisie('Ce montant est trop grand.');
  return c;
}
export function positif(d: FormData, k: string): number {
  const c = centimes(d, k);
  if (!c) throw new ErreurSaisie('Indiquez un montant supérieur à zéro.');
  return c;
}

export function useFinances() {
  const m = useFiches('mouvement'), r = useFiches('recurrent'), e = useFiches('enveloppe'), s = useFiches('solde'), c = useFiches('coffre'), a = useFiches('ajustement'), x = useFiches('correction'), i = useFiches('importBancaire');
  if (!m || !r || !e || !s || !c || !a || !x || !i) return null;
  const parNom = <T extends { nom: string }>(l: F<T>[]) => l.sort((p, q) => p.champs.nom.localeCompare(q.champs.nom, 'fr')), jetees = (l: Fiche[]) => l.filter((f) => f.supprimee);
  const mouvements = visibles<Mouvement>(m), coffres = parNom(visibles<Coffre>(c));
  return {
    mouvements, /** Les mêmes, chaque achat à son coût net : pour compter les dépenses. */ nets: auNet(mouvements), /** Remboursements reçus, par achat. */ remboursements: remboursementsPar(mouvements), recurrents: aSuivre(visibles<Recurrent>(r), coffres, mouvements) as F<Recurrent>[], enveloppes: parNom(visibles<Enveloppe>(e)), soldes: visibles<Solde>(s), coffres, ajustements: visibles<Ajustement>(a), corrections: visibles<Correction>(x), imports: visibles<ImportBancaire>(i),
    supprimes: jetees(m) as unknown as F<Mouvement>[], /** Opérations et échéances supprimées : les noter de nouveau les restaure d'abord. */ corbeille: new Set([...jetees(m), ...jetees(r)].map((f) => f.id)),
  };
}
export type Tout = NonNullable<ReturnType<typeof useFinances>>;

/** Ce qui s'ouvre par-dessus une page. */
export type Ouvert =
  | { quoi: 'operation'; fiche?: F<Mouvement>; /** Achat que l'on se fait rembourser. */ achat?: F<Mouvement>; coffre?: F<Coffre>; sens?: Mouvement['sens'] }
  | { quoi: 'echeance'; cle: string; jour: string } | { quoi: 'recurrent'; id?: string; genre?: Recurrent['genre'] } | { quoi: 'budget'; id?: string }
  /** `retour` : revenir au budget une fois la consommation enregistrée. */
  | { quoi: 'consommation'; budget: string; fiche?: F<Mouvement>; retour?: boolean }
  | { quoi: 'coffre'; id?: string; genre: Coffre['genre'] } | { quoi: 'solde' };
export interface Page { tout: Tout; mois: string; aujourdhui: string; ouvrir: (o: Ouvert) => void; supprimer: (fiches: { type: TypeFiche; id: string }[], texte: string) => void }

/** Libellé d'une opération, d'après ce qui a été noté. */
export const achatDe = (m: Mouvement, t: Tout) => (m.sens === 'avoir' && m.rembourseId ? t.mouvements.find((x) => x.id === m.rembourseId && x.champs.sens === 'depense') : undefined);
export const coutDe = (f: F<Mouvement>, t: Tout): CoutAchat => coutAchat(f, t.remboursements.get(f.id));
export function nomOperation(m: Mouvement, t: Tout): string {
  const achat = !m.libelle && achatDe(m, t);
  if (achat) return `Remboursement, ${nomOperation(achat.champs, t)}`;
  return m.libelle || t.recurrents.find((r) => r.id === m.recurrentId)?.champs.nom || t.coffres.find((c) => c.id === m.coffreId)?.champs.nom || t.enveloppes.find((e) => e.id === m.enveloppeId)?.champs.nom || (m.don ? 'Don' : '') || m.categorie || NATURE[m.sens].nom;
}
/** Catégorie d'une dépense ou nature de tout le reste. */
export const detailOperation = (m: Mouvement, t: Tout) => (m.consommation ? 'Consommation de budget' : estDepense(m) ? categorieDe(m, t.enveloppes, t.recurrents) ?? A_CLASSER : m.sens === 'revenu' ? m.categorie || 'Revenu' : achatDe(m, t) ? `Remboursement de ${nomOperation(achatDe(m, t)!.champs, t)}` : NATURE[m.sens].nom);
export const plusRecentes = (a: F<Mouvement>, b: F<Mouvement>) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe);
export const signes = (c: number) => `${c < 0 ? '− ' : '+ '}${euros(Math.abs(c))}`;

export const Pastille = ({ icone, ton, taille = 22 }: { icone: NomIcone; ton: string; taille?: number }) => <span className="pastille-f" data-ton={ton}><Icone nom={icone} taille={taille} /></span>;

export function LigneOperation({ f, tout, ouvrir, avecJour = true, aujourdhui }: { f: F<Mouvement>; tout: Tout; ouvrir: Page['ouvrir']; avecJour?: boolean; aujourdhui: string }) {
  const m = f.champs, depense = estDepense(m), cat = depense ? categorieDe(m, tout.enveloppes, tout.recurrents) : null, e = effet(m);
  const quand = m.jour === aujourdhui ? "Aujourd'hui" : jourCourt(m.jour);
  return (
    <li><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'operation', fiche: f })}>
      <Pastille icone={cat ? iconeCategorie(cat, tout.enveloppes) : NATURE[m.sens].icone} ton={NATURE[m.sens].ton} />
      <span className="corps-f"><strong>{nomOperation(m, tout)}</strong><small>{[avecJour && quand, detailOperation(m, tout), m.banque && !avecJour && 'Relevé bancaire'].filter(Boolean).join(' · ')}</small>{tout.remboursements.has(f.id) && <small className="net-f">Coût net {euros(coutDe(f, tout).net)} après remboursement</small>}</span>
      <span className="somme" data-ton={NATURE[m.sens].ton}>{signes(e)}</span>
    </button></li>
  );
}

export const Titre = ({ nom, icone, lien, mot = 'Voir tout', children }: { nom: string; icone?: NomIcone; lien?: string; mot?: string; children?: ReactNode }) => (
  <div className="titre-f"><h2>{icone && <Icone nom={icone} taille={24} />}{nom}</h2>{children}{lien && <a className="lien-suite" href={`#/${lien}`} aria-label={`${mot}, ${nom}`}>{mot}<Icone nom="apres" taille={17} /></a>}</div>
);
/** Une barre qui dit aussi le dépassement. Sans budget connu, pas de barre. */
export function Jauge({ part, nom, ton }: { part: number; nom: string; ton?: string }) {
  return <span className="jauge" data-ton={part > 1 ? 'depasse' : ton} role="progressbar" aria-label={nom} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(part * 100))} aria-valuetext={`${Math.round(part * 100)} %`}><i style={{ width: `${Math.min(100, Math.max(0, part) * 100)}%` }} /></span>;
}
export const pour100 = (p: number) => `${Math.round(p * 100)}\u00a0%`;

export const Bas = ({ supprimer, mot = 'Enregistrer', inactif }: { supprimer?: (() => void) | undefined; mot?: string; inactif?: boolean }) => (
  <div className="actions"><button className="bouton principal" disabled={inactif}>{mot}</button>{supprimer && <button type="button" className="bouton discret-b" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>
);
export const Montant = ({ nom = 'montant', titre, valeur, requis }: { nom?: string; titre: string; valeur?: number | null | undefined; requis?: boolean }) => (
  <label>{titre}<input name={nom} inputMode="decimal" autoComplete="off" required={requis} defaultValue={enTexte(valeur)} /></label>
);

/** Catégories déjà utilisées ou suggérées, sans celles qui portent le nom d'un budget. */
export function categoriesConnues(t: Tout): string[] {
  const l = new Map<string, string>();
  for (const n of [...t.mouvements.map((m) => m.champs.categorie), ...t.recurrents.map((r) => r.champs.categorie), ...SUGGESTIONS.map(([x]) => x)]) if (n && !l.has(plat(n))) l.set(plat(n), n);
  for (const e of t.enveloppes) l.delete(plat(e.champs.nom));
  return [...l.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}
/** Un seul choix pour le budget ou la catégorie. `e:` un budget, `c:` une catégorie, `autre` un nom libre. */
export function ChoixCategorie({ tout, valeur, changer, budgets = true, titre = 'Budget ou catégorie', nomLibre, changerNom }: { tout: Tout; valeur: string; changer: (v: string) => void; budgets?: boolean; titre?: string; nomLibre: string; changerNom: (v: string) => void }) {
  const cats = categoriesConnues(tout), actuelle = valeur.startsWith('c:') ? valeur.slice(2) : '';
  return <>
    <label>{titre}<select value={valeur} onChange={(e) => changer(e.target.value)}>
      <option value="">{A_CLASSER}</option>
      {budgets && tout.enveloppes.length > 0 && <optgroup label="Vos budgets">{tout.enveloppes.map((e) => <option key={e.id} value={`e:${e.id}`}>{e.champs.nom}</option>)}</optgroup>}
      <optgroup label="Catégories">{actuelle && !cats.includes(actuelle) && <option value={valeur}>{actuelle}</option>}{cats.map((c) => <option key={c} value={`c:${c}`}>{c}</option>)}{!budgets && tout.enveloppes.map((e) => <option key={e.id} value={`c:${e.champs.nom}`}>{e.champs.nom}</option>)}</optgroup>
      <option value="autre">Autre catégorie…</option>
    </select></label>
    {valeur === 'autre' && <label>Nom de la catégorie<input value={nomLibre} maxLength={100} autoFocus onChange={(e) => changerNom(e.target.value)} /></label>}
  </>;
}
/** L'achat remboursé, choisi parmi ceux qui ne le sont pas encore entièrement. `proche` : libellé à rapprocher, ces achats viennent en premier. */
export function ChoixAchat({ tout, valeur, changer, sauf, proche }: { tout: Tout; valeur: string; changer: (v: string) => void; sauf?: string | undefined; proche?: (m: Mouvement) => boolean }) {
  const l = tout.mouvements.filter((m) => m.champs.sens === 'depense' && (m.id === valeur || resteARembourser(m, tout.mouvements, sauf) > 0)).sort(plusRecentes), premiers = proche ? l.filter((m) => proche(m.champs)) : [], suite = l.filter((m) => !premiers.includes(m)).slice(0, 300);
  const dire = (m: F<Mouvement>) => { const r = resteARembourser(m, tout.mouvements, sauf); return `${nomOperation(m.champs, tout)}, ${jourCourt(m.champs.jour)}, ${euros(m.champs.montantCentimes)}${r < m.champs.montantCentimes ? ` (reste ${euros(r)})` : ''}`; };
  const options = (x: F<Mouvement>[]) => x.map((m) => <option key={m.id} value={m.id}>{dire(m)}</option>);
  return <label>Achat remboursé<select value={valeur} onChange={(e) => changer(e.target.value)}><option value="">Aucun achat précis</option>{premiers.length > 0 ? <><optgroup label="Même commerçant">{options(premiers)}</optgroup><optgroup label="Autres achats">{options(suite)}</optgroup></> : options(suite)}</select></label>;
}

/** Traduit le choix. Un nom libre identique à celui d'un budget le rejoint. */
export function lireCategorie(valeur: string, nomLibre: string, t: Tout): { enveloppeId: string | null; categorie: string | null } {
  if (valeur.startsWith('e:')) return { enveloppeId: valeur.slice(2), categorie: null };
  const nom = (valeur === 'autre' ? nomLibre : valeur.slice(2)).trim() || null, e = nom && valeur === 'autre' ? t.enveloppes.find((x) => plat(x.champs.nom) === plat(nom)) : undefined;
  return e ? { enveloppeId: e.id, categorie: null } : { enveloppeId: null, categorie: nom };
}

/** Corrige une opération et garde la trace de ce qui a changé. L'ancienne valeur n'est jamais perdue. */
export async function corriger(f: F<Mouvement>, champs: Partial<Mouvement>) {
  const avant = f.champs as unknown as Record<string, unknown>, simple = (v: unknown) => (v === undefined || v === '' ? null : v) as string | number | boolean | null;
  const changements = Object.entries(champs).filter(([k, v]) => k !== 'banque' && simple(v) !== simple(avant[k])).map(([champ, v]) => ({ champ, avant: simple(avant[champ]), apres: simple(v) }));
  if (!changements.length) return;
  await saisir('mouvement', f.id, 'modifier', Object.fromEntries(changements.map((c) => [c.champ, c.apres])));
  await saisir('correction', crypto.randomUUID(), 'modifier', { mouvementId: f.id, changements, creeLe: maintenant() });
}
