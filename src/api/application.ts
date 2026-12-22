import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { asc, desc, isNull } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Contexte } from './base.ts';
import { ErreurApi } from './erreurs.ts';
import * as comptes from './modules/comptes.ts';
import { exporterCsv, exporterJson } from './modules/export.ts';
import { synchroniser } from './modules/synchro.ts';
import { clesAcces, codesSecours, journal, sessions } from './schema.ts';
import { schemaSynchro } from '../partage/protocole.ts';
import { TYPES_FICHES } from '../partage/types-fiches.ts';

type Env = { Variables: { session: comptes.Session } };
const SESSION = '__Host-siloto';
const DEFI = '__Host-siloto-defi';
const cookie = { path: '/', secure: true, httpOnly: true, sameSite: 'Strict' } as const;

const nom = z.string().trim().min(1).max(80);
const reponse = z.looseObject({ id: z.string().max(2000), response: z.looseObject({}) });

async function lire<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) throw new ErreurApi(400, 'demande_invalide', 'La demande est incomplète ou incorrecte.');
  return r.data;
}

/** L'application ne dépend ni du serveur ni de l'hébergeur : elle reçoit sa base et sa configuration. */
export function creerApplication(ctx: Contexte) {
  const app = new Hono<Env>().basePath('/api');

  app.use(bodyLimit({ maxSize: 1_500_000, onError: (c) => c.json({ code: 'trop_volumineux', message: 'Envoi trop volumineux.' }, 413) }));
  app.use(async (c, suite) => {
    // Les cookies stricts bloquent déjà les autres sites ; l'origine est vérifiée en plus.
    if (c.req.method !== 'GET' && c.req.header('origin') !== ctx.config.origine) throw new ErreurApi(403, 'origine', 'Origine refusée.');
    await suite();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });
  app.onError((e, c) => {
    if (e instanceof ErreurApi) return c.json({ code: e.code, message: e.message }, e.statut);
    console.error('Erreur interne', e.name, e.message.split('\n')[0]?.slice(0, 200));
    return c.json({ code: 'interne', message: 'Siloto a rencontré un problème. Réessayez dans un instant.' }, 500);
  });
  app.notFound((c) => c.json({ code: 'introuvable', message: 'Adresse inconnue.' }, 404));

  const session = (c: Context) => comptes.lireSession(ctx, getCookie(c, SESSION));
  const garderSession = (c: Context, jeton: string) => {
    setCookie(c, SESSION, jeton, { ...cookie, maxAge: comptes.DUREE_SESSION / 1000 });
    deleteCookie(c, DEFI, cookie);
  };
  const garderDefi = (c: Context, jeton: string) => setCookie(c, DEFI, jeton, { ...cookie, maxAge: 300 });

  /* ---- Accès public ---- */

  app.get('/etat', async (c) => {
    const [moi, s] = await Promise.all([comptes.lireCompte(ctx.base), session(c)]);
    return c.json({ installe: !!moi, connecte: !!s, nom: s ? moi?.nom : undefined });
  });

  app.post('/installation/options', async (c) => {
    const d = await lire(c, z.object({ code: z.string().max(200), nom }));
    const r = await comptes.optionsInstallation(ctx, d.code, d.nom);
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  app.post('/installation', async (c) => {
    const d = await lire(c, z.object({ code: z.string().max(200), nom, appareil: nom, reponse }));
    const r = await comptes.installer(ctx, { ...d, reponse: d.reponse as unknown as RegistrationResponseJSON, jeton: getCookie(c, DEFI) });
    garderSession(c, r.jeton);
    return c.json({ codes: r.codes });
  });

  app.post('/connexion/options', async (c) => {
    const r = await comptes.optionsConnexion(ctx);
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  app.post('/connexion', async (c) => {
    const d = await lire(c, z.object({ appareil: nom, reponse }));
    const r = await comptes.connecter(ctx, { appareil: d.appareil, reponse: d.reponse as unknown as AuthenticationResponseJSON, jeton: getCookie(c, DEFI), session: await session(c) });
    if (r) garderSession(c, r.jeton);
    return c.json({ ok: true });
  });
  app.post('/secours', async (c) => {
    const d = await lire(c, z.object({ code: z.string().max(100), appareil: nom }));
    garderSession(c, (await comptes.connecterParCode(ctx, d.code, d.appareil)).jeton);
    return c.json({ ok: true });
  });

  /* ---- Tout ce qui suit exige une session ---- */

  app.use(async (c, suite) => {
    const s = await session(c);
    if (!s) throw new ErreurApi(401, 'non_connecte', 'Connectez-vous pour continuer.');
    c.set('session', s);
    await suite();
  });
  const prouver = (c: Context<Env>) => {
    if (!comptes.preuveRecente(ctx, c.get('session'))) throw new ErreurApi(403, 'preuve_requise', 'Confirmez votre identité pour continuer.');
  };

  app.post('/synchro', async (c) => c.json(await synchroniser(ctx, await lire(c, schemaSynchro))));

  app.post('/deconnexion', async (c) => {
    await comptes.fermerSession(ctx, c.get('session').id, 'deconnexion');
    deleteCookie(c, SESSION, cookie);
    return c.json({ ok: true });
  });

  app.get('/securite', async (c) => {
    const [cles, appareils, codes, operations] = await Promise.all([
      ctx.base.select({ id: clesAcces.id, nom: clesAcces.nom, creeLe: clesAcces.creeLe, utiliseeLe: clesAcces.utiliseeLe }).from(clesAcces).orderBy(asc(clesAcces.creeLe)),
      ctx.base.select({ id: sessions.id, appareil: sessions.appareil, creeLe: sessions.creeLe, vueLe: sessions.vueLe }).from(sessions).orderBy(desc(sessions.vueLe)),
      ctx.base.$count(codesSecours, isNull(codesSecours.utiliseLe)),
      ctx.base.select().from(journal).orderBy(desc(journal.le)).limit(30),
    ]);
    return c.json({ cles, codesRestants: codes, journal: operations, appareils: appareils.map((a) => ({ ...a, actuel: a.id === c.get('session').id })) });
  });

  app.post('/cles/options', async (c) => {
    prouver(c);
    const r = await comptes.optionsAjout(ctx);
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  app.post('/cles', async (c) => {
    prouver(c);
    const d = await lire(c, z.object({ nom, reponse }));
    await comptes.ajouterCle(ctx, { nom: d.nom, reponse: d.reponse as unknown as RegistrationResponseJSON, jeton: getCookie(c, DEFI) });
    return c.json({ ok: true });
  });
  app.post('/cles/supprimer', async (c) => {
    prouver(c);
    await comptes.supprimerCle(ctx, (await lire(c, z.object({ id: z.string().max(2000) }))).id);
    return c.json({ ok: true });
  });
  app.post('/codes', async (c) => {
    prouver(c);
    return c.json({ codes: await comptes.nouveauxCodes(ctx) });
  });
  app.post('/appareils/deconnecter', async (c) => {
    await comptes.fermerSession(ctx, (await lire(c, z.object({ id: z.uuid() }))).id, 'appareil.deconnecte');
    return c.json({ ok: true });
  });

  // En POST, pour qu'un simple lien ne puisse pas déclencher un export.
  app.post('/export', async (c) => {
    prouver(c);
    const d = await lire(c, z.discriminatedUnion('format', [z.object({ format: z.literal('json') }), z.object({ format: z.literal('csv'), type: z.enum(TYPES_FICHES) })]));
    if (d.format === 'json') return c.json(await exporterJson(ctx));
    return c.body(await exporterCsv(ctx, d.type), 200, { 'Content-Type': 'text/csv; charset=utf-8' });
  });

  return app;
}
