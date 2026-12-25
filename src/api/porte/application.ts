import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { lireSigne, signer } from '../crypto.ts';
import { ErreurApi } from '../erreurs.ts';
import { optionsConnexion } from '../modules/webauthn.ts';
import * as acces from './acces.ts';
import * as coffre from './coffre.ts';
import * as rappels from './rappels.ts';

/** Les fichiers de l'application, tels que l'hébergeur les range. */
export type Fichiers = (r: Request) => Promise<Response>;
type Env = { Variables: { session: acces.Session } };

const SESSION = '__Host-siloto', DEFI = '__Host-siloto-defi', PASSE = '__Host-siloto-passe';
const cookie = { path: '/', secure: true, httpOnly: true, sameSite: 'Strict' } as const;
/** Une ouverture demande beaucoup de fichiers : pendant dix minutes, un laissez-passer signé évite de relire la base pour chacun. */
const DUREE_PASSE = 10 * 60_000;

/** Seulement la page de connexion, et ce que l'appareil demande sans cookie pour installer l'icône. Tout le reste exige une session. */
export const estPublic = (chemin: string) => /^\/connexion\/(assets\/[\w-]+(\.[\w-]+)+)?$/.test(chemin) || /^\/(manifest\.webmanifest|icone(-\d+)?\.(png|svg))$/.test(chemin);

const nom = z.string().trim().min(1).max(80);
/** 32 octets tirés du mot de passe par l'appareil. Un mot de passe envoyé tel quel serait refusé. */
const preuve = z.string().regex(/^[\w-]{43}$/);
/** Un texte chiffré par l'appareil : la porte n'en vérifie que la forme. */
const chiffre = (max: number) => z.string().regex(/^[A-Za-z0-9+/=]+$/).max(max);
const trousseau = z.strictObject({ id: z.uuid(), enveloppe: chiffre(2_000) });
const cleOpaque = z.string().regex(/^[\w-]{22}$/), rev = z.number().int().min(0);
const echange = z.strictObject({ trousseau: z.uuid(), curseur: rev, envois: z.array(z.strictObject({ cle: cleOpaque, precedente: rev, contenu: chiffre(1_000_000) })).max(coffre.OBJETS_PAR_ECHANGE) });
/** Les données chiffrées sont bien plus lourdes que les demandes de connexion. */
const LOURDS = /^\/api\/(synchro|morceaux|rappels)$/;
const groupe = cleOpaque, rappel = z.strictObject({ cle: cleOpaque, groupe, quand: z.number().int().min(0), contenu: chiffre(3_000) });
const abonnement = z.strictObject({ adresse: z.url().max(1_000), cle: z.string().regex(/^[\w-]{87}$/), secret: z.string().regex(/^[\w-]{22}$/), sauf: z.array(groupe).max(5) });
const reponse = z.looseObject({ id: z.string().max(2000), response: z.looseObject({}) });

async function lire<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) throw new ErreurApi(400, 'demande_invalide', 'La demande est incomplète ou incorrecte.');
  return r.data;
}

