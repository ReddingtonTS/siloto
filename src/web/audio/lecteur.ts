import { lireMinutage, pasSuivant, type Minutage, type Plan, type Position } from '../../partage/memorisation.ts';
import { disponible, type Recitateur } from './recitateurs.ts';

export type Phase = 'arret' | 'chargement' | 'lecture' | 'pause' | 'erreur';
export interface EtatLecteur {
  phase: Phase; plan: Plan; position: Position;
  /** Verset réellement récité à cet instant. `null` entre deux, ou sans minutage. */
  recite: number | null;
  /** Sans minutage fiable, seule la sourate entière peut être lue. */
  minutage: 'attente' | 'pret' | 'absent' | 'injoignable';
  /** Place dans la sélection et durée de la sélection, en secondes. Durée `null` : pas encore connue. */
  temps: number; duree: number | null;
  message: string; volume: number; volumeReglable: boolean;
}

const ENTIERE = (p: Plan) => p.de === 1 && p.a === p.total;

/** Lecteur d'une sourate. Il lit le fichier entier de la source et s'y déplace grâce aux minutages qu'elle publie. */
export class LecteurAudio {
  private readonly a = new Audio();
  private readonly abonnes = new Set<() => void>();
  private recitateur: Recitateur | null = null;
  private sourate = 0;
  private temps_: Minutage | null = null;
  /** Place à rejoindre dès que le fichier le permet, en secondes. */
  private cible: number | null = null;
  /** Dernière place demandée, pour vérifier que la source permet de s'y déplacer. */
  private attendue: number | null = null;
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private demande: AbortController | null = null;
  /** La personne veut entendre : vrai entre « Lire » et « Pause ». */
  private veut = false;
  etat: EtatLecteur;

  constructor(plan: Plan, volume: number) {
    this.a.preload = 'none';
    this.a.volume = 0.5;
    // iPhone et iPad : le volume n'appartient qu'aux boutons de l'appareil.
    const volumeReglable = this.a.volume === 0.5;
    this.a.volume = volume / 100;
    this.etat = { phase: 'arret', plan, position: { verset: plan.de, tour: 1 }, recite: null, minutage: 'attente', temps: 0, duree: null, message: '', volume, volumeReglable };
    const sur = (n: keyof HTMLMediaElementEventMap, f: () => void) => this.a.addEventListener(n, f);
    sur('loadedmetadata', () => this.metadonnees());
    sur('playing', () => { this.poser({ phase: 'lecture', message: '' }); this.battre(); });
    sur('waiting', () => { if (this.veut) this.poser({ phase: 'chargement' }); });
    sur('seeked', () => { this.verifierPlace(); this.battre(); });
    sur('timeupdate', () => this.battre());
    sur('ended', () => { if (this.veut) this.avancer(); });
    // Pause venue d'ailleurs : appel téléphonique, casque débranché.
    sur('pause', () => { if (this.veut && !this.a.ended) { this.veut = false; this.poser({ phase: 'pause' }); } });
    sur('error', () => this.echec());
  }

  abonner = (f: () => void) => { this.abonnes.add(f); return () => { this.abonnes.delete(f); }; };
  lireEtat = () => this.etat;
  private poser(p: Partial<EtatLecteur>) {
    if ((Object.keys(p) as (keyof EtatLecteur)[]).every((k) => Object.is(p[k], this.etat[k]))) return;
    this.etat = { ...this.etat, ...p };
    // Dit à l'appareil, et au verrou de Siloto, qu'une récitation est en cours.
    if (p.phase && navigator.mediaSession) navigator.mediaSession.playbackState = p.phase === 'lecture' || p.phase === 'chargement' ? 'playing' : p.phase === 'pause' ? 'paused' : 'none';
    this.abonnes.forEach((f) => f());
  }

  /** Choisit l'enregistrement. Le verset en cours est gardé ; une lecture en cours continue avec le nouveau récitateur. */
  choisir(r: Recitateur, sourate: number) {
    if (this.recitateur === r && this.sourate === sourate) return;
    const reprendre = this.veut;
    this.veut = false;
    this.vider();
    this.recitateur = r;
    this.sourate = sourate;
    this.poser({ phase: 'arret', recite: null, duree: null, temps: 0, message: '' });
    void this.chargerMinutage().then((ici) => { if (ici && reprendre) this.jouer(); });
  }

