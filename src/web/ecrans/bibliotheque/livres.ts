import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { idLecture, idLivre, taille } from '../../../partage/bibliotheque.ts';
import type { Champs, LectureOuvrage, Livre } from '../../../partage/types-fiches.ts';
import { local, type ApercuLivre } from '../../base-locale.ts';
import { marquer, suivi } from '../../compte/suivi.ts';
import { visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { empreinte, ErreurCopie, LIVRES_MAX, remettre } from '../../sans-compte/sauvegarde.ts';
import type { PDFDocumentProxy } from '../cours/pdf.ts';

/** Message destiné à la personne. */
export class ErreurLivre extends Error {}
export const messageLivre = (e: unknown) => (e instanceof ErreurLivre || e instanceof ErreurCopie ? e.message : "Une erreur est survenue. Rien n'a été modifié. Réessayez.");

const PAGES_MAX = 5_000, LARGEUR_COUVERTURE = 520;
export async function ouvrirLivre(octets: ArrayBuffer) {
  const { ouvrirPdf } = await import('../cours/pdf.ts');
  return ouvrirPdf(octets, new URL(`${import.meta.env.BASE_URL}pdfjs/`, location.href).href);
}

/** La vraie première page, en image. Une page vide ne fait pas une couverture. */
async function couverture(pdf: PDFDocumentProxy): Promise<ArrayBuffer | undefined> {
  const page = await pdf.getPage(1), c = document.createElement('canvas'), vue = page.getViewport({ scale: LARGEUR_COUVERTURE / page.getViewport({ scale: 1 }).width });
  c.width = Math.round(vue.width); c.height = Math.min(1_600, Math.round(vue.height));
  await page.render({ canvas: c, viewport: vue }).promise;
  const p = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let min = 255, max = 0;
  for (let i = 0; i < p.length; i += 4 * 37) { min = Math.min(min, p[i]!); max = Math.max(max, p[i]!); }
  if (max - min < 40) return undefined;
  return (await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.88)))?.arrayBuffer();
}

/** Lit le PDF sans rien y changer : pages, présence de texte, couverture. */
async function lireApercu(octets: ArrayBuffer): Promise<Omit<ApercuLivre, 'id'>> {
  const pdf = await ouvrirLivre(octets);
  try {
    if (pdf.numPages > PAGES_MAX) throw new ErreurLivre(`Ce PDF a ${pdf.numPages.toLocaleString('fr-FR')} pages. Siloto en accepte ${PAGES_MAX.toLocaleString('fr-FR')} au plus.`);
    const formats: [number, number][] = [];
    let texte = false;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 });
      formats.push([v.width, v.height]);
      // Une page de texte suffit à rendre la recherche utile : inutile de lire les suivantes ici.
      if (!texte) texte = (await page.getTextContent()).items.reduce((s, i) => s + ('str' in i ? i.str.trim().length : 0), 0) >= 20;
      page.cleanup();
    }
    const image = await couverture(pdf).catch(() => undefined);
    return { formats, texte, ...(image ? { couverture: image } : {}) };
  } finally { void pdf.loadingTask.destroy(); }
}

export interface LivreLu { id: string; empreinte: string; octets: ArrayBuffer; nomFichier: string; apercu: Omit<ApercuLivre, 'id'>; /** Informations d'un livre qui est dans la corbeille. */ ancien?: Champs }

/** Contrôle un fichier choisi. Rien n'est enregistré à cette étape, sauf quand le PDF d'un livre déjà connu manquait ou était abîmé : il est alors remis en place. */
export async function analyser(fichier: File): Promise<LivreLu | { remis: string }> {
  if (!fichier.size) throw new ErreurLivre('Ce fichier est vide. Choisissez un autre PDF.');
  const autres = [...(await local.livres.toArray()), ...(await local.ouvrages.toArray())];
  let octets: ArrayBuffer;
  if (fichier.size > LIVRES_MAX) throw new ErreurLivre(`Ce fichier est trop volumineux (${taille(fichier.size)}). La limite est de ${taille(LIVRES_MAX)} pour l'ensemble de vos livres, pour qu'ils tiennent dans une copie de sauvegarde.`);
  try { octets = await fichier.arrayBuffer(); } catch { throw new ErreurLivre("Ce fichier n'a pas pu être lu. S'il est rangé dans un espace en ligne, téléchargez-le d'abord sur l'appareil."); }
  if (!new TextDecoder('latin1').decode(octets.slice(0, 1024)).includes('%PDF-')) throw new ErreurLivre("Ce fichier n'est pas un PDF. Siloto accepte seulement les livres au format PDF.");
  const e = await empreinte(octets), id = idLivre(e), fiche = await local.fiches.get(id), present = await local.livres.get(id);
  const intact = !!present && (await empreinte(present.octets)) === e;
  if (fiche && !fiche.supprimeLe && intact) throw new ErreurLivre(`Ce livre est déjà dans votre bibliothèque : « ${String(fiche.champs.titre)} ».`);
  const occupe = autres.reduce((s, l) => s + (l.empreinte === e ? 0 : l.octets.byteLength), 0);
  if (occupe + octets.byteLength > LIVRES_MAX) throw new ErreurLivre(`Avec ce livre (${taille(octets.byteLength)}), vos livres occuperaient plus de ${taille(LIVRES_MAX)} et ne tiendraient plus dans une copie de sauvegarde.`);
  let apercu: Omit<ApercuLivre, 'id'>;
  try { apercu = await lireApercu(octets); } catch (x) {
    if (x instanceof ErreurLivre) throw x;
    if (x instanceof Error && x.name === 'PasswordException') throw new ErreurLivre('Ce PDF est protégé par un mot de passe. Siloto ne peut pas l’ouvrir et ne retire aucune protection.');
    throw new ErreurLivre('Ce PDF est abîmé ou incomplet : ses pages ne peuvent pas être lues.');
  }
  if (fiche && !fiche.supprimeLe) {
    await enregistrer(() => local.transaction('rw', [local.livres, local.apercus, ...suivi(local)], async () => { await local.livres.put({ id, empreinte: e, octets }); await marquer(local, [`livre:${id}`]); await local.apercus.put({ id, ...apercu }); }));
    return { remis: String(fiche.champs.titre) };
  }
  return { id, empreinte: e, octets, nomFichier: fichier.name.slice(-300) || 'livre.pdf', apercu, ...(fiche ? { ancien: fiche.champs } : {}) };
}

