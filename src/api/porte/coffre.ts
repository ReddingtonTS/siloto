import { ErreurApi } from '../erreurs.ts';
import type { Porte } from './acces.ts';

/** Ce qui est gardé en ligne pour un compte : des textes chiffrés par l'appareil. Rien ici ne permet de les lire. */

/** Au plus par échange. L'appareil recommence tant qu'il en reste. */
export const OBJETS_PAR_ECHANGE = 200;
/** Place des livres et des documents d'un compte. La base gratuite contient 500 Mo, pour deux comptes. */
export const PLACE_MORCEAUX = 200_000_000;

export interface Envoi { cle: string; precedente: number; contenu: string }
export interface Objet { cle: string; rev: number; contenu: string }
export interface Echange { trousseau: string; curseur: number; envois: Envoi[] }

const r = (p: Porte, sql: string, ...v: unknown[]) => p.base.prepare(sql).bind(...v);

export const lireTrousseau = (p: Porte, compte: number) => r(p, 'SELECT id, enveloppe FROM trousseaux WHERE compte = ?', compte).first<{ id: string; enveloppe: string }>();

/** Le premier appareil crée la clé du compte. Si un autre l'a fait juste avant, la sienne est gardée et celle-ci refusée. */
export async function creerTrousseau(p: Porte, compte: number, t: { id: string; enveloppe: string }) {
  const cree = await r(p, 'INSERT INTO trousseaux (compte, id, enveloppe, modifieLe) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id', compte, t.id, t.enveloppe, p.maintenant().getTime()).first();
  if (!cree) throw new ErreurApi(409, 'trousseau_existe', 'Ce compte a déjà sa clé.');
}

/**
 * Nouvelle enveloppe de la même clé, pour un changement de mot de passe. `recommencer` met une autre clé à la place :
 * ce qui était en ligne devient illisible, donc est effacé. Les données des appareils ne bougent pas.
 */
export function remplacerTrousseau(p: Porte, compte: number, t: { id: string; enveloppe: string }, recommencer: boolean) {
  const poser = r(p, `INSERT INTO trousseaux (compte, id, enveloppe, modifieLe) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (compte) DO UPDATE SET id = ?2, enveloppe = ?3, modifieLe = ?4, rev = CASE WHEN id = ?2 THEN rev ELSE 0 END`, compte, t.id, t.enveloppe, p.maintenant().getTime());
  return recommencer ? [r(p, 'DELETE FROM objets WHERE compte = ?', compte), r(p, 'DELETE FROM morceaux WHERE compte = ?', compte), r(p, 'DELETE FROM rappels WHERE compte = ?', compte), r(p, 'UPDATE codes SET enveloppe = NULL WHERE compte = ?', compte), poser] : [poser];
}

/**
 * Rend ce qui a changé depuis `curseur`, puis écrit les envois, en une seule transaction. Un envoi parti d'une version dépassée n'est pas écrit :
 * l'appareil reçoit la version récente, réunit les deux, puis recommence.
 */
export async function echanger(p: Porte, compte: number, e: Echange) {
  const n = e.envois.length, connu = 'EXISTS (SELECT 1 FROM trousseaux WHERE compte = ?1 AND id = ?2)';
  const [t, recus, , ecrits] = (await p.base.batch<never>([
    r(p, 'SELECT id, rev FROM trousseaux WHERE compte = ?', compte),
    r(p, 'SELECT cle, rev, contenu FROM objets WHERE compte = ? AND rev > ? ORDER BY rev LIMIT ?', compte, e.curseur, OBJETS_PAR_ECHANGE + 1),
    r(p, 'UPDATE trousseaux SET rev = rev + ?3 WHERE compte = ?1 AND id = ?2', compte, e.trousseau, n),
    r(p, `INSERT INTO objets (compte, cle, rev, precedente, contenu)
      SELECT ?1, json_extract(j.value, '$.cle'), (SELECT rev FROM trousseaux WHERE compte = ?1) - ?4 + j.key + 1, json_extract(j.value, '$.precedente'), json_extract(j.value, '$.contenu') FROM json_each(?3) AS j WHERE ${connu}
      ON CONFLICT (compte, cle) DO UPDATE SET rev = excluded.rev, precedente = excluded.precedente, contenu = excluded.contenu WHERE objets.rev = excluded.precedente
      RETURNING cle, rev`, compte, e.trousseau, JSON.stringify(e.envois), n),
  ])) as unknown as [{ results: { id: string; rev: number }[] }, { results: Objet[] }, unknown, { results: { cle: string; rev: number }[] }];
  const avant = t.results[0];
  if (avant?.id !== e.trousseau) throw new ErreurApi(409, 'autre_trousseau', 'La clé de ce compte a changé.');
  // Un appareil en avance sur le serveur : celui-ci est reparti d'un état antérieur. L'appareil renverra tout ce qu'il a.
  if (e.curseur > avant.rev) return { reprendre: true, curseur: 0, suite: true, recus: [], acceptes: ecrits.results };
  const page = recus.results.slice(0, OBJETS_PAR_ECHANGE), suite = recus.results.length > OBJETS_PAR_ECHANGE;
  // Rien d'autre n'a été écrit : les envois de cet appareil sont alors les seules nouveautés, inutile de les lui rendre.
  return { reprendre: false, curseur: suite ? page.at(-1)!.rev : page.length ? avant.rev : avant.rev + n, suite, recus: page, acceptes: ecrits.results };
}

export async function garderMorceau(p: Porte, compte: number, m: { cle: string; contenu: string }) {
  const { total } = (await r(p, 'SELECT coalesce(sum(taille), 0) AS total FROM morceaux WHERE compte = ? AND cle <> ?', compte, m.cle).first<{ total: number }>())!;
  if (total + m.contenu.length > PLACE_MORCEAUX) throw new ErreurApi(409, 'plein', "Il n'y a plus assez de place dans votre compte pour ce livre ou ce document. Il reste sur cet appareil.");
  await r(p, 'INSERT OR REPLACE INTO morceaux (compte, cle, taille, contenu) VALUES (?, ?, ?, ?)', compte, m.cle, m.contenu.length, m.contenu).run();
}
export async function lireMorceau(p: Porte, compte: number, cle: string) {
  const m = await r(p, 'SELECT contenu FROM morceaux WHERE compte = ? AND cle = ?', compte, cle).first<{ contenu: string }>();
  if (!m) throw new ErreurApi(404, 'introuvable', "Ce fichier n'est pas encore dans votre compte.");
  return m.contenu;
}
export const retirerMorceaux = (p: Porte, compte: number, cles: string[]) => r(p, 'DELETE FROM morceaux WHERE compte = ?1 AND cle IN (SELECT value FROM json_each(?2))', compte, JSON.stringify(cles)).run();
