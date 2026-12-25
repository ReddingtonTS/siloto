import { ID_REGLAGE_JEUNE } from '../partage/jeunes.ts';
import { prevoir, type GroupeRappel, type RappelPrevu } from '../partage/rappels.ts';
import type { Champs, Evenement, RappelJeune, ReglageJeune, Suivi, TypeFiche } from '../partage/types-fiches.ts';
import { dansAndroid } from './android.ts';
import { envoyer, lire } from './api.ts';
import { lireFiches, lireMeta, local, type BaseLocale } from './base-locale.ts';
import { cleDesRappels, fermerRappel, lireCleCompte, outilsCompte } from './compte/trousseau.ts';
import { PROTEGEE } from './mode.ts';
import { dejaMontre, oublierCle, rangerCle, toutOublier } from './rappels-cle.ts';
import { resteOuvert } from './verrou/confiance.ts';

/**
 * Rappels reçus même quand Siloto est fermé. Un site ne peut pas programmer lui-même une notification : c'est donc le serveur qui réveille
 * l'appareil à l'heure dite. Il reçoit d'avance l'heure et un texte chiffré, que seul le service worker de l'appareil peut ouvrir.
 */

/** Choix propres à cet appareil. */
export const VOULUS = 'rappelsFermes', MASQUES = 'rappelsTexteMasque';
/** Le même que dans `rappels-famille.tsx`. */
export const FAMILLE_COUPEE = 'rappelsFamilleCoupes';

export type Possible = 'oui' | 'application' | 'installer' | 'non';
/** Sur iPhone et iPad, il faut d'abord avoir ajouté Siloto à l'écran d'accueil. */
export function possible(): Possible {
  if (!PROTEGEE) return 'non';
  if (dansAndroid()) return 'application';
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'oui';
  return /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'installer' : 'non';
}

interface Etat { signature: string; appareils: number; ici: { adresse: string; sauf: string[] } | null; cles: string[] }
const base64url = (o: ArrayBuffer | null) => (o ? btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '');
const enOctets = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const memes = (a: string[], b: string[]) => a.length === b.length && new Set([...a, ...b]).size === a.length;

const voulus = async (b: BaseLocale) => (await lireMeta<boolean>(b, VOULUS)) === true && possible() === 'oui' && Notification.permission === 'granted';

/** Le texte n'est montré que par un appareil qui reste ouvert : verrouillé, il ne doit rien dire de plus qu'un écran fermé. */
export async function accorderCle(b: BaseLocale) {
  const c = await lireCleCompte(b);
  if (c && (await voulus(b)) && (await resteOuvert(b)) && !(await lireMeta<boolean>(b, MASQUES))) await rangerCle(await cleDesRappels(c));
  else await oublierCle();
}

const outils = async (b: BaseLocale) => { const c = await lireCleCompte(b); return c && { ...(await outilsCompte(c)), cle: await cleDesRappels(c) }; };
type Outils = NonNullable<Awaited<ReturnType<typeof outils>>>;
const nomGroupe = (o: Outils, g: GroupeRappel) => o.nommer(`groupe:${g}`);

async function inscrire(b: BaseLocale, o: Outils, e: Etat) {
  const sw = await navigator.serviceWorker.getRegistration();
  if (!sw?.active) throw new Error('Siloto n’est pas encore prêt.');
  let a = await sw.pushManager.getSubscription();
  // Un abonnement fait pour une autre signature ne recevrait rien.
  if (a && base64url(a.options.applicationServerKey) !== e.signature) { await a.unsubscribe(); a = null; }
  a ??= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: enOctets(e.signature) });
  const sauf = (await lireMeta<boolean>(b, FAMILLE_COUPEE)) ? [await nomGroupe(o, 'famille')] : [];
  if (e.ici?.adresse === a.endpoint && memes(e.ici.sauf, sauf)) return;
  await envoyer('/rappels/abonner', { adresse: a.endpoint, cle: base64url(a.getKey('p256dh')), secret: base64url(a.getKey('auth')), sauf });
}

async function calculer(b: BaseLocale): Promise<RappelPrevu[]> {
  const de = async <T,>(t: TypeFiche) => (await lireFiches(b, t)).filter((f) => !f.supprimee) as unknown as { id: string; champs: T }[];
  const [evenements, suivis, reglages, ponctuels] = await Promise.all([de<Evenement>('evenement'), de<Suivi>('suivi'), de<ReglageJeune>('reglageJeune'), de<RappelJeune>('rappelJeune')]);
  return prevoir({ evenements, suivis, jeune: reglages.find((x) => x.id === ID_REGLAGE_JEUNE)?.champs, ponctuels: ponctuels.map((x) => x.champs) }, new Date());
}
const contenuDe = (r: Pick<RappelPrevu, 'id' | 'texte' | 'adresse'>, etiquette: string): Champs => ({ id: r.id, texte: r.texte.slice(0, 300), adresse: r.adresse, etiquette });

