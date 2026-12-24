import { expect, it } from 'vitest';
import { tombe, versIcs } from '../src/partage/agenda.ts';
import { aMontrer, aVenir, alertes, dernierContact, direRepetition, estFamille, idContact, motFait, nomEchange, prochaineDate, reporter, statut, titreContact } from '../src/partage/famille.ts';
import { idReglement } from '../src/partage/finances.ts';
import { verifierFiche, type Echange, type Evenement, type Proche, type Suivi } from '../src/partage/types-fiches.ts';

const creeLe = '2026-12-01T08:00:00.000Z', J = '2026-12-24', ID = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0001', P = '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0002';
const e = (x: Partial<Evenement> = {}): Evenement => ({ titre: 'Repas', jour: J, genre: 'famille', repetition: 'jamais', creeLe, ...x });
const rien = new Set<string>(), fait = (...j: string[]) => new Set(j);
const suivi = (jour: string) => ({ id: idReglement(ID, jour), champs: { evenementId: ID, jour, fait: true, quantite: null } as Suivi });
const proche = (x: Partial<Proche> = {}) => ({ id: P, champs: { nom: 'Sacha', creeLe, ...x } as Proche });
const echange = (jour: string) => ({ id: jour, champs: { procheId: P, jour, genre: 'appel', creeLe } as Echange });

it('répète tous les quinze jours, toutes les trois semaines, tous les deux mois', () => {
  const q = e({ repetition: 'jour', tousLes: 15 });
  expect(['2026-12-24', '2026-12-25', '2027-01-08', '2027-01-23'].map((j) => tombe(q, j))).toEqual([true, false, true, true]);
  expect(prochaineDate(q, '2026-12-25')).toBe('2027-01-08');
  expect(prochaineDate(e({ repetition: 'semaine', tousLes: 3 }), '2026-12-25')).toBe('2027-01-14');
  expect(prochaineDate(e({ repetition: 'mois', tousLes: 2 }), '2026-12-25')).toBe('2027-02-24');
  expect(prochaineDate(e({ repetition: 'an' }), '2026-12-25')).toBe('2027-12-24');
  expect([q, e(), e({ repetition: 'mois' })].map(direRepetition)).toEqual(['Tous les 15 jours', 'Une seule fois', 'Chaque mois']);
});

it('garde aux anciens événements leur rythme d’avant', () => {
  const vieux = e({ repetition: 'semaine' });
  expect(['2026-12-31', '2027-01-07', '2027-01-08'].map((j) => tombe(vieux, j))).toEqual([true, true, false]);
  expect(verifierFiche('evenement', vieux as never).ok).toBe(true);
});

it('reporte une seule date, puis encore la même, sans copie', () => {
  let r = e({ repetition: 'semaine' });
  r = { ...r, ...reporter(r, '2026-12-31', '2027-01-02') };
  expect(r.reports).toEqual([{ jour: '2026-12-31', vers: '2027-01-02' }]);
  expect(['2026-12-31', '2027-01-02', '2027-01-07'].map((j) => tombe(r, j))).toEqual([false, true, true]);
  r = { ...r, ...reporter(r, '2027-01-02', '2027-01-03') };
  expect(r.reports).toEqual([{ jour: '2026-12-31', vers: '2027-01-03' }]);
  expect({ ...r, ...reporter(r, '2027-01-03', '2026-12-31') }.reports).toEqual([]);
  expect(reporter(e(), J, '2026-12-30')).toEqual({ jour: '2026-12-30' });
});

it('montre une date encore ouverte, puis la suivante une fois faite', () => {
  const s = e({ repetition: 'semaine', jour: '2026-12-23' });
  expect(aMontrer(s, rien, J)).toBe('2026-12-23');
  expect(aMontrer(s, fait('2026-12-23'), J)).toBe('2026-12-30');
  expect(aMontrer(s, fait('2026-12-23', '2026-12-30'), J)).toBe('2027-01-06');
  expect(aMontrer(e({ jour: '2026-12-10' }), rien, J)).toBe('2026-12-10');
  expect(aMontrer(e({ jour: '2026-12-10' }), fait('2026-12-10'), J)).toBeNull();
  expect(aMontrer(e({ jour: '2026-11-01' }), rien, J)).toBeNull();
  expect(aMontrer({ ...s, pause: true }, rien, J)).toBeNull();
  expect(aVenir([{ id: 'b', champs: e({ jour: '2026-12-26' }) }, { id: 'a', champs: e() }], [], J).map((v) => v.id)).toEqual(['a', 'b']);
});

