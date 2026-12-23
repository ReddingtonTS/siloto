/**
 * Un fichier tel que l'ancienne rubrique Documents l'enregistrait. Le format est réécrit ici exprès, sans passer par le code de l'application :
 * si la lecture cessait de comprendre les fichiers déjà rangés, les essais le verraient.
 */
export async function documentChiffre(id: string, phrase: string, contenu: Uint8Array<ArrayBuffer>, iterations = 600_000) {
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), octets = (t: string) => new TextEncoder().encode(t);
  const brute = await crypto.subtle.importKey('raw', octets(phrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const cle = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, brute, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  return { id, sel, iterations, iv, donnees: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: octets(id) }, cle, contenu) };
}
