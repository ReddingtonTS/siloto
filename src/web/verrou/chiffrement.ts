import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import type { DBCore, DBCoreCursor, DBCoreTable, Middleware } from 'dexie';

/**
 * Chiffre chaque ligne de la base de l'appareil. Restent lisibles : l'identifiant d'une ligne, son type quand il sert d'index, et leur nombre.
 *
 * Le chiffrement est fait en JavaScript et non par le navigateur : celui du navigateur répond trop tard, et une transaction
 * d'IndexedDB se referme pendant l'attente.
 */
let cle: Uint8Array | null = null;
export const donnerCle = (c: Uint8Array | null) => { cle = c; };
export const estOuvert = () => cle !== null;
/** Seulement pour rouvrir sans phrase (`rafraichir.ts` et `confiance.ts`). */
export const cleOuverte = () => cle;

/** Ligne qui garde la clé, elle-même chiffrée par la phrase. */
export const LIGNE_VERROU = 'verrou';
/** Ligne d'un appareil qui reste ouvert (`confiance.ts`). */
export const LIGNE_CONFIANCE = 'confiance';
/** Clé du compte, chiffrée comme les données. */
export const LIGNE_CLE_COMPTE = 'cleCompte';
/** Clé de l'appareil, chiffrée par celle du compte (`compte/trousseau.ts`). */
export const LIGNE_VERROU_COMPTE = 'verrouCompte';
/** Lues avant l'ouverture, donc écrites telles quelles. `compteAppareil` est un numéro tiré au hasard. */
const LIBRES: unknown[] = [LIGNE_VERROU, LIGNE_CONFIANCE, LIGNE_VERROU_COMPTE, 'compteAppareil'];

type Ligne = Record<string, unknown>;
interface Chiffree extends Ligne { _c: Uint8Array<ArrayBuffer>[] }
const enc = new TextEncoder(), dec = new TextDecoder(), NONCE = 24;

/** Le cadre lie un contenu à sa place : une ligne ne peut pas être échangée avec une autre. */
const outil = (nonce: Uint8Array, cadre: string) => {
  if (!cle) throw new Error('Siloto est verrouillé.');
  return xchacha20poly1305(cle, nonce, enc.encode(cadre));
};
function fermer(o: Uint8Array, cadre: string): Uint8Array<ArrayBuffer> {
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE)), r = new Uint8Array(NONCE + o.length + 16);
  r.set(nonce);
  outil(nonce, cadre).encrypt(o, r.subarray(NONCE));
  return r;
}
const ouvrir = (o: Uint8Array, cadre: string) => outil(o.subarray(0, NONCE), cadre).decrypt(o.subarray(NONCE)) as Uint8Array<ArrayBuffer>;

/** Les octets d'un livre sont mis à part du reste, pour n'être déchiffrés que si on les lit. */
export function chiffrerLigne(table: string, cleLigne: string, visibles: string[], v: Ligne): Ligne {
  const cadre = `${table}:${String(v[cleLigne])}`, morceaux: Uint8Array[] = [], places: [string, 'a' | 'u'][] = [], reste: Ligne = {};
  for (const [k, x] of Object.entries(v)) {
    if (x instanceof ArrayBuffer) { places.push([k, 'a']); morceaux.push(new Uint8Array(x)); }
    else if (x instanceof Uint8Array) { places.push([k, 'u']); morceaux.push(x); }
    else reste[k] = x;
  }
  const texte = enc.encode(JSON.stringify([reste, places]));
  return { ...Object.fromEntries(visibles.map((k) => [k, v[k]])), _c: [fermer(texte, cadre), ...morceaux.map((m, i) => fermer(m, `${cadre}:${i}`))] };
}

export function dechiffrerLigne(table: string, cleLigne: string, l: Ligne): Ligne {
  if (!Array.isArray(l._c)) throw new Error('Une ligne de la base n’est pas chiffrée.');
  const { _c: c } = l as Chiffree, cadre = `${table}:${String(l[cleLigne])}`;
  const [v, places] = JSON.parse(dec.decode(ouvrir(c[0]!, cadre))) as [Ligne, [string, 'a' | 'u'][]];
  places.forEach(([k, sorte], i) => {
    let lu: ArrayBuffer | Uint8Array | undefined;
    const lire = () => { const o = ouvrir(c[i + 1]!, `${cadre}:${i}`); return sorte === 'u' ? o : o.byteLength === o.buffer.byteLength ? o.buffer : o.slice().buffer; };
    Object.defineProperty(v, k, { enumerable: true, configurable: true, get: () => (lu ??= lire()) });
  });
  return v;
}

function proteger(t: DBCoreTable): DBCoreTable {
  const { primaryKey, indexes } = t.schema, id = String(primaryKey.keyPath);
  const visibles = [id, ...indexes.flatMap((i) => i.keyPath ?? [])];
  const libre = (v: Ligne) => t.name === 'meta' && LIBRES.includes(v[id]);
  const chiffrer = (v: Ligne) => (libre(v) ? v : chiffrerLigne(t.name, id, visibles, v));
  const lire = (v: Ligne | undefined) => (!v || libre(v) ? v : dechiffrerLigne(t.name, id, v));
  return {
    ...t,
    mutate: (q) => t.mutate(q.type === 'add' || q.type === 'put' ? { ...q, values: q.values.map(chiffrer) } : q),
    get: (q) => t.get(q).then(lire),
    getMany: (q) => t.getMany(q).then((r) => r.map(lire)),
    query: (q) => t.query(q).then((r) => (q.values ? { ...r, result: r.result.map(lire) } : r)),
    openCursor: (q) => t.openCursor(q).then((c) => {
      if (!c || !q.values) return c;
      return Object.create(c, {
        key: { get: () => c.key }, primaryKey: { get: () => c.primaryKey }, value: { get: () => lire(c.value as Ligne) },
        continue: { value: (k?: unknown) => c.continue(k) }, continuePrimaryKey: { value: (k: unknown, p: unknown) => c.continuePrimaryKey(k, p) }, advance: { value: (n: number) => c.advance(n) },
      }) as DBCoreCursor;
    }),
  };
}

/** Au plus près d'IndexedDB : tout ce que Dexie fait au-dessus voit les lignes en clair. */
export const chiffrement: Middleware<DBCore> = {
  stack: 'dbcore', name: 'chiffrement', level: -10,
  // `file` ne sert qu'à la version avec comptes.
  create: (base) => ({ ...base, table: (nom) => { const t = base.table(nom); return nom === 'file' ? t : proteger(t); } }),
};
