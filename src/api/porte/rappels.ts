import { ErreurApi } from '../erreurs.ts';
import type { Porte, Session } from './acces.ts';
import { adresseAcceptee, chiffrerPour, nouvelleSignature, signerEnvoi, type Abonnement, type Signature } from './pousser.ts';

/** Prévient les appareils à l'heure dite. La porte connaît l'heure d'un rappel, jamais son texte : elle transmet ce que l'appareil a chiffré. */

export const RAPPELS_MAX = 200;
/** Trois mois : au-delà, l'heure d'un rappel n'a pas à être connue d'avance. */
const HORIZON = 92 * 86_400_000;
/** Un appareil éteint reçoit le rappel s'il se rallume dans les quatre heures. Plus tard, il ne sert plus à rien. */
const UTILE = 4 * 3600;
/** Par minute. L'hébergement gratuit limite le calcul et les envois de chaque passage ; le reste part la minute suivante. */
const PAR_PASSAGE = 4, APPAREILS = 8;
/** Un rappel d'essai n'est pas dans la liste de l'appareil : il ne doit pas être effacé par elle. */
export const ESSAI = 'essai';

export interface Rappel { cle: string; groupe: string; quand: number; contenu: string }
type Envoyer = (adresse: string, options: RequestInit) => Promise<Response>;

const r = (p: Porte, sql: string, ...v: unknown[]) => p.base.prepare(sql).bind(...v);
const le = (p: Porte) => p.maintenant().getTime();

async function lireSignature(p: Porte): Promise<Signature> {
  const lire = () => r(p, 'SELECT publique, privee FROM signature WHERE id = 1').first<Signature>(), connue = await lire();
  if (connue) return connue;
  const s = await nouvelleSignature();
  // Deux premières demandes en même temps : une seule signature est gardée, et c'est elle qui est rendue.
  await r(p, 'INSERT INTO signature (id, publique, privee) VALUES (1, ?, ?) ON CONFLICT DO NOTHING', s.publique, s.privee).run();
  return (await lire())!;
}

/** Ce que l'appareil doit savoir : s'il est abonné, si un appareil du compte l'est, et les rappels déjà connus. */
export async function etat(p: Porte, s: Session) {
  const [signature, abonnements, rappels] = await Promise.all([
    lireSignature(p), r(p, 'SELECT session, adresse, sauf FROM abonnements WHERE compte = ?', s.compte).all<{ session: string; adresse: string; sauf: string }>(),
    r(p, 'SELECT cle FROM rappels WHERE compte = ? AND quand > ? AND groupe <> ?', s.compte, le(p), ESSAI).all<{ cle: string }>(),
  ]);
  const ici = abonnements.results.find((a) => a.session === s.id);
  return { signature: signature.publique, appareils: abonnements.results.length, ici: ici ? { adresse: ici.adresse, sauf: JSON.parse(ici.sauf) as string[] } : null, cles: rappels.results.map((x) => x.cle) };
}

export async function abonner(p: Porte, s: Session, a: Abonnement & { sauf: string[] }) {
  if (!adresseAcceptee(a.adresse)) throw new ErreurApi(400, 'service_inconnu', "Le service de notification de ce navigateur n'est pas reconnu.");
  await p.base.batch([
    r(p, 'DELETE FROM abonnements WHERE session = ? OR adresse = ?', s.id, a.adresse),
    r(p, 'INSERT INTO abonnements (session, compte, adresse, cle, secret, sauf) VALUES (?, ?, ?, ?, ?, ?)', s.id, s.compte, a.adresse, a.cle, a.secret, JSON.stringify(a.sauf)),
  ]);
}

const SANS_APPAREIL = 'NOT EXISTS (SELECT 1 FROM abonnements WHERE abonnements.compte = rappels.compte)';
/** Le dernier appareil parti, les heures des rappels ne servent plus à rien ici. */
export const oublierInutiles = (p: Porte) => r(p, `DELETE FROM rappels WHERE ${SANS_APPAREIL}`);
export const desabonner = (p: Porte, s: Session) => p.base.batch([r(p, 'DELETE FROM abonnements WHERE session = ?', s.id), oublierInutiles(p)]);

