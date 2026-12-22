import type { Traduction } from '../../partage/types-fiches.ts';

/** Provenance du contenu coranique. Le détail des contrôles est dans docs/coran.md. */
export const MUSHAF = {
  organisme: 'Complexe du Roi Fahd pour l’impression du Noble Coran, Médine', edition: 'Mushaf de Médine, édition de 1441 H', riwaya: 'Hafs d’après Asim', ecriture: 'Rasm uthmani, dessin officiel des pages',
  version: 'Archive des pages 1441 H publiée par le Complexe', importation: '22 décembre 2026', lien: 'https://qurancomplex.gov.sa/mushaf-printing',
  licence: 'Usage gratuit autorisé par le Complexe, notamment pour les sites et les logiciels, dans tous les pays. Droits conservés par le Complexe.',
  archive: 'c2fa8d93a7c4f689b58eb32756e1ae56cd1b7ce4826f63e09723be8b092224fb',
};
export const TRADUCTEURS: Record<Traduction, { nom: string; court: string; version: string; date: string; lien: string }> = {
  french_rashid: { nom: 'Traduction de Rachid Maach', court: 'Rachid Maach', version: '1.0.6', date: '22 décembre 2026', lien: 'https://quranenc.com/fr/browse/french_rashid' },
  french_hameedullah: { nom: 'Traduction de Muhammad Hamidullah, revue sous la supervision du centre Rowwad', court: 'Muhammad Hamidullah', version: '1.0.5', date: '19 décembre 2026', lien: 'https://quranenc.com/fr/browse/french_hameedullah' },
};
/** Texte affiché verset par verset dans la page Mémorisation. */
export const TANZIL = {
  nom: 'Tanzil Quran Text, Uthmani, version 1.1', organisme: 'Tanzil Project', importation: '22 décembre 2026', lien: 'https://tanzil.net/',
  licence: 'Creative Commons Attribution 3.0. Copie permise sans aucune modification, avec mention de la source et lien vers tanzil.net.',
};