  /** Renvoie faux si la personne est passée à autre chose entre-temps. */
  async chargerMinutage(): Promise<boolean> {
    this.demande?.abort();
    const d = this.demande = new AbortController(), r = this.recitateur!;
    this.temps_ = null;
    if (!disponible(r, this.sourate) || !r.minutages) { this.poser({ minutage: 'absent' }); return true; }
    if (!navigator.onLine) { this.poser({ minutage: 'injoignable' }); return true; }
    this.poser({ minutage: 'attente' });
    let etat: EtatLecteur['minutage'] = 'injoignable';
    try {
      const x = await fetch(r.minutages(this.sourate), { credentials: 'omit', signal: AbortSignal.any([d.signal, AbortSignal.timeout(15_000)]) });
      if (x.ok) {
        const m = lireMinutage(await x.json(), this.etat.plan.total);
        if (d.signal.aborted) return false;
        this.temps_ = m;
        etat = m ? 'pret' : 'absent';
      }
    } catch { /* Réseau absent ou réponse illisible : la sourate entière reste possible. */ }
    if (d.signal.aborted) return false;
    this.poser({ minutage: etat });
    this.mesurer();
    return true;
  }

  private debut(v: number) { return this.temps_![v - 1]![0]; }
  /** Bornes de ce qui est affiché dans la barre, en secondes. */
  private bornes(): [number, number | null] {
    const { plan, position } = this.etat, fichier = Number.isFinite(this.a.duration) ? this.a.duration : null;
    if (!this.temps_) return [0, fichier];
    if (position.apres) return [this.debut(plan.a + 1) / 1000, fichier ?? this.temps_.at(-1)![1] / 1000];
    if (ENTIERE(plan)) return [0, fichier ?? this.temps_.at(-1)![1] / 1000];
    return [this.debut(plan.de) / 1000, this.temps_[plan.a - 1]![1] / 1000];
  }
  private mesurer() {
    const [d, f] = this.bornes(), ici = this.cible ?? (this.a.src ? this.a.currentTime : d), duree = f === null ? null : f - d;
    const m = this.temps_, v = this.etat.position.verset, t = ici * 1000;
    const recite = m && this.cible === null && (this.etat.phase === 'lecture' || this.etat.phase === 'pause' || this.etat.phase === 'chargement') && t >= m[v - 1]![0] - 60 && t <= m[v - 1]![1] + 250 ? v : null;
    this.poser({ temps: Math.max(0, duree === null ? ici - d : Math.min(ici - d, duree)), duree, recite });
  }

  private metadonnees() {
    // Des minutages plus longs que le fichier appartiennent à un autre enregistrement.
    if (this.temps_ && this.temps_.at(-1)![1] / 1000 > this.a.duration + 1.5) {
      this.temps_ = null;
      this.cible = 0;
      this.poser({ minutage: 'absent' });
    }
    if (this.cible !== null) { this.a.currentTime = this.attendue = this.cible; this.cible = null; }
    this.mesurer();
  }

  /** Une source qui ne permet pas de se déplacer renvoie au début : annoncer alors un verset serait faux. */
  private verifierPlace() {
    const t = this.attendue;
    this.attendue = null;
    if (t === null || !this.temps_ || this.a.currentTime >= t - 1) return;
    this.temps_ = null;
    this.poser({ minutage: 'absent' });
  }
  private placer(secondes: number) {
    if (this.a.src && this.a.readyState >= 1) { this.cible = null; this.a.currentTime = this.attendue = secondes; } else this.cible = secondes;
    this.mesurer();
  }
  /** Début d'un verset. Une sourate entière commence par ce que l'enregistrement place avant le premier verset. */
  private placeDe(p: Position) {
    if (!this.temps_) return 0;
    return ENTIERE(this.etat.plan) && p.verset === 1 && p.tour === 1 ? 0 : this.debut(p.verset) / 1000;
  }

