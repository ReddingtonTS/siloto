/** Place une adresse https devant Siloto, sur cette machine, comme le fait Cloudflare en ligne. Usage : tls.ts <dossier du certificat> <port https> <port http>. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';

const [dossier, https, http] = process.argv.slice(2);
/** Trace des connexions : quel cookie part et revient, réduit à quelques lettres d'empreinte. */
const cookies = (t: string | string[] | undefined) => [t ?? []].flat().flatMap((x) => (Array.isArray(t) ? [x.split(';')[0]!] : x.split('; '))).map((x) => { const [n, v] = x.split('='); return `${n!.replace('__Host-siloto', '')}:${v ? createHash('sha256').update(v).digest('hex').slice(0, 4) : 'effacé'}`; }).join(' ');
// L'hôte est remplacé : sinon le moteur local de Cloudflare réécrit aussi l'origine, que Siloto contrôle.
createServer({ key: readFileSync(`${dossier}/site.key`), cert: readFileSync(`${dossier}/site.pem`) }, (q, r) => {
  const p = request({ host: '127.0.0.1', port: Number(http), path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${http}` } }, (s) => { if (/^\/(api|connexion\/$|sw\.js|$)/.test(q.url!)) console.log(new Date().toISOString().slice(11, 23), q.method, q.url, s.statusCode, '| reçu', cookies(q.headers.cookie), '| rendu', cookies(s.headers['set-cookie'])); r.writeHead(s.statusCode ?? 502, s.headers); s.pipe(r); });
  p.on('error', () => r.writeHead(502).end());
  q.pipe(p);
}).listen(Number(https), '127.0.0.1');
