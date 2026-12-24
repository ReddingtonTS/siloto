/**
 * Lien avec l'application Android de Siloto (`android/`). Elle n'offre ce lien qu'à l'adresse de Siloto.
 * Ailleurs, dans un navigateur, il n'existe pas.
 */
interface Pont { postMessage(m: string): void; onmessage: ((e: { data: string }) => void) | null }
const pont = () => (globalThis as { SilotoAndroid?: Pont }).SilotoAndroid;
export const dansAndroid = () => pont() !== undefined;

const attente = new Map<number, (r: { ok: boolean; valeur?: string }) => void>();
let numero = 0;
export function demanderAndroid(action: 'sceller' | 'ouvrir' | 'oublier' | 'enregistrer' | 'morceau', donnees: Record<string, string> = {}): Promise<string> {
  const p = pont();
  if (!p) return Promise.reject(new Error('Hors de l’application Android.'));
  p.onmessage = (e) => { const r = JSON.parse(e.data) as { n: number; ok: boolean; valeur?: string }; attente.get(r.n)?.(r); attente.delete(r.n); };
  const n = ++numero;
  return new Promise((oui, non) => {
    attente.set(n, (r) => (r.ok ? oui(r.valeur ?? '') : non(new Error('Refusé par Android.'))));
    p.postMessage(JSON.stringify({ n, action, ...donnees }));
  });
}
