import { TYPES_FICHES, verifierFiche } from '../../partage/types-fiches.ts';
import { lireMeta, type BaseLocale, type Conflit, type FicheLocale, type Suivi } from '../base-locale.ts';
import { aSaPlace, deposer, emballer, estAttendu, estPiece, MORCEAU, pieces, retirer, type Colis } from './pieces.ts';
import { pareil, reunir, type Version } from './reunion.ts';
import { ID_NOM, marquer } from './suivi.ts';
import { lireCleCompte, outilsCompte, type Outils } from './trousseau.ts';

/**
 * Les mêmes données sur tous les appareils du compte. Chaque élément est chiffré ici avant de partir : le serveur garde des textes qu'il ne peut pas lire.
 * C'est donc l'appareil, et non le serveur, qui réunit deux versions d'une même fiche.
 */
export interface Transport {
  echanger(d: { trousseau: string; curseur: number; envois: { cle: string; precedente: number; contenu: string }[] }): Promise<{ reprendre: boolean; curseur: number; suite: boolean; recus: { cle: string; rev: number; contenu: string }[]; acceptes: { cle: string; rev: number }[] }>;
  envoyerMorceau(cle: string, contenu: string): Promise<void>;
  lireMorceau(cle: string): Promise<string>;
  retirerMorceaux(cles: string[]): Promise<void>;
}
/** L'appareil n'a pas la clé du compte : il faut saisir le mot de passe une fois. */
export class SansCle extends Error {}
/** Une fiche vient d'une version plus récente de Siloto. */
export class VersionAncienne extends Error {}

type Objet = { id: string; retire: true } | ({ id: string } & Version) | { id: typeof ID_NOM; nom: string } | Colis;
const SANS_ARBITRAGE = /^(reglage|lectureOuvrage$|sessionRevision$|versetMemo$|sourate$)/;
const PAR_ENVOI = 100, OCTETS_PAR_ENVOI = 900_000;

/** Tout ce que l'appareil avait déjà avant d'être relié au compte est à envoyer. Ensuite, chaque saisie se note elle-même. */
async function amorcer(b: BaseLocale) {
  if ((await lireMeta<number>(b, 'curseur')) !== undefined) return;
  const suivis = new Set(await b.synchro!.toCollection().primaryKeys());
  const ici = [...await b.fiches.toCollection().primaryKeys(), ...await pieces(b), ...((await lireMeta<string>(b, 'nom')) ? [ID_NOM] : [])].filter((id) => !suivis.has(id));
  for (let i = 0; i < ici.length; i += 500) await b.transaction('rw', b.synchro!, () => marquer(b, ici.slice(i, i + 500)));
}

const versionDe = (f: FicheLocale): Version => ({ type: f.type, champs: f.champs, supprimeLe: f.supprimeLe, modifieLe: f.modifieLe ?? '' });

async function lireObjet(b: BaseLocale, id: string): Promise<Objet> {
  if (id === ID_NOM) return { id, nom: (await lireMeta<string>(b, 'nom')) ?? '' };
  const f = await b.fiches.get(id);
  return f ? { id, ...versionDe(f) } : { id, retire: true };
}

const nomsMorceaux = (o: Outils, c: Pick<Colis, 'id' | 'empreinte' | 'morceaux'>) => Promise.all(Array.from({ length: c.morceaux }, (_, i) => o.nommer(`morceau:${c.id}:${c.empreinte}:${i}`)));

/** Envoie les octets d'une pièce, puis rend sa fiche de transport. Une pièce arrivée en partie seulement n'est donc jamais annoncée. */
async function porterPiece(b: BaseLocale, o: Outils, t: Transport, s: Suivi): Promise<Objet> {
  const e = await emballer(b, s.id), ancien = s.base as Colis | undefined;
  if (!e) { if (ancien?.morceaux) await t.retirerMorceaux(await nomsMorceaux(o, ancien)); return { id: s.id, retire: true }; }
  if (ancien?.empreinte !== e.colis.empreinte) {
    const noms = await nomsMorceaux(o, e.colis);
    for (const [i, cle] of noms.entries()) await t.envoyerMorceau(cle, o.chiffrer(cle, e.octets.subarray(i * MORCEAU, (i + 1) * MORCEAU)));
  }
  return e.colis;
}

