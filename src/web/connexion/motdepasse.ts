import { envoyer, ErreurServeur, lire, nomAppareil } from '../api.ts';
import type { BaseLocale } from '../base-locale.ts';
import { cleAppareil, deballer, deballerAvecCode, enveloppeDuCode, envelopper, garderCleCompte, lireCleCompte, nouveauCode, nouvelleCle, preuveDuCode, rendLesDonnees, type CleCompte, type Trousseau } from '../compte/trousseau.ts';
import { estOuvert } from '../verrou/chiffrement.ts';
import { retenir } from '../verrou/confiance.ts';
import { rouvrir } from '../verrou/rafraichir.ts';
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

export const creerCompte = async (code: string, motDePasse: string) => void (await envoyer('/motdepasse/installation', { code, preuve: await preuveDe(motDePasse), appareil: nomAppareil() }));
/** Ouvre une session, ou confirme l'identité si une session est déjà ouverte. */
export const entrer = async (motDePasse: string) => void (await envoyer('/motdepasse/connexion', { preuve: await preuveDe(motDePasse), appareil: nomAppareil() }));

const lireTrousseau = async () => (await lire<{ trousseau: Trousseau | null }>('/trousseau')).trousseau;
const estCode = (e: unknown, ...codes: string[]) => e instanceof ErreurServeur && codes.includes(e.code);

/** La clé du compte, ouverte par le mot de passe. Le premier appareil la crée ; celle qu'il avait déjà est reprise. */
async function cleDuCompte(motDePasse: string, dejaLa: CleCompte | null): Promise<CleCompte> {
  const t = await lireTrousseau();
  if (t) return deballer(t, motDePasse);
  const c = dejaLa ?? nouvelleCle();
  try { await envoyer('/trousseau', await envelopper(c, motDePasse)); } catch (e) {
    if (!estCode(e, 'trousseau_existe')) throw e;
    return deballer((await lireTrousseau())!, motDePasse);
  }
  return c;
}

/**
 * Relie l'appareil au compte avec un seul mot de passe : la session est déjà ouverte, il reste à ouvrir les données.
 * « ancien » : celles d'ici datent d'avant le compte partagé et gardent un autre mot de passe. « autre » : elles sont à l'autre compte, et rien n'est touché.
 */
export async function ouvrirAppareil(b: BaseLocale, motDePasse: string): Promise<'ouvert' | 'ancien' | 'autre'> {
  const { compte } = await lireEtat(), lie = await compteLie(b);
  if (compte && lie && compte !== lie) return 'autre';
  if (!(await aUnVerrou(b))) await creerVerrou(b, motDePasse);
  else try { await ouvrirVerrou(b, motDePasse); } catch (e) {
    if (!(e instanceof ErreurVerrou)) throw e;
    // Le mot de passe a été changé sur un autre appareil : la clé du compte ouvre aussi celui-ci.
    const t = await lireTrousseau();
    if (!(await ouvrirParCompte(b, t && (await deballer(t, motDePasse))))) return 'ancien';
    await remplacerPhrase(b, motDePasse);
  }
  await relier(b, motDePasse, compte);
  return 'ouvert';
}
async function ouvrirParCompte(b: BaseLocale, c: CleCompte | null): Promise<boolean> {
  const cle = c && (await cleAppareil(b, c));
  return !!cle && rouvrir(b, cle);
}
/** À appeler avec l'appareil ouvert et une session ouverte. */
async function relier(b: BaseLocale, motDePasse: string, compte?: string) {
  await garderCleCompte(b, await cleDuCompte(motDePasse, await lireCleCompte(b)));
  if (compte) await lierCompte(b, compte);
  await retenir(b);
}
/** L'appareil est ouvert, mais pas encore relié au compte partagé : une seule saisie, puis plus jamais. */
export async function relierOuvert(b: BaseLocale, motDePasse: string) {
  await entrer(motDePasse);
  if (!estOuvert()) return void (await ouvrirAppareil(b, motDePasse));
  await remplacerPhrase(b, motDePasse);
  await relier(b, motDePasse, (await lireEtat()).compte);
}
/** L'ancienne phrase sert une dernière fois. Aucune donnée n'est réécrite : seule la clé change d'enveloppe. */
export async function reprendreAvecAncien(b: BaseLocale, ancien: string, motDePasse: string) {
  await ouvrirVerrou(b, ancien);
  await remplacerPhrase(b, motDePasse);
  await relier(b, motDePasse, (await lireEtat()).compte);
}

