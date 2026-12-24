import { envoyer, ErreurServeur, lire, nomAppareil } from '../api.ts';
import type { BaseLocale } from '../base-locale.ts';
import { retenir } from '../verrou/confiance.ts';
import { compteLie, creerVerrou, ErreurVerrou, lierCompte, LONGUEUR_MIN, ouvrirVerrou, remplacerPhrase, aUnVerrou } from '../verrou/verrou.ts';

export interface Etat { installe: boolean; connecte: boolean; compte?: string; sel: string | null; motDePasse?: boolean }
export const lireEtat = () => lire<Etat>('/etat');

/**
 * Le mot de passe ne quitte jamais l'appareil. Le serveur reçoit une clé qui en est tirée, avec le sel public du site.
 * La clé qui protège les données de l'appareil est tirée à part, avec un sel propre à l'appareil : l'une ne donne pas l'autre.
 */
export async function preuveDe(motDePasse: string, sel?: string | null): Promise<string> {
  const s = sel ?? (await lireEtat()).sel;
  if (!s) throw new Error('Le serveur n’a pas donné son sel.');
  const enc = new TextEncoder(), brute = await crypto.subtle.importKey('raw', enc.encode(motDePasse.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const o = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`siloto-connexion:${s}`), iterations: 600_000 }, brute, 256));
  return btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const DEUX = 'Les deux mots de passe sont différents.';
/** Le motif d'un refus, ou rien. */
export const refus = (nouveau: string, encore: string) => (nouveau.length < LONGUEUR_MIN ? `Le mot de passe doit contenir au moins ${LONGUEUR_MIN} caractères.` : nouveau !== encore ? DEUX : '');

export async function creerCompte(code: string, motDePasse: string) {
  return (await envoyer<{ codes: string[] }>('/motdepasse/installation', { code, preuve: await preuveDe(motDePasse), appareil: nomAppareil() })).codes;
}
/** Ouvre une session, ou confirme l'identité si une session est déjà ouverte. */
export const entrer = async (motDePasse: string) => void (await envoyer('/motdepasse/connexion', { preuve: await preuveDe(motDePasse), appareil: nomAppareil() }));

/**
 * Le même mot de passe ouvre les données de l'appareil. « ancien » : elles sont encore protégées par un mot de passe ou une phrase d'avant.
 * « autre » : elles appartiennent à l'autre compte, et rien n'est touché.
 */
export async function ouvrirAppareil(b: BaseLocale, motDePasse: string): Promise<'ouvert' | 'ancien' | 'autre'> {
  const { compte } = await lireEtat(), lie = await compteLie(b);
  if (compte && lie && compte !== lie) return 'autre';
  if (!(await aUnVerrou(b))) await creerVerrou(b, motDePasse);
  else try { await ouvrirVerrou(b, motDePasse); } catch (e) { if (e instanceof ErreurVerrou) return 'ancien'; throw e; }
  if (compte) await lierCompte(b, compte);
  await retenir(b);
  return 'ouvert';
}
/** L'ancienne phrase sert une dernière fois. Aucune donnée n'est réécrite : seule la clé change d'enveloppe. */
export async function reprendreAvecAncien(b: BaseLocale, ancien: string, motDePasse: string) {
  await ouvrirVerrou(b, ancien);
  await remplacerPhrase(b, motDePasse);
  const { compte } = await lireEtat();
  if (compte) await lierCompte(b, compte);
  await retenir(b);
}

/** Nouveau mot de passe pour le compte et pour cet appareil, déjà ouvert ou encore sans données. */
export async function poserMotDePasse(b: BaseLocale, nouveau: string, actuel?: string) {
  if (actuel !== undefined) await entrer(actuel);
  await envoyer('/motdepasse', { preuve: await preuveDe(nouveau) });
  await ((await aUnVerrou(b)) ? remplacerPhrase : creerVerrou)(b, nouveau);
  await retenir(b);
}
export const estPreuveRequise = (e: unknown) => e instanceof ErreurServeur && e.code === 'preuve_requise';