async function recevoirPiece(b: BaseLocale, o: Outils, t: Transport, s: Suivi) {
  const c = s.base as Colis;
  if (!(await aSaPlace(b, c.id))) return;
  if (await estAttendu(b, c)) {
    const octets = new Uint8Array(c.taille), noms = await nomsMorceaux(o, c);
    for (const [i, cle] of noms.entries()) octets.set(o.dechiffrer(cle, await t.lireMorceau(cle)), i * MORCEAU);
    await deposer(b, c, octets);
  }
  await b.synchro!.where('id').equals(s.id).modify((x) => { if (x.sale === 2) x.sale = 0; });
}

/** Range un élément reçu, réuni avec celui d'ici s'il a changé aussi. */
async function integrer(b: BaseLocale, recu: Objet, rev: number) {
  const { id } = recu, s = await b.synchro!.get(id);
  if (s && s.rev >= rev) return;
  // Un envoi arrivé dont la réponse s'était perdue : rien n'a changé ailleurs.
  if (s?.sale === 1 && s.parti && pareil(s.parti, recu)) return void await b.synchro!.put({ ...s, rev, base: recu, parti: undefined });
  const suite = (sale: Suivi['sale']) => b.synchro!.put({ id, rev, base: recu, sale, marque: (s?.marque ?? 0) + (sale === 1 ? 1 : 0) });
  if (id === ID_NOM) {
    const { nom } = recu as { nom: string }, ici = await lireMeta<string>(b, 'nom'), base = (s?.base as { nom?: string } | undefined)?.nom;
    if (s?.sale === 1 && base === nom && ici !== nom) return void await suite(1);
    await b.meta.put({ cle: 'nom', valeur: nom });
    return void await suite(0);
  }
  if (estPiece(id)) {
    if (!('retire' in recu)) return void await suite(2);
    if (s?.sale === 1 && s.rev === 0) return void await suite(1);
    await retirer(b, id);
    return void await suite(0);
  }
  const f = await b.fiches.get(id), modifiee = s ? s.sale === 1 : !!f;
  if ('retire' in recu) {
    // Effacée ailleurs après trente jours de corbeille, mais reprise ici entre-temps : elle est gardée.
    if (f && modifiee && !f.supprimeLe) return void await suite(1);
    await b.fiches.delete(id);
    return void await suite(0);
  }
  const la = recu as Version;
  if (!TYPES_FICHES.includes(la.type) || !verifierFiche(la.type, la.champs).ok) throw new VersionAncienne('Une fiche vient d’une version plus récente.');
  const ecrire = (v: Version) => b.fiches.put({ id, type: v.type, champs: v.champs, supprimeLe: v.supprimeLe, modifieLe: v.modifieLe, versions: {}, rev: 0, purgee: false });
  // Effacée ici après la corbeille, sans changement ailleurs : elle reste effacée.
  if (!f && modifiee && la.supprimeLe) return void await suite(1);
  if (!f || !modifiee) { await ecrire(la); return void await suite(0); }
  const base = s?.base && !('retire' in (s.base as object)) ? (s.base as Version) : undefined, ici = versionDe(f), { version, desaccords } = reunir(base, ici, la);
  await ecrire(version);
  const conflits: Conflit[] = desaccords.map((d) => ({ id: `${id}:${d.champ ?? ''}`, ficheId: id, type: la.type, champ: d.champ, valeurAppareil: d.ici, valeurServeur: d.la }));
  // Un réglage, une page ouverte ou l'état d'un verset, confirmé à une date, n'est pas à arbitrer : le plus récent suffit.
  if (conflits.length && !SANS_ARBITRAGE.test(la.type)) await b.conflits.bulkPut(conflits);
  await suite(pareil(version.champs, la.champs) && version.supprimeLe === la.supprimeLe ? 0 : 1);
}