/** Remplace les rappels à venir. Ceux dont l'heure est arrivée ne sont plus touchés : ils sont en train de partir, ou partis. */
export async function prevoir(p: Porte, s: Session, liste: Rappel[]) {
  const t = le(p), json = JSON.stringify(liste);
  await p.base.batch([
    r(p, "DELETE FROM rappels WHERE compte = ?1 AND quand > ?2 AND groupe <> ?3 AND cle NOT IN (SELECT json_extract(value, '$.cle') FROM json_each(?4))", s.compte, t, ESSAI, json),
    r(p, `INSERT INTO rappels (compte, cle, groupe, quand, contenu)
      SELECT ?1, json_extract(value, '$.cle'), json_extract(value, '$.groupe'), json_extract(value, '$.quand'), json_extract(value, '$.contenu') FROM json_each(?2)
      WHERE json_extract(value, '$.quand') > ?3 AND json_extract(value, '$.quand') <= ?4 AND EXISTS (SELECT 1 FROM abonnements WHERE compte = ?1)
      ON CONFLICT DO NOTHING`, s.compte, json, t, t + HORIZON),
  ]);
}

/** Un seul essai à la fois. Il suit le même chemin qu'un vrai rappel, avec le temps de fermer Siloto. */
export const essayer = (p: Porte, s: Session, e: { cle: string; contenu: string }) => p.base.batch([
  r(p, 'DELETE FROM rappels WHERE compte = ? AND groupe = ?', s.compte, ESSAI),
  r(p, 'INSERT INTO rappels (compte, cle, groupe, quand, contenu) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM abonnements WHERE compte = ?1)', s.compte, e.cle, ESSAI, le(p) + 45_000, e.contenu),
]);

/** Chaque minute. Un rappel est effacé avant de partir : une panne peut en faire manquer un, jamais le répéter sans fin. */
export async function envoyerRappels(p: Porte, envoyer: Envoyer = fetch): Promise<number> {
  const t = le(p);
  const { results: dus } = await r(p, 'DELETE FROM rappels WHERE rowid IN (SELECT rowid FROM rappels WHERE quand <= ? ORDER BY quand LIMIT ?) RETURNING compte, cle, groupe, quand, contenu', t, PAR_PASSAGE).all<Rappel & { compte: number }>();
  const utiles = dus.filter((x) => x.quand > t - UTILE * 1000);
  if (!utiles.length) return 0;
  const signature = await lireSignature(p), { results: appareils } = await r(p, 'SELECT a.session, a.compte, a.adresse, a.cle, a.secret, a.sauf FROM abonnements a JOIN sessions s ON s.id = a.session WHERE s.expireLe > ? ORDER BY s.vueLe DESC LIMIT ?', t, 2 * APPAREILS).all<Abonnement & { session: string; compte: number; sauf: string }>();
  const perdus = new Set<string>(), entetes = new Map<string, Promise<string>>();
  let partis = 0;
  await Promise.all(utiles.flatMap((x) => appareils.filter((a) => a.compte === x.compte && !(JSON.parse(a.sauf) as string[]).includes(x.groupe)).slice(0, APPAREILS).map(async (a) => {
    try {
      const service = new URL(a.adresse).origin;
      if (!entetes.has(service)) entetes.set(service, signerEnvoi(signature, a.adresse, p.config.origine, t));
      const corps = await chiffrerPour(a, JSON.stringify({ cle: x.cle, contenu: x.contenu }));
      const rep = await envoyer(a.adresse, { method: 'POST', redirect: 'manual', headers: { Authorization: await entetes.get(service)!, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(UTILE), Urgency: 'high' }, body: corps });
      if (rep.status === 404 || rep.status === 410) perdus.add(a.session);
      else if (rep.ok) partis++;
      // Jamais l'adresse de l'appareil dans un journal : seulement la réponse du service.
      else console.error('Rappel refusé', new URL(a.adresse).hostname, rep.status);
      await rep.body?.cancel();
    } catch (e) {
      console.error('Rappel non envoyé', e instanceof Error ? e.name : '');
    }
  })));
  // Notifications coupées ou application désinstallée : le service ne connaît plus cet appareil.
  if (perdus.size) await r(p, 'DELETE FROM abonnements WHERE session IN (SELECT value FROM json_each(?))', JSON.stringify([...perdus])).run();
  return partis;
}