/** La porte de Siloto : elle reconnaît la personne, remet les fichiers de l'application et garde ses données chiffrées. Elle ne peut pas les lire. */
export function creerPorte(p: acces.Porte, fichiers: Fichiers) {
  const app = new Hono<Env>();
  const session = (c: Context) => acces.lireSession(p, getCookie(c, SESSION));
  const garderSession = (c: Context, jeton: string) => {
    setCookie(c, SESSION, jeton, { ...cookie, maxAge: acces.DUREE_SESSION / 1000 });
    deleteCookie(c, DEFI, cookie);
  };
  const adresse = (c: Context) => c.req.header('cf-connecting-ip') ?? 'inconnue';
  const garderDefi = (c: Context, jeton: string) => setCookie(c, DEFI, jeton, { ...cookie, maxAge: 300 });

  app.onError((e, c) => {
    if (e instanceof ErreurApi) return c.json({ code: e.code, message: e.message }, e.statut);
    console.error('Erreur interne', e.name, e.message.split('\n')[0]?.slice(0, 200));
    return c.json({ code: 'interne', message: 'Siloto a rencontré un problème. Réessayez dans un instant.' }, 500);
  });

  /* ---- Accès public ---- */

  const api = new Hono<Env>();
  const limite = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => c.json({ code: 'trop_volumineux', message: 'Envoi trop volumineux.' }, 413) });
  const legers = limite(100_000), lourds = limite(1_600_000);
  api.use((c, suite) => (LOURDS.test(c.req.path) ? lourds : legers)(c, suite));
  api.use(async (c, suite) => {
    // Les cookies stricts bloquent déjà les autres sites ; l'origine est vérifiée en plus.
    if (c.req.method !== 'GET' && c.req.header('origin') !== p.config.origine) throw new ErreurApi(403, 'origine', 'Origine refusée.');
    await suite();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });

  api.get('/etat', async (c) => {
    const [installe, sel, s] = await Promise.all([acces.estInstalle(p), acces.lireSel(p), session(c)]), moi = s && (await acces.lireCompte(p, s.compte));
    // Demandé à chaque ouverture : le cookie repart alors pour 90 jours, comme la session. Sans cela, le navigateur l'effacerait 90 jours après la connexion.
    if (s) setCookie(c, SESSION, getCookie(c, SESSION)!, { ...cookie, maxAge: acces.DUREE_SESSION / 1000 });
    return c.json({ installe, connecte: !!s, compte: moi?.identifiant, sel, motDePasse: s ? await acces.aMotDePasse(p, s.compte) : undefined });
  });
  api.post('/installation/options', async (c) => {
    const d = await lire(c, z.strictObject({ code: z.string().max(200) }));
    const r = await acces.limiter(p, adresse(c), () => acces.optionsInstallation(p, d.code));
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  api.post('/installation', async (c) => {
    const d = await lire(c, z.strictObject({ code: z.string().max(200), appareil: nom, reponse }));
    const r = await acces.limiter(p, adresse(c), () => acces.installer(p, { ...d, reponse: d.reponse as unknown as RegistrationResponseJSON, jeton: getCookie(c, DEFI) }));
    garderSession(c, r.jeton);
    return c.json({ codes: r.codes });
  });
  api.post('/motdepasse/installation', async (c) => {
    const d = await lire(c, z.strictObject({ code: z.string().max(200), appareil: nom, preuve }));
    garderSession(c, await acces.limiter(p, adresse(c), () => acces.installerParMotDePasse(p, d)));
    return c.json({ ok: true });
  });
  api.post('/motdepasse/connexion', async (c) => {
    const d = await lire(c, z.strictObject({ appareil: nom, preuve })), ouverte = await session(c);
    const jeton = await acces.limiter(p, adresse(c), () => acces.connecterParMotDePasse(p, { ...d, session: ouverte }));
    if (jeton) garderSession(c, jeton);
    return c.json({ ok: true });
  });
  api.post('/connexion/options', async (c) => {
    const r = await optionsConnexion(p);
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  api.post('/connexion', async (c) => {
    const d = await lire(c, z.object({ appareil: nom, reponse }));
    const ouverte = await session(c);
    const jeton = await acces.limiter(p, adresse(c), () => acces.connecter(p, { appareil: d.appareil, reponse: d.reponse as unknown as AuthenticationResponseJSON, jeton: getCookie(c, DEFI), session: ouverte }));
    if (jeton) garderSession(c, jeton);
    return c.json({ ok: true });
  });
  api.post('/secours', async (c) => {
    const d = await lire(c, z.union([z.strictObject({ preuve, appareil: nom }), z.strictObject({ code: z.string().max(100), appareil: nom })]));
    const r = await acces.limiter(p, adresse(c), () => acces.connecterParCode(p, d, d.appareil));
    garderSession(c, r.jeton);
    return c.json({ enveloppe: r.enveloppe });
  });

  /* ---- Tout ce qui suit exige une session ---- */

  api.use(async (c, suite) => {
    const s = await session(c);
    if (!s) throw new ErreurApi(401, 'non_connecte', 'Connectez-vous pour continuer.');
    c.set('session', s);
    await suite();
  });
  const prouver = (c: Context<Env>) => {
    if (!acces.preuveRecente(p, c.get('session'))) throw new ErreurApi(403, 'preuve_requise', 'Confirmez votre identité pour continuer.');
  };

  api.post('/deconnexion', async (c) => {
    await acces.fermerSession(p, c.get('session').compte, c.get('session').id, 'deconnexion');
    deleteCookie(c, SESSION, cookie);
    deleteCookie(c, PASSE, cookie);
    return c.json({ ok: true });
  });
  api.get('/securite', async (c) => c.json(await acces.securite(p, c.get('session'))));
  api.post('/motdepasse', async (c) => {
    const d = await lire(c, z.strictObject({ preuve, trousseau: trousseau.optional(), recommencer: z.boolean().optional() }));
    await acces.changerMotDePasse(p, c.get('session'), d.preuve, d.trousseau, d.recommencer);
    return c.json({ ok: true });
  });

  /* ---- Données du compte, chiffrées ---- */

  api.get('/trousseau', async (c) => c.json({ trousseau: await coffre.lireTrousseau(p, c.get('session').compte) }));
  api.post('/trousseau', async (c) => {
    prouver(c);
    await coffre.creerTrousseau(p, c.get('session').compte, await lire(c, trousseau));
    return c.json({ ok: true });
  });
  api.post('/synchro', async (c) => c.json(await coffre.echanger(p, c.get('session').compte, await lire(c, echange))));
  api.post('/morceaux', async (c) => {
    await coffre.garderMorceau(p, c.get('session').compte, await lire(c, z.strictObject({ cle: cleOpaque, contenu: chiffre(1_500_000) })));
    return c.json({ ok: true });
  });
  api.get('/morceaux/:cle', async (c) => c.json({ contenu: await coffre.lireMorceau(p, c.get('session').compte, c.req.param('cle')) }));
  api.post('/morceaux/retirer', async (c) => {
    await coffre.retirerMorceaux(p, c.get('session').compte, (await lire(c, z.strictObject({ cles: z.array(cleOpaque).max(1_000) }))).cles);
    return c.json({ ok: true });
  });

  /* ---- Rappels reçus Siloto fermé ---- */

  api.get('/rappels', async (c) => c.json(await rappels.etat(p, c.get('session'))));
  api.post('/rappels', async (c) => {
    await rappels.prevoir(p, c.get('session'), (await lire(c, z.strictObject({ rappels: z.array(rappel).max(rappels.RAPPELS_MAX) }))).rappels);
    return c.json({ ok: true });
  });
  api.post('/rappels/abonner', async (c) => {
    await rappels.abonner(p, c.get('session'), await lire(c, abonnement));
    return c.json({ ok: true });
  });
  api.post('/rappels/arreter', async (c) => {
    await rappels.desabonner(p, c.get('session'));
    return c.json({ ok: true });
  });
  api.post('/rappels/essai', async (c) => {
    await rappels.essayer(p, c.get('session'), await lire(c, z.strictObject({ cle: cleOpaque, contenu: chiffre(3_000) })));
    return c.json({ ok: true });
  });

  api.post('/cles/options', async (c) => {
    prouver(c);
    const r = await acces.optionsAjout(p, c.get('session').compte);
    garderDefi(c, r.defi);
    return c.json(r.options);
  });
  api.post('/cles', async (c) => {
    prouver(c);
    const d = await lire(c, z.object({ nom, reponse }));
    await acces.ajouterCle(p, c.get('session').compte, { nom: d.nom, reponse: d.reponse as unknown as RegistrationResponseJSON, jeton: getCookie(c, DEFI) });
    return c.json({ ok: true });
  });
  api.post('/cles/supprimer', async (c) => {
    prouver(c);
    await acces.supprimerCle(p, c.get('session'), (await lire(c, z.object({ id: z.string().max(2000) }))).id);
    return c.json({ ok: true });
  });
  api.post('/codes', async (c) => {
    prouver(c);
    await acces.poserCodes(p, c.get('session').compte, (await lire(c, z.strictObject({ codes: z.array(z.strictObject({ preuve, enveloppe: chiffre(500) })).length(10) }))).codes);
    return c.json({ ok: true });
  });
  api.post('/appareils/deconnecter', async (c) => {
    await acces.fermerSession(p, c.get('session').compte, (await lire(c, z.object({ id: z.uuid() }))).id, 'appareil.deconnecte');
    return c.json({ ok: true });
  });
  api.post('/second/inviter', async (c) => {
    prouver(c);
    return c.json(await acces.inviter(p, c.get('session')));
  });
  api.post('/second/annuler', async (c) => {
    await acces.annulerInvitation(p, c.get('session'));
    return c.json({ ok: true });
  });
  api.post('/second/retirer', async (c) => {
    prouver(c);
    await acces.retirerInvite(p, c.get('session'));
    return c.json({ ok: true });
  });
  api.all('*', (c) => c.json({ code: 'introuvable', message: 'Adresse inconnue.' }, 404));
  app.route('/api', api);

  /* ---- Fichiers de l'application ---- */

  app.on(['GET', 'HEAD'], '*', async (c) => {
    const chemin = new URL(c.req.url).pathname;
    if (!estPublic(chemin)) {
      const t = p.maintenant().getTime(), jeton = getCookie(c, PASSE), passe = jeton ? await lireSigne<{ u: string; x: number }>(p.config.secretSession, jeton) : null;
      if (passe?.u !== 'passe' || passe.x < t) {
        if (!(await session(c))) {
          c.header('Cache-Control', 'no-store');
          // Une page mène à la connexion. Un fichier est refusé franchement : une mise à jour en arrière-plan échoue sans abîmer la version installée.
          return c.req.header('sec-fetch-mode') === 'navigate' ? c.redirect('/connexion/') : c.text('Connexion requise.', 401);
        }
        setCookie(c, PASSE, await signer(p.config.secretSession, { u: 'passe', x: t + DUREE_PASSE }), { ...cookie, maxAge: DUREE_PASSE / 1000 });
      }
    }
    const f = await fichiers(c.req.raw), entetes = new Headers(f.headers);
    // Aucun intermédiaire ne garde les fichiers d'une personne connectée.
    entetes.set('Cache-Control', 'private, no-cache');
    // Par le contexte, et non directement : sinon le laissez-passer ne serait pas joint à la réponse.
    return c.newResponse(f.body, new Response(null, { status: f.status, headers: entetes }));
  });
  app.all('*', (c) => c.json({ code: 'introuvable', message: 'Adresse inconnue.' }, 404));

  return app;
}