/** Envoie ce qui a changé ici, reçoit ce qui a changé ailleurs, jusqu'à être à jour. `avancer` est appelé quand quelque chose est arrivé. */
export async function synchroniserCompte(b: BaseLocale, t: Transport): Promise<void> {
  const c = await lireCleCompte(b);
  if (!c) throw new SansCle();
  const o = await outilsCompte(c), noms = new Map<string, string>(), table = b.synchro!;
  await amorcer(b);
  /** Les fiches passent d'abord : un gros livre ne doit pas les retarder. Une pièce qui n'a pas pu partir n'arrête pas le reste. */
  const laissees = new Set<string>();
  let refus: unknown, vides = 0, premier = true;
  for (;;) {
    const attente = (await table.where('sale').equals(1).primaryKeys()).filter((id) => !laissees.has(id)), fiches = attente.filter((id) => !estPiece(id));
    // Le premier échange ne fait que recevoir : les envois partent ainsi presque toujours de la bonne version.
    const lot = premier ? [] : (await table.bulkGet(fiches.length ? fiches.slice(0, PAR_ENVOI) : attente.slice(0, 1))).filter((s) => s !== undefined);
    const envois: { cle: string; precedente: number; contenu: string }[] = [], partis = new Map<string, { s: Suivi; objet: Objet }>();
    let taille = 0;
    for (const s of lot) {
      let objet: Objet;
      try { objet = estPiece(s.id) ? await porterPiece(b, o, t, s) : await lireObjet(b, s.id); } catch (e) {
        if (!estPleine(e)) throw e;
        refus = e; laissees.add(s.id); continue;
      }
      let cle = noms.get(s.id);
      if (!cle) noms.set(s.id, cle = await o.nommer(s.id));
      const contenu = o.chiffrerObjet(cle, objet);
      if (envois.length && taille + contenu.length > OCTETS_PAR_ENVOI) break;
      taille += contenu.length;
      envois.push({ cle, precedente: s.rev, contenu });
      partis.set(cle, { s, objet });
    }
    await b.transaction('rw', table, async () => { for (const { s, objet } of partis.values()) await table.where('id').equals(s.id).modify((x) => { x.parti = objet; }); });
    const curseur = (await lireMeta<number>(b, 'curseur')) ?? 0, r = await t.echanger({ trousseau: c.id, curseur, envois });
    if (r.reprendre) {
      // Le serveur est revenu en arrière : rien de ce qu'il était censé avoir n'est sûr.
      await b.transaction('rw', table, b.meta, async () => { await table.toCollection().modify((s) => { s.rev = 0; if (s.sale === 0) s.sale = 1; }); await b.meta.put({ cle: 'curseur', valeur: 0 }); });
      if (++vides > 3) throw new Error('Le compte en ligne ne répond pas comme prévu.');
      continue;
    }
    const recus = r.recus.map((x) => ({ rev: x.rev, objet: o.dechiffrerObjet(x.cle, x.contenu) as Objet }));
    await b.transaction('rw', [b.fiches, b.conflits, b.meta, b.livres, b.fichiers, table], async () => {
      for (const a of r.acceptes) {
        const p = partis.get(a.cle)!;
        await table.where('id').equals(p.s.id).modify((s) => { s.rev = a.rev; s.base = p.objet; delete s.parti; if (s.marque === p.s.marque) s.sale = 0; });
      }
      for (const x of recus) await integrer(b, x.objet, x.rev);
      await b.meta.put({ cle: 'curseur', valeur: r.curseur });
    });
    if (r.suite) continue;
    const debut = premier;
    premier = false;
    const reste = (await table.where('sale').equals(1).primaryKeys()).some((id) => !laissees.has(id));
    if (!reste) break;
    // Un envoi refusé vient d'une version que l'appareil n'a pas vue : relire depuis le début la lui donne.
    if (debut || r.acceptes.length || recus.length) vides = 0;
    else if (++vides > 3) throw new Error('Le compte en ligne ne répond pas comme prévu.');
    else if (envois.length) await b.meta.put({ cle: 'curseur', valeur: 0 });
  }
  await b.meta.put({ cle: 'synchroLe', valeur: Date.now() });
  // Les pièces d'un livre attendent le livre : « ouvrage » vient donc en premier.
  const aRecevoir = (await table.where('sale').equals(2).toArray()).sort((x, y) => Number(y.id.startsWith('ouvrage:')) - Number(x.id.startsWith('ouvrage:')));
  for (const s of aRecevoir) try { await recevoirPiece(b, o, t, s); } catch (e) { refus ??= e; }
  if (refus) throw refus;
}
const estPleine = (e: unknown) => (e as { code?: string } | null)?.code === 'plein';

/** La personne choisit la bonne valeur. Celle qui n'est pas gardée disparaît. */
export async function trancher(b: BaseLocale, c: Conflit, garder: 'appareil' | 'serveur', ecrire: (champs: Record<string, unknown>) => Promise<void>) {
  const v = garder === 'appareil' ? c.valeurAppareil : c.valeurServeur, f = await b.fiches.get(c.ficheId);
  if (f) {
    const champs = c.champ ? { [c.champ]: v ?? null } : { ...Object.fromEntries(Object.keys(f.champs).map((k) => [k, null])), ...(v as object) };
    if (Object.entries(champs).some(([k, x]) => !pareil(f.champs[k], x))) await ecrire(champs);
  }
  await b.conflits.delete(c.id);
}