it('ne dit rien d’un proche tant que la personne n’a rien demandé', () => {
  expect(statut(proche(), [], [], [], J)).toBeNull();
  expect(statut(proche({ frequenceJours: 7 }), [], [], [echange('2026-12-20')], J)?.texte).toBe('Contact à jour');
  expect(statut(proche({ frequenceJours: 7 }), [], [], [echange('2026-12-10')], J)?.texte).toBe('Peut-être prendre des nouvelles');
  const rappel = { id: ID, champs: e({ titre: 'Appeler Sacha', contact: 'appel', procheIds: [P], jour: '2026-12-26' }) };
  expect(statut(proche({ frequenceJours: 7 }), [rappel], [], [], J)?.texte).toBe('Dans 2 jours : appeler Sacha');
  expect(statut(proche(), [rappel], [suivi('2026-12-26')], [], J)).toBeNull();
  expect(dernierContact(P, [echange('2026-12-01'), echange('2026-12-20')])).toBe('2026-12-20');
});

it('nomme les contacts, avec les mots de la personne quand il y en a', () => {
  expect((['appel', 'message', 'visite'] as const).map((contact) => motFait({ contact }))).toEqual(['Appelé', 'Message envoyé', 'Visite effectuée']);
  expect(motFait({ contact: 'autre', contactFait: 'Carte postée' })).toBe('Carte postée');
  expect(nomEchange({ genre: 'autre', genreNom: 'Carte postée' })).toBe('Carte postée');
  expect(titreContact('autre', 'Sacha', 'Envoyer une carte')).toBe('Envoyer une carte, Sacha');
  expect(idContact(ID, J)).toMatch(/^[0-9a-f-]{36}$/);
  expect(idContact(ID, J)).not.toBe(idReglement(ID, J));
  expect(verifierFiche('echange', { procheId: P, jour: J, genre: 'autre', genreNom: 'Carte postée', evenementId: ID, prevuLe: J, creeLe }).ok).toBe(true);
});

it('prévient à l’heure choisie, jamais sans demande, ni une fois fait, désactivé ou passé', () => {
  const a = (x: Partial<Evenement>, h: string, s: ReturnType<typeof suivi>[] = []) => alertes([{ id: ID, champs: e({ heure: '18:00', rappelMinutes: 60, ...x }) }], s, new Date(h), h.slice(0, 10)).map((y) => y.texte);
  expect(a({}, '2026-12-24T16:59:00')).toEqual([]);
  expect(a({}, '2026-12-24T17:00:00')).toEqual(['Repas, aujourd’hui à 18 h 00']);
  expect(a({}, '2026-12-24T20:30:00')).toEqual([]);
  expect(a({ rappelMinutes: null }, '2026-12-24T17:00:00')).toEqual([]);
  expect(a({ pause: true }, '2026-12-24T17:00:00')).toEqual([]);
  expect(a({}, '2026-12-24T17:00:00', [suivi(J)])).toEqual([]);
  expect(a({ genre: 'sport' }, '2026-12-24T17:00:00')).toEqual([]);
  expect(a({ rappelMinutes: 1440 }, '2026-12-23T18:00:00')).toEqual(['Repas, demain à 18 h 00']);
  expect(a({ heure: null, rappelMinutes: 0 }, '2026-12-24T08:59:00')).toEqual([]);
  expect(a({ heure: null, rappelMinutes: 0 }, '2026-12-24T09:00:00')).toEqual(['Repas, aujourd’hui']);
});

it('écrit l’intervalle et les reports dans l’agenda du téléphone', () => {
  const ics = versIcs(ID, e({ repetition: 'jour', tousLes: 15, heure: '18:00', reports: [{ jour: '2027-01-08', vers: '2027-01-10' }] }), new Date(creeLe));
  expect(ics).toMatch(/RRULE:FREQ=DAILY;INTERVAL=15/);
  expect(ics).toMatch(/EXDATE[^\n]*20270108/);
  expect(ics).toMatch(/RDATE[^\n]*20270110/);
  expect(estFamille(e({ genre: 'sport' }))).toBe(false);
});
