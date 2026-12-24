import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { preparer, schemaInventaire, type InventairePret } from '../../../partage/inventaire.ts';
import { divergences, indexer, VERSION_INDEX, type Divergence, type IndexOuvrage, type Lieu, type RegleDivergence } from '../../../partage/ouvrage.ts';
import type { LectureOuvrage } from '../../../partage/types-fiches.ts';
import { local, type OuvrageLocal } from '../../base-locale.ts';
import { marquer } from '../../compte/suivi.ts';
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
  const { carnet, inventaire } = (await local.ouvrages.get(attendu.cle)) ?? {};
  await local.ouvrages.put({ ...(carnet ? { carnet } : {}), ...(inventaire ? { inventaire } : {}), cle: attendu.cle, titre: titre || fichier.name.replace(/\.pdf$/i, ''), nomFichier: fichier.name.slice(0, 300), empreinte: e, octets, ajouteLe: new Date().toISOString(), index });
  await marquer(local, [`ouvrage:${attendu.cle}`]);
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
/** Contrôle l'inventaire choisi et chacun de ses passages, puis le range avec le livre. En cas de doute, rien n'est enregistré. */
export async function importerInventaire(fichier: File, ouvrage: OuvragePret) {
  let brut: unknown;
  try { brut = JSON.parse(await fichier.text()); } catch { throw new ErreurOuvrage("Ce fichier n'est pas un inventaire de cours de Siloto. Rien n'a été enregistré."); }
  const i = schemaInventaire.safeParse(brut);
  if (!i.success) throw new ErreurOuvrage("Ce fichier n'est pas un inventaire de cours de Siloto, ou il est incomplet. Rien n'a été enregistré.");
  if (i.data.empreinte !== ouvrage.empreinte) throw new ErreurOuvrage("Cet inventaire a été écrit pour un autre livre. Rien n'a été enregistré.");
  if (i.data.edition < (ouvrage.inventaire?.edition ?? 0)) throw new ErreurOuvrage("Cet inventaire est plus ancien que celui de cet appareil. Rien n'a été enregistré.");
  const { refuses } = preparer(ouvrage.index, i.data);
  if (refuses.length) throw new ErreurOuvrage(`${pluriel(refuses.length, 'élément cite', 'éléments citent')} un passage introuvable dans votre livre. Rien n'a été enregistré.`);
  await local.ouvrages.update(ouvrage.cle, { inventaire: { ...i.data, ajouteLe: new Date().toISOString() } });
  await marquer(local, [`inventaire:${ouvrage.cle}`]);
}

/** L'inventaire du livre, prêt à lire. `null` : absent, ou un de ses passages n'est plus dans le livre. Les passages sont contrôlés à chaque ouverture. */
export function useInventaire(o: OuvragePret | null | undefined): InventairePret | null {
  return useMemo(() => {
    if (!o?.inventaire) return null;
    const { inventaire, refuses } = preparer(o.index, o.inventaire);
    return refuses.length ? null : inventaire;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.empreinte, o?.index.version, o?.inventaire?.edition, o?.inventaire?.ajouteLe]);
}

export const useCles = () => useLiveQuery(async () => local.ouvrages.toCollection().primaryKeys(), []);

/** Dernière position connue. `undefined` : pas encore lue dans la base. */
export function useReprise(cle: string): (LectureOuvrage & { id: string }) | null | undefined {
  const f = useFiches('lectureOuvrage');
  return f && (visibles<LectureOuvrage>(f).filter((x) => x.champs.ouvrage === cle).sort((a, b) => b.champs.luLe.localeCompare(a.champs.luLe)).map((x) => ({ id: x.id, ...x.champs }))[0] ?? null);
}

export const adresseDe = (cle: string, l: Lieu) => `#/religion/cours/${cle}/${l.page}/${Math.round(l.haut * 1000)}`;
