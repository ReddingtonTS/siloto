import { verifierConfig } from '../base.ts';
import { entretenir, type BaseAcces } from './acces.ts';
import { creerPorte } from './application.ts';

interface Env { ACCES: BaseAcces; FICHIERS: { fetch(r: Request): Promise<Response> }; ORIGINE: string; SECRET_SESSION: string; CODE_INSTALLATION: string }

const porte = (env: Env) => ({
  base: env.ACCES, maintenant: () => new Date(),
  config: verifierConfig({ origine: env.ORIGINE, secretSession: env.SECRET_SESSION, codeInstallation: env.CODE_INSTALLATION }),
});

export default {
  fetch: (requete: Request, env: Env) => creerPorte(porte(env), (r) => env.FICHIERS.fetch(r)).fetch(requete),
  scheduled: (_: unknown, env: Env) => entretenir(porte(env)),
};