/** Le nom d'un rappel dépend de tout ce qu'il contient : un changement donne un autre rappel, et l'ancien est retiré. */
async function preparer(o: Outils, l: RappelPrevu[]) {
  return Promise.all(l.map(async (r) => {
    const cle = await o.nommer(`rappel:${JSON.stringify([r.id, r.quand, r.texte])}`);
    return { cle, groupe: await nomGroupe(o, r.groupe), quand: r.quand, fermer: () => fermerRappel(o.cle, cle, contenuDe(r, r.groupe === 'jeune' ? 'jeune' : r.id)) };
  }));
}

const REVOIR = 10 * 60_000;
let vu: { etat: string; le: number } | undefined;
/** À appeler une fois l'appareil à jour : un appareil en retard annoncerait des rappels déjà changés ailleurs. */
export async function rapprocherRappels(b: BaseLocale = local): Promise<void> {
  // Le curseur avance à chaque changement, d'ici ou d'ailleurs.
  const etat = `${await lireMeta<number>(b, 'curseur')} ${await resteOuvert(b)}`;
  if (vu && vu.etat === etat && Date.now() - vu.le < REVOIR) return;
  const o = await outils(b);
  if (!o) return;
  let e = await lire<Etat>('/rappels');
  if (await voulus(b)) {
    await accorderCle(b);
    await inscrire(b, o, e);
    e = { ...e, appareils: Math.max(1, e.appareils) };
  } else if (e.ici) {
    // Autorisation retirée dans les réglages de l'appareil, ou choix changé hors ligne.
    await envoyer('/rappels/arreter');
    e = { ...e, appareils: e.appareils - 1 };
  }
  // Aucun appareil du compte n'attend de rappel : le serveur n'a pas à connaître leurs heures.
  if (e.appareils > 0) {
    const l = await preparer(o, await calculer(b));
    if (!memes(l.map((x) => x.cle), e.cles)) await envoyer('/rappels', { rappels: await Promise.all(l.map(async ({ fermer, ...x }) => ({ ...x, contenu: await fermer() }))) });
  }
  vu = { etat, le: Date.now() };
}
export const revoirRappels = async () => { vu = undefined; await rapprocherRappels(); };

/** À appeler depuis un geste de la personne : les navigateurs l'exigent pour demander l'autorisation. */
export async function activerRappels(): Promise<'active' | 'refuse'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'refuse';
  await local.meta.put({ cle: VOULUS, valeur: true });
  try {
    await revoirRappels();
    return 'active';
  } catch (e) {
    await arreterRappels().catch(() => {});
    throw e;
  }
}

/** L'abonnement du navigateur part d'abord : même sans réseau vers Siloto, plus rien n'arrive. */
export async function arreterRappels() {
  await local.meta.put({ cle: VOULUS, valeur: false });
  vu = undefined;
  await toutOublier().catch(() => {});
  if (possible() === 'oui') await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();
  await envoyer('/rappels/arreter');
}

export async function masquerTexte(oui: boolean) {
  await local.meta.put({ cle: MASQUES, valeur: oui });
  await accorderCle(local);
}

/** Part dans une à deux minutes, par le même chemin qu'un vrai rappel : le temps de fermer Siloto. */
export async function essayerRappel() {
  await revoirRappels();
  const o = await outils(local);
  if (!o) throw new Error('Siloto est verrouillé.');
  const id = `essai ${crypto.randomUUID()}`, cle = await o.nommer(id);
  await envoyer('/rappels/essai', { cle, contenu: await fermerRappel(o.cle, cle, contenuDe({ id, texte: 'Rappel d’essai : cet appareil est prévenu même quand Siloto est fermé.', adresse: 'reglages/rappels' }, 'essai')) });
}

const PATIENCE = 3 * 60_000, premiers = new Map<string, number>();
/**
 * Siloto ouvert montre lui-même ses rappels. Quand cet appareil en reçoit aussi du serveur, il laisse trois minutes à celui-ci,
 * puis prend le relais : sans réseau, rien ne se perd, et rien n'arrive deux fois.
 */
export async function aMontrerIci(id: string): Promise<'oui' | 'attendre' | 'deja'> {
  if (!(await voulus(local))) return 'oui';
  if (await dejaMontre(id).catch(() => false)) return 'deja';
  const t = premiers.get(id) ?? Date.now();
  premiers.set(id, t);
  return Date.now() - t >= PATIENCE ? 'oui' : 'attendre';
}
