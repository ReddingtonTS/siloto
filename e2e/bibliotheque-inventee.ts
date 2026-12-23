import type { Browser, Page } from '@playwright/test';
import { createHash } from 'node:crypto';

/** Livres inventés pour les essais. Les vrais ouvrages sont personnels ou protégés : ils restent hors du dépôt. */
export const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** `texte` : cinq pages de texte. Sinon, cinq pages qui ne sont que des images, comme un livre numérisé. */
export async function imprimer(browser: Browser, texte: boolean, nom = 'inventé') {
  const contexte = await browser.newContext(), page = await contexte.newPage();
  await page.setContent(`<style>@page{size:A5;margin:0}body{margin:0;font:16pt serif}section{break-after:page;height:200mm;padding:20mm;box-sizing:border-box}img{display:block;width:148mm;height:209mm;break-after:page}</style>${[1, 2, 3, 4, 5].map((n) => `<section style="background:${n === 1 ? '#234' : '#fff'};color:${n === 1 ? '#fff' : '#111'}">Page ${n} du livre ${nom}.<p>Le mot repère est écrit ici : ${n === 4 ? 'grenadier' : 'olivier'}.</p></section>`).join('')}`);
  if (!texte) await page.evaluate(() => { document.body.innerHTML = ''; document.head.insertAdjacentHTML('beforeend', '<style>img{break-inside:avoid}</style>'); for (let n = 1; n <= 5; n++) { const c = document.createElement('canvas'); c.width = 420; c.height = 594; const x = c.getContext('2d')!; x.fillStyle = n === 1 ? '#222' : '#eee'; x.fillRect(0, 0, 420, 594); x.fillStyle = '#888'; x.font = '90px serif'; x.fillText(String(n), 180, 300); const i = new Image(); i.src = c.toDataURL('image/png'); document.body.append(i); } });
  await page.waitForTimeout(150);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await contexte.close();
  return pdf;
}

/** Deux minuscules pages numérisées, un rectangle noir sur fond blanc, dans les formats qui demandent un décodeur : télécopie (CCITT) et JPEG 2000. */
export const CCITT = 'JVBERi0xLjUKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMjAwIDI4MF0vUmVzb3VyY2VzPDwvWE9iamVjdDw8L0kgNCAwIFI+Pj4+L0NvbnRlbnRzIDUgMCBSPj5lbmRvYmoKNCAwIG9iajw8L1R5cGUvWE9iamVjdC9TdWJ0eXBlL0ltYWdlL1dpZHRoIDgwL0hlaWdodCAxMTIvQ29sb3JTcGFjZS9EZXZpY2VHcmF5L0JpdHNQZXJDb21wb25lbnQgMS9GaWx0ZXIvQ0NJVFRGYXhEZWNvZGUvRGVjb2RlUGFybXM8PC9LIC0xL0NvbHVtbnMgODAvUm93cyAxMTIvQmxhY2tJczEgdHJ1ZT4+L0xlbmd0aCA0OT4+c3RyZWFtCiageC///8hEv//////////////////////////////H//////////////////gAgAgKZW5kc3RyZWFtZW5kb2JqCjUgMCBvYmo8PC9MZW5ndGggMzA+PnN0cmVhbQpxIDIwMCAwIDAgMjgwIDAgMCBjbSAvSSBEbyBRICAKZW5kc3RyZWFtZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDUyIDAwMDAwIG4gCjAwMDAwMDAxMDEgMDAwMDAgbiAKMDAwMDAwMDIxMyAwMDAwMCBuIAowMDAwMDAwNDcyIDAwMDAwIG4gCnRyYWlsZXI8PC9TaXplIDYvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgo1NDcKJSVFT0Y=';
export const JPEG2000 = 'JVBERi0xLjUKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMjAwIDI4MF0vUmVzb3VyY2VzPDwvWE9iamVjdDw8L0kgNCAwIFI+Pj4+L0NvbnRlbnRzIDUgMCBSPj5lbmRvYmoKNCAwIG9iajw8L1R5cGUvWE9iamVjdC9TdWJ0eXBlL0ltYWdlL1dpZHRoIDgwL0hlaWdodCAxMTIvQ29sb3JTcGFjZS9EZXZpY2VHcmF5L0JpdHNQZXJDb21wb25lbnQgOC9GaWx0ZXIvSlBYRGVjb2RlL0xlbmd0aCA3MzE+PnN0cmVhbQoAAAAMalAgIA0KhwoAAAAUZnR5cGpwMiAAAAAAanAyIAAAAC1qcDJoAAAAFmloZHIAAABwAAAAUAABBwcAAAAAAA9jb2xyAQAAAAAAEQAAAo5qcDJj/0//UQApAAAAAABQAAAAcAAAAAAAAAAAAAAAUAAAAHAAAAAAAAAAAAABBwEB/1IADAAAAAEABQQEAAH/XAATQEBISFBISFBISFBISFBISFD/ZAAlAAFDcmVhdGVkIGJ5IE9wZW5KUEVHIHZlcnNpb24gMi41LjT/kAAKAAAAAAINAAH/k9+AaBXovEcnYzQMg/u4YyfPwCJ+AXD7QcAMzGA7JV3i3xAKay/16WGHeyxjCGfqoERWP9+YzH2jEPtFACXWudzgYCkzdQjLPdDl0ubkKSfWJOT4hiIYH9epSG48zZMrPWDKAnhbk3JDToSmnm8m4mpRExHn2f2KaJhtSJsT30iLf8/Amn4EcPtFQBhvf++yjqrj6EcTBhwCL6+nS8tYiMTNre4In+6hgZOKUzdN9/MfGxD0vqodkqDjnjc9j8aqh5NJtvR+zqpzchf3uCJQ3WszWDEV+Fu10J0vShuYx6xqZTQPbDPzFr/PwMp+B5B9QqC8Df0cz2H1Gmj6N3xgfJgfoAIO3ktzHJGRLtsghFjAelow5jd+wmjkcMh1ZKBDFGG/j6z3A9Dofhq6MrEKD4Z9jZu02e4jWMOkKAuGSstkvt2nBAAKICQAQfWT5pACWgcYBLmtg38QiQABGQcAAx3N3p2xr3/sX8m8JRwK5rw/ERAP38/A8n4HUPtDAJmvFS0DhVvxsv9AAbGySoyPrPqWzb3EEPYrbQapzovm+b5vm3pip1183zfOALZaWt183zf5xFlrdfN835tq6Xn9v/sJErNHjQFSEDFHRhIGHTzh05xAMI19oGvkfco7CPnwioR+inCPjdKUf0p4j5gReP6U8R6ZH3EMzNvIVsST4oP/2QplbmRzdHJlYW1lbmRvYmoKNSAwIG9iajw8L0xlbmd0aCAzMD4+c3RyZWFtCnEgMjAwIDAgMCAyODAgMCAwIGNtIC9JIERvIFEgIAplbmRzdHJlYW1lbmRvYmoKeHJlZgowIDYKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTIgMDAwMDAgbiAKMDAwMDAwMDEwMSAwMDAwMCBuIAowMDAwMDAwMjEzIDAwMDAwIG4gCjAwMDAwMDEwOTUgMDAwMDAgbiAKdHJhaWxlcjw8L1NpemUgNi9Sb290IDEgMCBSPj4Kc3RhcnR4cmVmCjExNzAKJSVFT0Y=';

