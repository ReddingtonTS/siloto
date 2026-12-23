import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import travailleur from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PageLue } from '../../../partage/ouvrage.ts';

// Servi par Siloto lui-même : rien n'est demandé à un autre site, et le livre s'ouvre hors ligne.
GlobalWorkerOptions.workerSrc = travailleur;
export { TextLayer, type PDFDocumentProxy };

/** pdf.js garde pour lui les octets qu'on lui donne : il reçoit une copie, l'original reste intact. `decodeurs` : adresse des décodeurs d'images de pages numérisées (JBIG2, JPEG 2000). */
export const ouvrirPdf = (octets: ArrayBuffer, decodeurs?: string) => getDocument({ data: new Uint8Array(octets.slice(0)), useWasm: false, useWorkerFetch: false, verbosity: 0, ...(decodeurs ? { wasmUrl: decodeurs } : {}) }).promise;

export async function lirePages(pdf: PDFDocumentProxy): Promise<PageLue[]> {
  const r: PageLue[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), [x0, y0, x1, y1] = page.view as [number, number, number, number], { items } = await page.getTextContent();
    r.push({ largeur: x1 - x0, hauteur: y1 - y0, fragments: items.flatMap((i) => ('str' in i ? [{ texte: i.str, x: i.transform[4] - x0, y: i.transform[5] - y0, corps: Math.hypot(i.transform[2], i.transform[3]), largeur: i.width, fin: i.hasEOL }] : [])) });
    page.cleanup();
  }
  return r;
}
