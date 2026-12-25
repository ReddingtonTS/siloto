import { verifierConfig } from '../base.ts';
import { entretenir, type BaseAcces } from './acces.ts';
import { creerPorte } from './application.ts';
import { envoyerRappels } from './rappels.ts';

interface Env { ACCES: BaseAcces; FICHIERS: { fetch(r: Request): Promise<Response> }; ORIGINE: string; SECRET_SESSION: string; CODE_INSTALLATION: string }

const porte = (env: Env) => ({
  base: env.ACCES, maintenant: () => new Date(),
  config: verifierConfig({ origine: env.ORIGINE, secretSession: env.SECRET_SESSION, codeInstallation: env.CODE_INSTALLATION }),
});

export default {
  fetch: (requete: Request, env: Env) => creerPorte(porte(env), (r) => env.FICHIERS.fetch(r)).fetch(requete),
  // Un seul réveil, chaque minute : l'offre gratuite en compte cinq pour tout le compte Cloudflare. Le ménage se fait à 3 h 15.
  scheduled: async (e: { scheduledTime: number }, env: Env) => {
    const d = new Date(e.scheduledTime);
    if (d.getUTCHours() === 3 && d.getUTCMinutes() === 15) await entretenir(porte(env));
    await envoyerRappels(porte(env));
  },
};