/** Un appareil verrouillé s'ouvre avec son mot de passe, ou avec celui du compte si le réseau permet de le vérifier. « ancien » : voir `ouvrirAppareil`. */
export async function deverrouiller(b: BaseLocale, motDePasse: string, autre: boolean): Promise<'ouvert' | 'ancien'> {
  try { await ouvrirVerrou(b, motDePasse); if (!autre) await retenir(b); return 'ouvert'; } catch (e) {
    if (!(e instanceof ErreurVerrou) || autre) throw e;
    try { await entrer(motDePasse); } catch { throw e; }
    const r = await ouvrirAppareil(b, motDePasse);
    if (r === 'autre') throw e;
    return r;
  }
}

/** Nouveau mot de passe pour le compte. L'appareil est ouvert, ou encore sans données. */
export async function poserMotDePasse(b: BaseLocale, nouveau: string, actuel?: string) {
  if (actuel !== undefined) await entrer(actuel);
  const { compte } = await lireEtat(), t = await lireTrousseau();
  let c = await lireCleCompte(b).catch(() => null);
  if (t && c?.id !== t.id) {
    if (actuel === undefined) throw new CleManquante();
    c = await deballer(t, actuel);
  }
  await changer(b, nouveau, c ?? nouvelleCle(), false, compte);
}
/** Ni cet appareil ni un code récent n'ouvre les données en ligne. */
export class CleManquante extends Error {}

async function changer(b: BaseLocale, nouveau: string, c: CleCompte, recommencer: boolean, compte?: string) {
  await envoyer('/motdepasse', { preuve: await preuveDe(nouveau), trousseau: await envelopper(c, nouveau), recommencer });
  if (!estOuvert() && (await aUnVerrou(b)) && !(await ouvrirParCompte(b, c))) return;
  await ((await aUnVerrou(b)) ? remplacerPhrase : creerVerrou)(b, nouveau);
  await garderCleCompte(b, c);
  if (compte) await lierCompte(b, compte);
  await retenir(b);
}

/** Un code de secours ouvre la session et, s'il est récent, rend aussi la clé des données. `null` : un code d'avant, qui n'ouvre que la connexion. */
export async function entrerAvecCode(code: string): Promise<CleCompte | null> {
  if (!rendLesDonnees(code)) { await envoyer('/secours', { code, appareil: nomAppareil() }); return null; }
  const { enveloppe } = await envoyer<{ enveloppe: string | null }>('/secours', { preuve: await preuveDuCode(code), appareil: nomAppareil() }), t = await lireTrousseau();
  return t && enveloppe ? deballerAvecCode({ id: t.id, enveloppe }, code) : null;
}
/** Après un code de secours. Sans la clé, il faut accepter de repartir des seules données des appareils. */
export async function choisirApresCode(b: BaseLocale, nouveau: string, c: CleCompte | null, recommencer: boolean) {
  const { compte } = await lireEtat(), t = await lireTrousseau();
  if (t && !c && !recommencer) throw new CleManquante();
  await changer(b, nouveau, c ?? nouvelleCle(), !!t && !c, compte);
}

/** Dix nouveaux codes, créés ici. Le serveur n'en reçoit que des preuves. */
export async function renouvelerCodes(b: BaseLocale): Promise<string[]> {
  const c = await lireCleCompte(b);
  if (!c) throw new Error('Cet appareil n’est pas relié au compte.');
  const codes = Array.from({ length: 10 }, nouveauCode);
  await envoyer('/codes', { codes: await Promise.all(codes.map(async (x) => ({ preuve: await preuveDuCode(x), enveloppe: await enveloppeDuCode(c, x) }))) });
  return codes;
}
export const estPreuveRequise = (e: unknown) => e instanceof ErreurServeur && e.code === 'preuve_requise';
