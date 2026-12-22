import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Met Siloto en ligne chez Cloudflare. Lancé à la main depuis GitHub, jamais automatiquement. */
const requis = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'DATABASE_URL', 'CODE_INSTALLATION'] as const;
const env = Object.fromEntries(requis.map((k) => [k, (process.env[k] ?? '').trim()])) as Record<(typeof requis)[number], string>;

const arreter = (m: string): never => {
  console.error(`::error::${m}`);
  process.exit(1);
};
const absents = requis.filter((k) => !env[k]);
if (absents.length) arreter(`Secrets à ajouter dans GitHub : ${absents.join(', ')}. Rien n'a été modifié.`);
if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) arreter('DATABASE_URL doit commencer par postgresql://. Rien n’a été modifié.');
if (env.CODE_INSTALLATION.length < 20) arreter("CODE_INSTALLATION doit contenir au moins 20 caractères. Rien n'a été modifié.");

const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/workers/subdomain`, { headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` } });
const sousDomaine = ((await r.json().catch(() => null)) as { result?: { subdomain?: string } } | null)?.result?.subdomain;
if (r.status === 401 || r.status === 403) arreter("Cloudflare refuse le jeton ou l'identifiant de compte. Rien n'a été modifié.");
if (!sousDomaine) arreter("Aucune adresse workers.dev : ouvrir une fois la page Workers dans Cloudflare, puis relancer. Rien n'a été modifié.");
const origine = `https://siloto.${sousDomaine}.workers.dev`;

const lancer = (args: string[], plus: Record<string, string>) => execFileSync('npx', args, { stdio: 'inherit', env: { ...process.env, ...plus } });
lancer(['tsx', 'scripts/migrer.ts'], { DATABASE_URL: env.DATABASE_URL });

const dossier = mkdtempSync(join(tmpdir(), 'siloto-'));
try {
  const fichier = join(dossier, 'secrets.json');
  // SECRET_SESSION ne signe que des demandes de cinq minutes : en changer à chaque envoi ne déconnecte personne.
  writeFileSync(fichier, JSON.stringify({ DATABASE_URL: env.DATABASE_URL, CODE_INSTALLATION: env.CODE_INSTALLATION, SECRET_SESSION: randomBytes(32).toString('base64') }), { mode: 0o600 });
  lancer(['wrangler', 'deploy', '--var', `ORIGINE:${origine}`, '--secrets-file', fichier], { CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID });
} finally {
  rmSync(dossier, { recursive: true });
}

let etat = 'aucune réponse';
for (let i = 0; i < 12; i++) {
  try {
    const e = await fetch(`${origine}/api/etat`);
    etat = `réponse ${e.status}`;
    if (e.ok && 'installe' in ((await e.json()) as object)) {
      console.log(`::notice::Siloto est en ligne : ${origine}`);
      process.exit(0);
    }
  } catch { /* adresse pas encore active */ }
  await new Promise((f) => setTimeout(f, 5000));
}
arreter(`Siloto a été envoyé mais ne répond pas correctement (${etat}).`);