/** Empreintes des PDF gardés, et fiches des livres et des positions. */
export const etagere = (page: Page) => page.evaluate(async () => {
  const lire = (t: string) => new Promise<Record<string, unknown>[]>((ok) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction(t).objectStore(t).getAll(); r.onsuccess = () => { o.result.close(); ok(r.result as Record<string, unknown>[]); }; }; });
  const h = async (b: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const fiches = (await lire('fiches')) as { id: string; type: string; champs: Record<string, unknown>; supprimeLe: string | null }[];
  return {
    pdf: await Promise.all((await lire('livres')).map((l) => h(l.octets as ArrayBuffer))), ouvrages: (await lire('ouvrages')).length,
    livres: fiches.filter((f) => f.type === 'livre'), positions: fiches.filter((f) => f.type === 'lectureOuvrage').map((f) => f.champs as { ouvrage: string; page: number; haut: number; luLe: string }), autres: fiches.filter((f) => f.type !== 'livre' && f.type !== 'lectureOuvrage').length,
  };
});

export async function ajouterLivre(page: Page, fichier: { name: string; buffer: Buffer }, champs: Record<string, string>, categorie: string) {
  await page.getByRole('button', { name: 'Ajouter un livre' }).click();
  const boite = page.getByRole('dialog');
  await boite.getByLabel('Fichier PDF').setInputFiles({ ...fichier, mimeType: 'application/pdf' });
  await boite.getByLabel('Titre').fill(champs.Titre!, { timeout: 60_000 });
  await boite.getByLabel('Auteur').fill(champs.Auteur!);
  await boite.getByLabel('Catégorie').selectOption({ label: categorie });
  const reste = Object.entries(champs).filter(([k]) => k !== 'Titre' && k !== 'Auteur');
  if (reste.length) await boite.getByText('Autres informations, facultatives').click();
  for (const [k, v] of reste) await boite.getByLabel(k, { exact: true }).fill(v);
  await boite.getByRole('button', { name: 'Ajouter à ma bibliothèque' }).click();
  await boite.waitFor({ state: 'hidden' });
}
