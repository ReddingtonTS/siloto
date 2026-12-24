/** Clé de chiffrement tirée d'une phrase, pour les copies et le verrou de l'appareil. */
export async function cle(phrase: string, sel: BufferSource, iterations: number) {
  const brute = await crypto.subtle.importKey('raw', new TextEncoder().encode(phrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations }, brute, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
