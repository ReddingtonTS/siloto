import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import type { Projet } from '../partage/types-fiches.ts';
import { local } from './base-locale.ts';
import { suivi, marquer } from './compte/suivi.ts';
import { ErreurSaisie, type F } from './composants.tsx';
import { lancerSynchro } from './etat.ts';
import { ecrire } from './sans-compte/fiches.ts';
import { empreinte, LIVRES_MAX } from './sans-compte/sauvegarde.ts';

const COTE = 1600;
/** Réduit la photo sur l'appareil. Le fichier d'origine, sa position GPS et ses autres informations ne sont pas gardés. */
async function reduire(fichier: File): Promise<ArrayBuffer> {
  const image = await createImageBitmap(fichier).catch(() => { throw new ErreurSaisie('Cette image ne peut pas être lue ici. Essayez avec une photo JPEG ou PNG.'); });
  const r = Math.min(1, COTE / Math.max(image.width, image.height)), toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * r)); toile.height = Math.max(1, Math.round(image.height * r));
  const c = toile.getContext('2d')!;
  c.fillStyle = '#fff'; c.fillRect(0, 0, toile.width, toile.height); c.drawImage(image, 0, 0, toile.width, toile.height); image.close();
  const b = await new Promise<Blob | null>((o) => { toile.toBlob(o, 'image/jpeg', 0.82); });
  if (!b) throw new ErreurSaisie('Cette image ne peut pas être enregistrée. Essayez avec une autre photo.');
  return b.arrayBuffer();
}

/** Enregistre la photo, ou la retire avec `null`. La précédente va dans la corbeille : `annuler` la remet. */
export async function changerPhoto(p: F<Projet>, fichier: File | null): Promise<() => Promise<void>> {
  const avant = p.champs.photoId ?? null, id = fichier ? crypto.randomUUID() : null, octets = fichier && await reduire(fichier);
  const poser = (photoId: string | null, autre: string | null) => local.transaction('rw', [local.fiches, local.livres, local.ouvrages, ...suivi(local)], async () => {
    if (photoId === id && id && octets && !(await local.livres.get(id))) {
      let tout = octets.byteLength;
      await local.livres.each((x) => { tout += x.octets.byteLength; });
      await local.ouvrages.each((x) => { tout += x.octets.byteLength; });
      if (tout > LIVRES_MAX) throw new ErreurSaisie('Il n’y a plus assez de place sur cet appareil. Retirez un livre ou une photo, puis recommencez.');
      await ecrire(local, 'photoProjet', id, 'modifier', { projetId: p.id, creeLe: new Date().toISOString() });
      await local.livres.put({ id, empreinte: e!, octets });
      await marquer(local, [`livre:${id}`]);
    }
    if (photoId) await ecrire(local, 'photoProjet', photoId, 'restaurer');
    if (autre) await ecrire(local, 'photoProjet', autre, 'supprimer');
    await ecrire(local, 'projet', p.id, 'modifier', { photoId });
  });
  const e = octets && await empreinte(octets);
  await poser(id, avant);
  void lancerSynchro();
  return async () => { await poser(avant, id); void lancerSynchro(); };
}

/** L'adresse de la photo. `null` : aucune, ou pas encore arrivée sur cet appareil. */
export function usePhoto(id: string | null | undefined): string | null {
  const octets = useLiveQuery(async () => (id ? (await local.livres.get(id))?.octets : undefined) ?? null, [id]), [adresse, setAdresse] = useState<string | null>(null);
  useEffect(() => {
    if (!octets) { setAdresse(null); return; }
    const a = URL.createObjectURL(new Blob([octets], { type: 'image/jpeg' }));
    setAdresse(a);
    return () => URL.revokeObjectURL(a);
  }, [octets]);
  return adresse;
}