async function enregistrer(faire: () => PromiseLike<unknown>) {
  try { await faire(); } catch (x) {
    const manque = [x, (x as { inner?: unknown } | null)?.inner].some((y) => (y as { name?: string } | null)?.name === 'QuotaExceededError');
    throw manque ? new ErreurLivre("Il n'y a plus assez de place sur cet appareil pour garder ce livre. Rien n'a été enregistré.") : x;
  }
}

/** Le PDF et sa fiche ensemble, ou rien. */
export const ajouter = (l: LivreLu, champs: Champs) => enregistrer(() => local.transaction('rw', [local.livres, local.apercus, local.fiches, ...suivi(local)], async () => {
  await marquer(local, [`livre:${l.id}`]);
  await local.livres.put({ id: l.id, empreinte: l.empreinte, octets: l.octets });
  await local.apercus.put({ id: l.id, ...l.apercu });
  await saisir('livre', l.id, 'modifier', { ...champs, pages: l.apercu.formats.length, octets: l.octets.byteLength, nomFichier: l.nomFichier, empreinte: l.empreinte, creeLe: new Date().toISOString() });
  if (l.ancien) await saisir('livre', l.id, 'restaurer');
}));

/** Rend le fichier d'origine, après avoir vérifié qu'aucun octet n'a changé. */
export async function telechargerLivre(l: UnLivre) {
  const p = await local.livres.get(l.id);
  if (!p) throw new ErreurLivre("Le PDF de ce livre n'est pas sur cet appareil.");
  if ((await empreinte(p.octets)) !== l.champs.empreinte) throw new ErreurLivre("Le PDF gardé sur cet appareil n'est plus identique à l'original. Ajoutez de nouveau le fichier d'origine pour le remettre en place.");
  await remettre(l.champs.nomFichier, p.octets, 'application/pdf');
}

export interface UnLivre { id: string; champs: Livre; lecture: LectureOuvrage | null }
/** Tous les livres, avec leur dernière position consultée. Le plus récemment lu d'abord. `undefined` : pas encore lus dans la base. */
export function useLivres(): UnLivre[] | undefined {
  const f = useFiches('livre'), l = useFiches('lectureOuvrage');
  if (!f || !l) return undefined;
  const positions = visibles<LectureOuvrage>(l), le = (x: UnLivre) => x.lecture?.luLe ?? x.champs.creeLe;
  return visibles<Livre>(f).map((x) => ({ ...x, lecture: positions.find((p) => p.id === idLecture(x.champs.empreinte))?.champs ?? null })).sort((a, b) => le(b).localeCompare(le(a)));
}

/** Après une copie reprise, l'aperçu manque : il est refait à partir du PDF. `null` : le PDF manque ou ne peut pas être lu. */
export function useApercu(id: string): ApercuLivre | null | undefined {
  const a = useLiveQuery(async () => (await local.apercus.get(id)) ?? null, [id]), present = useLiveQuery(async () => (await local.livres.where('id').equals(id).count()) > 0, [id]), [rate, setRate] = useState(false);
  useEffect(() => {
    if (a !== null || !present) return;
    let ici = true;
    setRate(false);
    void (async () => { const l = await local.livres.get(id); if (l) await local.apercus.put({ id, ...(await lireApercu(l.octets)) }); })().catch(() => { if (ici) setRate(true); });
    return () => { ici = false; };
  }, [id, a, present]);
  if (present === undefined || a === undefined) return undefined;
  return !present || rate ? null : (a ?? undefined);
}
