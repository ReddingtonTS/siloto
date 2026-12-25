import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Met la version protégée à une adresse d'essai. Sans compte ouvert, y déroule tout le parcours avec des données fictives, puis vide ses accès.
 * Si un compte existe déjà, met seulement l'application à jour : aucun compte, clé, code ni session n'est touché.
 * Tout porte le nom « siloto-essai », ou « siloto » avec VERSION=definitive : l'un ne touche jamais l'autre, ni le site actuel.
 */
const NOM = process.env.VERSION === 'definitive' ? 'siloto' : 'siloto-essai', CONFIG = 'wrangler.essai.json', APERCU = process.argv.includes('--apercu');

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
const manques = [...(jeton ? [] : ['CLOUDFLARE_API_TOKEN est absent.']), ...(code.length >= 20 ? [] : [code ? 'CODE_INSTALLATION est présent mais trop court : il faut au moins 20 caractères.' : 'CODE_INSTALLATION est absent.'])];

if (process.argv.includes('--verifier')) {
  // Lectures seulement, et tous les problèmes à la fois : une seule correction suffit.
  const lire = (chemin: string) => fetch(`https://api.cloudflare.com/client/v4${chemin}`, { headers: { Authorization: `Bearer ${jeton}` } }).then(async (r) => ({ ok: r.ok, statut: r.status, corps: (await r.json().catch(() => null)) as { result?: { id: string }[] } | null }));
  if (jeton) {
    const c = await lire('/accounts'), n = c.corps?.result?.length ?? 0;
    if (!c.ok) manques.push(`Cloudflare refuse le jeton (réponse ${c.statut}).`);
    else if (n !== 1) manques.push(`Le jeton doit donner accès à un seul compte Cloudflare : ${n} trouvé.`);
    else for (const [nom, chemin] of [['Workers', '/workers/scripts'], ['D1', '/d1/database']] as const) { const r = await lire(`/accounts/${c.corps!.result![0]!.id}${chemin}`); if (!r.ok) manques.push(`Le jeton n'a pas l'autorisation ${nom} (réponse ${r.statut}).`); }
  }
  if (manques.length) arreter(`${manques.join(' ')} Rien n'a été modifié.`);
  console.log('Les deux secrets sont utilisables.');
  process.exit(0);
}
if (manques.length) arreter(`${manques.join(' ')} Rien n'a été modifié.`);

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
const vider = () => lancer(['wrangler', 'd1', 'execute', NOM, '-c', CONFIG, '--remote', '--yes', '--command', ['rappels', 'abonnements', 'morceaux', 'objets', 'trousseaux', 'sessions', 'codes', 'cles', 'invitations', 'motsdepasse', 'comptes', 'defis', 'tentatives', 'journal'].map((t) => `DELETE FROM ${t}`).join(';')], cloudflare);
try {
  ecrireConfig(base!);
  const secrets = join(dossier, 'secrets.json');
  // SECRET_SESSION ne signe que des demandes de quelques minutes : en changer à chaque envoi ne déconnecte personne.
  writeFileSync(secrets, JSON.stringify({ CODE_INSTALLATION: code, SECRET_SESSION: randomBytes(32).toString('base64') }), { mode: 0o600 });
  lancer(['wrangler', 'd1', 'migrations', 'apply', NOM, '-c', CONFIG, '--remote'], cloudflare);
  const compter = async () => {
    const l = await api<{ results: { comptes: number; cles: number; codes: number; sessions: number }[] }[]>(`/accounts/${compte}/d1/database/${base}/query`, 'POST', { sql: ['comptes', 'cles', 'codes', 'sessions'].map((t, i) => `${i ? '' : 'SELECT '}(SELECT count(*) FROM ${t}) AS ${t}`).join(', ') });
    return l?.[0]?.results[0] ?? arreter("Les accès existants n'ont pas pu être comptés. Rien n'a été effacé.");
  };
  const avant = await compter(), garder = avant.comptes > 0;
  if (!garder) vider();
  lancer(['wrangler', 'deploy', '-c', CONFIG, '--var', `ORIGINE:${origine}`, '--secrets-file', secrets], cloudflare);
  for (let i = 0, pret = false; !pret; i++) {
    if (i === 24) arreter("L'adresse d'essai ne répond pas.");
    pret = await fetch(`${origine}/api/etat`).then((r) => r.ok, () => false);
    if (!pret) await new Promise((f) => setTimeout(f, 5_000));
  }
  if (garder) {
    const lire = (c: string) => fetch(`${origine}${c}`, { redirect: 'manual' }), apres = await compter(), etat = (await (await lire('/api/etat')).json()) as { installe: boolean; connecte: boolean };
    // Les sessions peuvent bouger pendant l'envoi : une personne se connecte, une autre expire.
    if (apres.comptes !== avant.comptes || apres.cles < avant.cles || apres.codes < avant.codes || !etat.installe) arreter('Les accès ont changé pendant la mise à jour.');
    for (const c of ['/index.html', '/sw.js', '/verrou-sw.js']) if ((await lire(c)).status !== 401) arreter(`« ${c} » devrait être refusé à une personne inconnue.`);
    console.log("::notice::Application mise à jour. Les comptes, clés et codes existants sont conservés.");
  } else {
    try { lancer(['playwright', 'test', '-c', 'playwright.protegee.config.ts', '--trace', 'off'], { ADRESSE: origine }); } finally { vider(); }
    console.log(`::notice::Le parcours complet a réussi en ligne. Son adresse se lit dans Cloudflare, page Workers, « ${NOM} ».`);
  }
} finally {
  rmSync(dossier, { recursive: true });
  rmSync(CONFIG, { force: true });
}