  jouer() {
    const r = this.recitateur;
    if (!r || !disponible(r, this.sourate)) return;
    if (!this.a.src || this.a.error) {
      if (this.cible === null) this.cible = this.placeDe(this.etat.position);
      this.a.src = r.audio(this.sourate);
    } else if (this.etat.phase === 'arret') this.placer(this.placeDe(this.etat.position));
    if (this.etat.minutage === 'injoignable') void this.chargerMinutage();
    this.veut = true;
    this.poser({ phase: 'chargement', message: '' });
    this.annoncer();
    this.a.play().catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'NotAllowedError') { this.veut = false; this.poser({ phase: 'pause', message: 'Le navigateur a bloqué la lecture. Touchez de nouveau « Lire ».' }); }
      // Les autres échecs passent par l'événement « error ». « AbortError » : la personne a changé d'avis.
    });
  }
  pause() {
    this.veut = false;
    clearTimeout(this.minuteur);
    this.a.pause();
    if (this.etat.phase !== 'arret' && this.etat.phase !== 'erreur') this.poser({ phase: 'pause' });
    this.mesurer();
  }
  basculer() { if (this.veut) this.pause(); else this.jouer(); }

  /** Va au début d'un verset de la sélection, sans changer d'état de lecture. */
  aller(verset: number, tour = 1) {
    if (!this.temps_) return;
    const apres = verset > this.etat.plan.a;
    this.poser({ position: { verset, tour, ...(apres ? { apres } : {}) } });
    this.placer(this.placeDe(this.etat.position));
  }
  peut(pas: 1 | -1) {
    const { plan: p, position: { verset, apres } } = this.etat, v = verset + pas;
    return !!this.temps_ && (p.de === p.a && !apres ? v >= 1 && v <= p.total : v >= p.de && v <= (apres ? p.total : p.a));
  }
  /** Avance ou recule la lecture dans la sélection, en secondes depuis son début. */
  deplacer(secondes: number) {
    const m = this.temps_, [d, f] = this.bornes(), t = d + Math.max(0, Math.min(secondes, (f ?? Infinity) - d - 0.05));
    if (m) {
      const { plan, position } = this.etat, de = position.apres ? plan.a + 1 : plan.de, a = position.apres ? plan.total : plan.a;
      let verset = de;
      while (verset < a && m[verset]![0] <= t * 1000) verset++;
      // Le compte des passages d'un verset ne vaut que pour lui.
      this.poser({ position: { ...position, verset, tour: plan.mode === 'verset' && verset !== position.verset ? 1 : position.tour } });
    }
    if (this.etat.phase === 'arret') this.poser({ phase: 'pause' });
    this.placer(t);
  }

  /** Change la sélection ou la répétition. Le verset en cours est gardé s'il y est encore. */
  planifier(plan: Plan) {
    const avant = this.etat.plan, p = this.etat.position, memePlage = avant.de === plan.de && avant.a === plan.a;
    const dedans = p.verset >= plan.de && p.verset <= plan.a;
    this.poser({ plan });
    if (memePlage) { if (avant.mode !== plan.mode && !p.apres) this.poser({ position: { ...p, tour: 1 } }); } else if (dedans && this.etat.phase !== 'arret') this.poser({ position: { verset: p.verset, tour: 1 } });
    else if (this.temps_) this.aller(plan.de);
    else this.poser({ position: { verset: plan.de, tour: 1 } });
    this.mesurer();
    this.battre();
  }
  regler(volume: number) { this.a.volume = volume / 100; this.poser({ volume }); }

  /** Surveille la fin du verset. Le minuteur est plus précis que « timeupdate », qui ne passe que quatre fois par seconde. */
  private battre() {
    clearTimeout(this.minuteur);
    this.mesurer();
    if (!this.temps_ || !this.veut || this.cible !== null || this.a.seeking || this.a.paused) return;
    const { plan, position: p } = this.etat, t = this.a.currentTime * 1000;
    let fin = this.temps_[p.verset - 1]![1];
    // Une sourate lue d'un trait va jusqu'au bout du fichier.
    if (p.verset === plan.total && !(plan.mode === 'verset' && plan.fois !== 1)) fin = Infinity;
    if (t >= fin) return this.avancer();
    if (fin !== Infinity) this.minuteur = setTimeout(() => this.battre(), Math.max(15, (fin - t) / this.a.playbackRate));
  }

  private avancer() {
    const { plan, position } = this.etat;
    const pas = this.temps_ ? pasSuivant(plan, position) : plan.fois === 0 || position.tour < plan.fois ? { verset: 1, tour: position.tour + 1, saut: true } : null;
    if (!pas) {
      this.veut = false;
      this.a.pause();
      this.poser({ phase: 'arret', position: { verset: plan.de, tour: 1 } });
      return this.placer(this.placeDe(this.etat.position));
    }
    const { saut, ...suite } = pas;
    this.poser({ position: suite });
    if (saut) this.placer(this.placeDe(suite));
    if (this.a.paused || this.a.ended) void this.a.play().catch(() => {});
    if (!saut) this.battre();
  }

  private echec() {
    if (!this.a.src) return;
    this.cible = this.a.currentTime || this.cible;
    this.veut = false;
    clearTimeout(this.minuteur);
    this.poser({ phase: 'erreur', recite: null, message: navigator.onLine ? "Cet enregistrement n'a pas pu être lu depuis la source. Réessayez, ou choisissez un autre récitateur." : "L'écoute demande une connexion à Internet. Vos versets et votre progression restent disponibles." });
  }

  private annoncer() {
    const s = navigator.mediaSession;
    if (!s) return;
    const agir = (n: MediaSessionAction, f: () => void) => { try { s.setActionHandler(n, f); } catch { /* Commande inconnue de ce navigateur. */ } };
    agir('play', () => this.jouer());
    agir('pause', () => this.pause());
  }
  private vider() {
    clearTimeout(this.minuteur);
    this.cible = null;
    this.a.pause();
    if (this.a.src) { this.a.removeAttribute('src'); this.a.load(); }
  }
  /** En quittant la page. */
  fermer() {
    this.veut = false;
    this.demande?.abort();
    this.vider();
    this.recitateur = null;
    this.sourate = 0;
    if (navigator.mediaSession) for (const n of ['play', 'pause'] as const) navigator.mediaSession.setActionHandler(n, null);
  }
}
