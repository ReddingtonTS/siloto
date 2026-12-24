import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url'), sha = (b: string | Uint8Array) => createHash('sha256').update(b).digest();
const tete = (sorte: number, n: number) => Buffer.from(n < 24 ? [(sorte << 5) | n] : n < 256 ? [(sorte << 5) | 24, n] : [(sorte << 5) | 25, n >> 8, n & 255]);
const octets = (b: Uint8Array) => Buffer.concat([tete(2, b.length), b]), texte = (t: string) => Buffer.concat([tete(3, t.length), Buffer.from(t)]);

export interface Triche { origine?: string; site?: string; personneVerifiee?: boolean; defi?: string }

/** Une vraie clé d'accès P-256, sans appareil : elle permet de tricher sur un seul point à la fois. Son compteur reste à zéro, comme celui des clés synchronisées. */
export function cleLogicielle(origine: string) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), id = randomBytes(32), j = publicKey.export({ format: 'jwk' });
  const cose = Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), octets(Buffer.from(j.x!, 'base64url')), Buffer.from([0x22]), octets(Buffer.from(j.y!, 'base64url'))]);
  const donnees = (t: Triche, creation: boolean) => Buffer.concat([
    sha(t.site ?? new URL(origine).hostname), Buffer.from([0x01 | (t.personneVerifiee === false ? 0 : 0x04) | (creation ? 0x40 : 0)]), Buffer.alloc(4),
    ...(creation ? [Buffer.alloc(16), Buffer.from([0, id.length]), id, cose] : []),
  ]);
  const client = (type: string, challenge: string, t: Triche) => Buffer.from(JSON.stringify({ type, challenge: t.defi ?? challenge, origin: t.origine ?? origine, crossOrigin: false }));
  const commun = { id: b64(id), rawId: b64(id), type: 'public-key', clientExtensionResults: {} };
  return {
    id: b64(id),
    creer(defi: string, t: Triche = {}) {
      const attestation = Buffer.concat([Buffer.from([0xa3]), texte('fmt'), texte('none'), texte('attStmt'), Buffer.from([0xa0]), texte('authData'), octets(donnees(t, true))]);
      return { ...commun, response: { clientDataJSON: b64(client('webauthn.create', defi, t)), attestationObject: b64(attestation), transports: ['internal'] } };
    },
    prouver(defi: string, t: Triche = {}) {
      const a = donnees(t, false), c = client('webauthn.get', defi, t);
      return { ...commun, response: { clientDataJSON: b64(c), authenticatorData: b64(a), signature: b64(createSign('SHA256').update(Buffer.concat([a, sha(c)])).sign(privateKey)) } };
    },
  };
}
