import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Met la version protégée à une adresse d'essai, y déroule tout le parcours avec des données fictives, puis vide ses accès.
 * Tout porte le nom « siloto-essai » : ni le site actuel, ni une future version définitive ne sont touchés.
 */
const NOM = 'siloto-essai', CONFIG = 'wrangler.essai.json', APERCU = process.argv.includes('--apercu');

const arreter = (m: string): never => { console.error(`::error::${m}`); process.exit(1); };

function ecrireConfig(base: string) {
  const c = JSON.parse(readFileSync('wrangler.protegee.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { name: string; assets: { run_worker_first: unknown }; d1_databases: Record<string, string>[] };
  if (c.assets.run_worker_first !== true) arreter('Les fichiers seraient publics : « run_worker_first » doit rester à true.');
  c.name = NOM;
  Object.assign(c.d1_databases[0]!, { database_name: NOM, database_id: base });
  writeFileSync(CONFIG, JSON.stringify(c));
}
const lancer = (args: string[], plus: Record<string, string> = {}) => execFileSync('npx', args, { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', ...plus } });

if (APERCU) {
  // Prépare tout, sans compte et sans rien envoyer.
  try { ecrireConfig('00000000-0000-0000-0000-000000000000'); lancer(['wrangler', 'deploy', '-c', CONFIG, '--dry-run', '--outdir', '.wrangler/essai-protegee']); } finally { rmSync(CONFIG, { force: true }); }
  process.exit(0);
}

const jeton = (process.env.CLOUDFLARE_API_TOKEN ?? '').trim(), code = (process.env.CODE_INSTALLATION ?? '').trim();
if (!jeton || code.length < 20) arreter("Secrets à ajouter dans GitHub : CLOUDFLARE_API_TOKEN, et CODE_INSTALLATION d'au moins 20 caractères. Rien n'a été modifié.");

async function api<T>(chemin: string, methode = 'GET', corps?: unknown): Promise<T | null> {
  const r = await fetch(`https://api.cloudflare.com/client/v4${chemin}`, { method: methode, headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
  if (r.status === 401 || r.status === 403) arreter(`Cloudflare refuse le jeton pour « ${chemin.replace(/[0-9a-f]{32}/, '…')} ». Vérifiez ses autorisations : Workers et D1 en modification.`);
  return ((await r.json().catch(() => null)) as { result?: T } | null)?.result ?? null;
}

const comptes = (await api<{ id: string }[]>('/accounts')) ?? [];
if (comptes.length !== 1) arreter(`Le jeton doit donner accès à un seul compte Cloudflare (${comptes.length} trouvé). Rien n'a été modifié.`);
const compte = comptes[0]!.id;
console.log(`::add-mask::${compte}`);

let sousDomaine = (await api<{ subdomain?: string }>(`/accounts/${compte}/workers/subdomain`))?.subdomain;
sousDomaine ??= (await api<{ subdomain?: string }>(`/accounts/${compte}/workers/subdomain`, 'PUT', { subdomain: `s-${randomBytes(6).toString('hex')}` }))?.subdomain;
if (!sousDomaine) arreter('Aucune adresse workers.dev : ouvrir une fois la page Workers dans Cloudflare, puis relancer.');
// Les journaux d'un dépôt public se lisent par tous : l'adresse n'y figure pas. Elle se lit dans Cloudflare.
console.log(`::add-mask::${sousDomaine}`);
const origine = `https://${NOM}.${sousDomaine}.workers.dev`;

const bases = (await api<{ uuid: string; name: string }[]>(`/accounts/${compte}/d1/database?name=${NOM}`)) ?? [];
const base = bases.find((b) => b.name === NOM)?.uuid ?? (await api<{ uuid: string }>(`/accounts/${compte}/d1/database`, 'POST', { name: NOM }))?.uuid;
if (!base) arreter("La base d'essai n'a pas pu être créée.");

const dossier = mkdtempSync(join(tmpdir(), 'siloto-')), cloudflare = { CLOUDFLARE_ACCOUNT_ID: compte };
const vider = () => lancer(['wrangler', 'd1', 'execute', NOM, '-c', CONFIG, '--remote', '--yes', '--command', ['sessions', 'codes', 'cles', 'invitations', 'comptes', 'defis', 'tentatives', 'journal'].map((t) => `DELETE FROM ${t}`).join(';')], cloudflare);
try {
  ecrireConfig(base!);
  const secrets = join(dossier, 'secrets.json');
  // SECRET_SESSION ne signe que des demandes de quelques minutes : en changer à chaque envoi ne déconnecte personne.
  writeFileSync(secrets, JSON.stringify({ CODE_INSTALLATION: code, SECRET_SESSION: randomBytes(32).toString('base64') }), { mode: 0o600 });
  lancer(['wrangler', 'd1', 'migrations', 'apply', NOM, '-c', CONFIG, '--remote'], cloudflare);
  vider();
  lancer(['wrangler', 'deploy', '-c', CONFIG, '--var', `ORIGINE:${origine}`, '--secrets-file', secrets], cloudflare);
  for (let i = 0, pret = false; !pret; i++) {
    if (i === 24) arreter("L'adresse d'essai ne répond pas.");
    pret = await fetch(`${origine}/api/etat`).then((r) => r.ok, () => false);
    if (!pret) await new Promise((f) => setTimeout(f, 5_000));
  }
  try { lancer(['playwright', 'test', '-c', 'playwright.protegee.config.ts', '--trace', 'off'], { ADRESSE: origine }); } finally { vider(); }
  console.log("::notice::Le parcours complet a réussi à l'adresse d'essai. Son adresse se lit dans Cloudflare, page Workers, « siloto-essai ».");
} finally {
  rmSync(dossier, { recursive: true });
  rmSync(CONFIG, { force: true });
}
