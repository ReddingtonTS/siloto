import type { Browser, Page } from '@playwright/test';
import { createHash } from 'node:crypto';

/** Livre inventé, imprimé par le navigateur avec la mise en page du vrai, qui est personnel et reste hors du dépôt. */
const seance = (n: number, titre: string, sous: string, terme: string) => `<h1>Chapitre ${n}. Séance ${n} — ${titre}</h1><p>Cours du ${n} janvier 2026 (déduite)</p><h2>Récapitulatif</h2><p>1. ${sous}</p><p class="s">- Un point inventé pour l'essai.</p><h2>Définitions</h2><table><tr><td>${terme}</td><td>Explication inventée de ce terme.</td></tr></table>`;
const HTML = `<style>@page{size:A4;margin:16mm 21mm}body{font:10.6pt sans-serif;margin:0}h1{font-size:16.2pt;break-before:page}h2{font-size:11.9pt}p{margin:24px 0 0}.s{margin:0}td{font-size:9.9pt;width:120px}td+td{width:300px}</style>
${seance(1, 'La prière', 'Les horaires', 'Salat')}${seance(2, 'Le wudu', 'Les étapes', 'Wudu')}<div style="height:1500px"></div>${seance(3, 'Le jeûne', 'Le mois', 'Sawm')}`;

export const lire = (page: Page, table: string) => page.evaluate((t) => new Promise<unknown[]>((ok) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction(t).objectStore(t).getAll(); r.onsuccess = () => { o.result.close(); ok(r.result as unknown[]); }; }; }), table);

export async function imprimerLivre(browser: Browser) {
  const contexte = await browser.newContext(), page = await contexte.newPage();
  await page.setContent(HTML);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  await contexte.close();
  return pdf;
}

/** Pose le livre sans son index, comme après une copie reprise. À faire suivre d'un rechargement. */
export function poserLivre(page: Page, pdf: Buffer) {
  return page.evaluate(([b64, empreinte]) => new Promise<void>((ok) => {
    const o = indexedDB.open('siloto');
    o.onsuccess = () => { const t = o.result.transaction('ouvrages', 'readwrite'); t.objectStore('ouvrages').put({ cle: 'essai', titre: 'Livre inventé', nomFichier: 'essai.pdf', empreinte, octets: Uint8Array.from(atob(b64!), (c) => c.charCodeAt(0)).buffer, ajouteLe: '2026-01-01T00:00:00.000Z' }); t.oncomplete = () => { o.result.close(); ok(); }; };
  }), [pdf.toString('base64'), createHash('sha256').update(pdf).digest('hex')]);
}

export const POINT = "Un point inventé pour l'essai.", SENS = 'Explication inventée de ce terme.';
/** Carnet inventé, écrit pour le livre inventé. */
export const carnetInvente = (empreinte: string) => ({
  format: 'siloto-questions', version: 1, edition: 1, empreinte, questions: [
    { id: 'choix', genre: 'qcm', niveau: 1, notions: ['Salat'], enonce: 'Quels choix sont justes ?', attendu: 'Le premier et le deuxième.', explication: "Explication d'essai.", sources: [{ seance: 1, page: 1, extrait: POINT }], choix: [{ texte: 'Premier choix', juste: true, pourquoi: 'Motif un.' }, { texte: 'Deuxième choix', juste: true, pourquoi: 'Motif deux.' }, { texte: 'Troisième choix', juste: false, pourquoi: 'Motif trois.' }] },
    { id: 'court', genre: 'courte', niveau: 2, notions: ['Wudu'], enonce: 'Quel mot est attendu ?', attendu: 'Exemple.', explication: "Explication d'essai.", sources: [{ seance: 2, page: 2, extrait: POINT }], accepte: ['exemple'] },
    { id: 'relie', genre: 'synthese', niveau: 3, notions: ['Sawm'], enonce: 'Que relient ces deux séances ?', attendu: 'Le même point.', explication: "Explication d'essai.", points: ['Point un', 'Point deux'], divergence: 'Les deux séances diffèrent ici.', lecture: 'Rapprochement non écrit.', sources: [{ seance: 1, page: 1, extrait: SENS }, { seance: 2, page: 2, extrait: SENS }] },
    { id: 'absente', genre: 'qcm', niveau: 3, notions: ['Sawm'], enonce: 'Que dit le livre de ce sujet ?', attendu: 'Cette information ne figure pas dans tes cours.', explication: "Explication d'essai.", absente: true, sources: [{ seance: 2, page: 2, extrait: SENS }], choix: [{ texte: 'Cette information ne figure pas dans tes cours.', juste: true, pourquoi: 'Motif un.' }, { texte: 'Autre réponse', juste: false, pourquoi: 'Motif deux.' }] },
  ],
});

/** Inventaire inventé, écrit pour le livre inventé. */
export const inventaireInvente = (empreinte: string) => ({
  format: 'siloto-inventaire', version: 1, edition: 1, empreinte,
  matieres: [
    { nom: 'Fiqh', themes: [{ nom: 'Pureté', sous: [{ nom: 'Ablutions', notions: [{ cle: 'wudu', nom: 'Wudu' }, { cle: 'etapes', nom: 'Étapes du wudu' }] }] }, { nom: 'Prière', sous: [{ nom: 'Prière', notions: [{ cle: 'salat', nom: 'Salat' }] }] }] },
    { nom: 'Vie du cours', themes: [{ nom: 'Jeûne', sous: [{ nom: 'Mois', notions: [{ cle: 'sawm', nom: 'Sawm' }] }] }] },
  ],
  elements: [
    ...([['salat', 'Salat'], ['wudu', 'Wudu'], ['sawm', 'Sawm']] as const).flatMap(([cle, nom], i) => [
      { id: `s${i + 1}-001`, seance: i + 1, type: 'Définition', notions: [cle], enonce: nom, definition: SENS, passages: [{ page: [1, 2, 4][i]!, texte: SENS }] },
      { id: `s${i + 1}-002`, seance: i + 1, type: 'Règle', notions: i === 1 ? ['etapes', 'wudu'] : [cle], enonce: `Description inventée ${i + 1}`, passages: [{ page: [1, 2, 4][i]!, texte: POINT }] },
    ]),
  ],
  vocabulaire: [{ nom: 'Wudu', formes: ['Woudou'], definitions: ['s2-001'], presences: [{ seance: 2, pages: [2] }] }, { nom: 'Salat', formes: [], definitions: ['s1-001'], presences: [] }],
  divergences: [{ id: 'd01', sujet: 'Point inventé', nature: 'Contradiction', notion: 'wudu', ecart: 'Écart inventé.', question: 'Laquelle retenir ?', passages: [{ libelle: 'Séance 1', seance: 1, page: 1, texte: POINT }, { libelle: 'Séance 2', seance: 2, page: 2, texte: POINT }] }],
  aVerifier: [{ id: 'v01', sujet: 'Terme incertain inventé', raison: 'Orthographe douteuse.', passages: [{ seance: 3, page: 4, texte: SENS }] }],
  absents: [{ ou: 'Séance 1', sujet: 'Annexe inventée', constat: 'Annoncée, absente.' }], voisins: [{ un: 'Salat', autre: 'Salam', difference: 'Différence inventée.' }], orthographes: 'Woudou et Wudu.',
});
