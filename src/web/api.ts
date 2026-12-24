import { dansAndroid } from './android.ts';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

export class ErreurReseau extends Error {}
export class ErreurServeur extends Error {
  constructor(readonly statut: number, readonly code: string, message: string) {
    super(message);
  }
}

async function appeler(chemin: string, corps?: unknown): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`/api${chemin}`, corps === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  } catch {
    throw new ErreurReseau('Pas de connexion pour le moment.');
  }
  if (!r.ok) {
    const e = (await r.json().catch(() => null)) as { code?: string; message?: string } | null;
    // Sans réponse lisible, c'est l'hébergeur qui répond et non Siloto : même effet qu'une coupure.
    if (!e?.code) throw new ErreurReseau('Siloto ne répond pas pour le moment.');
    throw new ErreurServeur(r.status, e.code, e.message ?? 'Une erreur est survenue.');
  }
  return r;
}

export const lire = async <T,>(chemin: string) => (await appeler(chemin)).json() as Promise<T>;
export const envoyer = async <T,>(chemin: string, corps: unknown = {}) => (await appeler(chemin, corps)).json() as Promise<T>;

export function nomAppareil(ua = navigator.userAgent): string {
  const systeme = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'cet appareil';
  const nav = dansAndroid() ? 'Application' : /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Navigateur';
  return `${nav} sur ${systeme}`;
}

type OptionsCreation = Parameters<typeof startRegistration>[0]['optionsJSON'];
type OptionsLecture = Parameters<typeof startAuthentication>[0]['optionsJSON'];

export async function installer(code: string, nom: string) {
  const optionsJSON = await envoyer<OptionsCreation>('/installation/options', { code, nom });
  return envoyer<{ codes: string[] }>('/installation', { code, nom, appareil: nomAppareil(), reponse: await startRegistration({ optionsJSON }) });
}

export async function connecter() {
  const optionsJSON = await envoyer<OptionsLecture>('/connexion/options');
  await envoyer('/connexion', { appareil: nomAppareil(), reponse: await startAuthentication({ optionsJSON }) });
}

let confirmer: () => Promise<void> = connecter;
/** Dans la version protégée, l'identité se confirme avec le mot de passe. */
export const confirmerAvec = (f?: () => Promise<void>) => { confirmer = f ?? connecter; };
/** Les actions sensibles redemandent de confirmer son identité si la dernière preuve date de plus de dix minutes. */
export async function avecPreuve<T>(faire: () => Promise<T>): Promise<T> {
  try {
    return await faire();
  } catch (e) {
    if (!(e instanceof ErreurServeur) || e.code !== 'preuve_requise') throw e;
    await confirmer();
    return faire();
  }
}

export const ajouterCle = () =>
  avecPreuve(async () => {
    const optionsJSON = await envoyer<OptionsCreation>('/cles/options');
    await envoyer('/cles', { nom: nomAppareil(), reponse: await startRegistration({ optionsJSON }) });
  });

export const exporter = (d: { format: 'json' } | { format: 'csv'; type: string }) =>
  avecPreuve(async () => {
    const blob = await (await appeler('/export', d)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `siloto-${new Date().toLocaleDateString('sv')}.${d.format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  });

export function messageErreur(e: unknown): string {
  if (e instanceof ErreurServeur || e instanceof ErreurReseau) return e.message;
  if (e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError')) return "La demande a été annulée ou a expiré. Vous pouvez réessayer.";
  if (e instanceof Error && e.name === 'InvalidStateError') return "Cet appareil a déjà une clé d'accès pour Siloto.";
  return 'Une erreur est survenue. Réessayez dans un instant.';
}
