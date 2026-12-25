/**
 * Ce que le service worker doit trouver quand Siloto est fermé : la clé qui ouvre le texte des rappels, et les rappels déjà montrés.
 * C'est une base à part, car celle de Siloto est chiffrée et reste fermée. Cette clé n'ouvre que les rappels : elle est tirée de celle du compte,
 * qui ne peut pas en être retrouvée, et le navigateur refuse de la donner. `public/rappels-sw.js` lit les mêmes lignes.
 */
const BASE = 'siloto-rappels', TABLE = 'etat', CLE = 'cle', MONTRES = 'montres';

function agir<T>(mode: IDBTransactionMode, faire: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((oui, non) => {
    const o = indexedDB.open(BASE, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(TABLE);
    o.onerror = () => non(o.error);
    o.onsuccess = () => {
      const b = o.result, t = b.transaction(TABLE, mode), q = faire(t.objectStore(TABLE));
      t.oncomplete = () => { b.close(); oui(q.result); };
      t.onerror = t.onabort = () => { b.close(); non(t.error); };
    };
  });
}

export const rangerCle = (c: CryptoKey) => agir('readwrite', (t) => t.put(c, CLE));
/** Sans la clé, un rappel arrive encore, mais il dit seulement qu'il y en a un. */
export const oublierCle = () => agir('readwrite', (t) => t.delete(CLE));

const lireMontres = async () => ((await agir('readonly', (t) => t.get(MONTRES))) ?? []) as string[];
export const dejaMontre = async (id: string) => (await lireMontres()).includes(id);
export async function noterMontre(id: string) { const l = await lireMontres(); if (!l.includes(id)) await agir('readwrite', (t) => t.put([...l, id].slice(-100), MONTRES)); }
export const toutOublier = () => agir('readwrite', (t) => t.clear());
