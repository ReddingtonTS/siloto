import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { divergences, indexer, VERSION_INDEX, type Divergence, type IndexOuvrage, type Lieu, type RegleDivergence } from '../../../partage/ouvrage.ts';
import type { LectureOuvrage } from '../../../partage/types-fiches.ts';
import { local, type OuvrageLocal } from '../../base-locale.ts';
import { visibles } from '../../composants.tsx';
import { useFiches } from '../../etat.ts';
import { empreinte } from '../../sans-compte/sauvegarde.ts';

/**
 * Livres reconnus par Siloto. Le site est public et ces livres sont personnels : le code n'en garde que l'empreinte, jamais le contenu.
 * Un nouveau livre s'ajoute ici.
 */
const CATALOGUE: { cle: string; empreinte: string; pages: number; seances: number; divergences: RegleDivergence[] }[] = [{
  cle: 'sciences-islamiques', empreinte: '2766943bcd2d488683c4d80f0846a5d5ed7f3648b761361fe38f0db3128b5064', pages: 80, seances: 29,
  // Signalé à la demande de la personne. Les deux passages restent tels quels et aucun n'est préféré.
  divergences: [{ sur: 'le volume des deux qullahs', seances: [21, 25], terme: /\bqulla/, indication: /\blitres?\b|\d l\b/ }],
}];
export const reglesDe = (cle: string): RegleDivergence[] => CATALOGUE.find((o) => o.cle === cle)?.divergences ?? [];
export const divergencesDe = (cle: string, index: IndexOuvrage): Divergence[] => divergences(index, reglesDe(cle));

/** Message destiné à la personne. */
export class ErreurOuvrage extends Error {}

/** Lit le texte du PDF et en tire l'index. Le lecteur de PDF n'est chargé qu'à ce moment. */
async function lireIndex(octets: ArrayBuffer): Promise<{ index: IndexOuvrage; titre: string }> {
  const { ouvrirPdf, lirePages } = await import('./pdf.ts');
  const pdf = await ouvrirPdf(octets);
  try {
    const { info } = await pdf.getMetadata(), titre = (info as { Title?: unknown }).Title;
    return { index: indexer(await lirePages(pdf)), titre: typeof titre === 'string' ? titre.trim().slice(0, 300) : '' };
  } finally { void pdf.loadingTask.destroy(); }
}

/** Contrôle l'empreinte, construit l'index, puis garde les octets tels quels. En cas de doute, rien n'est enregistré. */
export async function importer(fichier: File) {
  const octets = await fichier.arrayBuffer(), e = await empreinte(octets), attendu = CATALOGUE.find((o) => o.empreinte === e);
  if (!attendu) throw new ErreurOuvrage("Ce fichier n'est pas identique au livre attendu : son empreinte numérique est différente. Rien n'a été enregistré. Choisissez le PDF d'origine, sans l'avoir réenregistré ni modifié.");
  const { index, titre } = await lireIndex(octets);
  if (index.formats.length !== attendu.pages || index.seances.length !== attendu.seances) throw new ErreurOuvrage(`La lecture du livre est incomplète : ${index.seances.length} séances trouvées sur ${attendu.seances}. Rien n'a été enregistré.`);
  const carnet = (await local.ouvrages.get(attendu.cle))?.carnet;
  await local.ouvrages.put({ ...(carnet ? { carnet } : {}), cle: attendu.cle, titre: titre || fichier.name.replace(/\.pdf$/i, ''), nomFichier: fichier.name.slice(0, 300), empreinte: e, octets, ajouteLe: new Date().toISOString(), index });
}

export type OuvragePret = OuvrageLocal & { index: IndexOuvrage };
/** Après une copie reprise ou une mise à jour, l'index manque ou est ancien : il est refait à partir du livre. `null` : pas de livre. */
export function useOuvrage(cle: string): { ouvrage: OuvragePret | null | undefined; altere: boolean } {
  const o = useLiveQuery(async () => (await local.ouvrages.get(cle)) ?? null, [cle]), [altere, setAltere] = useState(false);
  const e = o?.empreinte, afaire = !!o && o.index?.version !== VERSION_INDEX;
  useEffect(() => {
    if (!o) return;
    let ici = true;
    void (async () => {
      const intact = (await empreinte(o.octets)) === o.empreinte;
      if (ici) setAltere(!intact);
      if (intact && afaire) await local.ouvrages.update(cle, { index: (await lireIndex(o.octets)).index });
    })().catch(() => { if (ici) setAltere(true); });
    return () => { ici = false; };
    // Une fois par contenu : la requête redonne un nouvel objet à chaque changement de la base.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, e, afaire]);
  return { ouvrage: o && (afaire ? undefined : (o as OuvragePret)), altere };
}
export const useCles = () => useLiveQuery(async () => local.ouvrages.toCollection().primaryKeys(), []);

/** Dernière position connue. `undefined` : pas encore lue dans la base. */
export function useReprise(cle: string): (LectureOuvrage & { id: string }) | null | undefined {
  const f = useFiches('lectureOuvrage');
  return f && (visibles<LectureOuvrage>(f).filter((x) => x.champs.ouvrage === cle).sort((a, b) => b.champs.luLe.localeCompare(a.champs.luLe)).map((x) => ({ id: x.id, ...x.champs }))[0] ?? null);
}

export const adresseDe = (cle: string, l: Lieu) => `#/religion/cours/${cle}/${l.page}/${Math.round(l.haut * 1000)}`;
