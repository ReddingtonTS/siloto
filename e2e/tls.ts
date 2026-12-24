/** Place une adresse https devant Siloto, sur cette machine, comme le fait Cloudflare en ligne. Usage : tls.ts <dossier du certificat> <port https> <port http>. */
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';

const [dossier, https, http] = process.argv.slice(2);
// L'hôte est remplacé : sinon le moteur local de Cloudflare réécrit aussi l'origine, que Siloto contrôle.
createServer({ key: readFileSync(`${dossier}/site.key`), cert: readFileSync(`${dossier}/site.pem`) }, (q, r) => {
  const p = request({ host: '127.0.0.1', port: Number(http), path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${http}` } }, (s) => { r.writeHead(s.statusCode ?? 502, s.headers); s.pipe(r); });
  p.on('error', () => r.writeHead(502).end());
  q.pipe(p);
}).listen(Number(https), '127.0.0.1');
