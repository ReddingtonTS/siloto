import {
  ArrowUpRight, Scale, Bike, BookOpen, Cake, CalendarDays, ChartColumnBig, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Cloud, Coins, Dumbbell, FileText, Flame, FolderLock, Footprints, Goal,
  HandHeart, House, KeyRound, Landmark, LayoutGrid, Link, Lock, MapPin, Moon, MoonStar, Mountain, Pencil, Phone, PiggyBank, Plus, Receipt, Repeat, Search, SlidersHorizontal, SquareKanban,
  Bell, Bookmark, BookmarkCheck, CircleCheck, CirclePlus, Info, List, Minus, History, Layers, Menu, PersonRunning, Settings, Sun, SunMoon, Sunrise, Target, Timer, Trash2, Upload, Users, Wallet, Weight, Wrench, X, EllipsisVertical, Download, ZoomIn, ZoomOut, GraduationCap, Headphones, Pause, Play, SkipBack, SkipForward, Volume2, Ellipsis, Library, Maximize, Minimize, ScrollText, UserRound, ShoppingCart, Car, HeartPulse, BookUser, Zap, Wifi, Smartphone, Ticket, Utensils, Shirt, Plane, Baby, Gift, Fuel, Banknote, Tag, ArrowUp, ArrowDown, ArrowLeftRight, Sprout, Handshake, Heart, MessageCircle, Tv, CalendarClock, GripVertical, ImagePlus, Archive, ListOrdered, Circle, Funnel, createLucideIcon, type LucideIcon,
} from 'lucide-react';

// Quelques dessins absents de Lucide, tracés sur la même grille et au même trait.
const Dome = createLucideIcon('dome', [['path', { d: 'M12 7.500c-1.200 2.200-7.500 3.700-7.500 9h15c0-5.300-6.300-6.800-7.500-9z', key: 'a' }], ['path', { d: 'M3 20.500h18', key: 'b' }], ['path', { d: 'M13.300 4.700A2 2 0 1 1 11.800 1.600a1.700 1.700 0 0 0 1.500 3.100z', key: 'c' }]]);
const Mosquee = createLucideIcon('mosquee', [['path', { d: 'M4 13v6.500a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V13z', key: 'a' }], ['path', { d: 'M5.500 13c-.6-4.300 4.700-5.300 6.500-8.500 1.800 3.200 7.100 4.200 6.500 8.500', key: 'b' }], ['path', { d: 'M12 4.500V2', key: 'c' }], ['path', { d: 'M9.800 20.500v-2.300a2.200 2.200 0 0 1 4.400 0v2.300', key: 'd' }]]);
const Foyer = createLucideIcon('foyer', [['circle', { cx: 12, cy: 8, r: 3.2, key: 'a' }], ['path', { d: 'M6.500 19.500v-1a5.500 5.500 0 0 1 11 0v1z', key: 'b' }], ['circle', { cx: 4.800, cy: 9.800, r: 2, key: 'c' }], ['circle', { cx: 19.200, cy: 9.800, r: 2, key: 'd' }], ['path', { d: 'M4 19.500H1.500v-1.200a3.500 3.500 0 0 1 3.700-3.500M20 19.500h2.500v-1.200a3.500 3.500 0 0 0-3.700-3.500', key: 'e' }]]);
const Barres = createLucideIcon('barres', [['rect', { x: 3, y: 14, width: 4.500, height: 7, rx: 1, key: 'a' }], ['rect', { x: 9.750, y: 9, width: 4.500, height: 12, rx: 1, key: 'b' }], ['rect', { x: 16.500, y: 3, width: 4.500, height: 18, rx: 1, key: 'c' }]]);

/** Un seul jeu d'icônes, Lucide (licence ISC), au même trait partout. */
const ICONES = {
  accueil: House, plus: Plus, reglages: SlidersHorizontal, recherche: Search, coche: Check, fermer: X, corbeille: Trash2, lien: Link, cle: KeyRound, salat: MoonStar, sport: Bike, finances: Wallet, menu: LayoutGrid,
  famille: Users, calendrier: CalendarDays, projet: SquareKanban, objectif: Target, document: FolderLock, livre: BookOpen, poids: Weight, bilan: ChartColumnBig, cadenas: Lock, avant: ChevronLeft, apres: ChevronRight, haut: ChevronUp, bas: ChevronDown,
  outil: Wrench, nuage: Cloud, vers: ArrowUpRight, soleil: Sun, lune: Moon, auto: SunMoon, lever: Sunrise, veloRoute: Bike, vtt: Mountain, marche: Footprints, football: Goal, renforcement: Dumbbell, gateau: Cake, papier: FileText, facture: Receipt, 
  signet: Bookmark, signetPose: BookmarkCheck, liste: List, moins: Minus, info: Info, valide: CircleCheck, ajout: CirclePlus, dome: Dome, couches: Layers, course: PersonRunning, proches: Foyer, barres: Barres, roue: Settings, minuteur: Timer, cloche: Bell, tiroir: Menu, historique: History, mosquee: Mosquee,
  maison: House, courses: ShoppingCart, voiture: Car, sante: HeartPulse, passeport: BookUser, energie: Zap, internet: Wifi, telephone: Smartphone, loisirs: Ticket, restaurant: Utensils, vetements: Shirt, voyage: Plane, enfant: Baby, ecole: GraduationCap, cadeau: Gift, carburant: Fuel, especes: Banknote, etiquette: Tag,
  balance: Scale, monte: ArrowUp, descend: ArrowDown, echange: ArrowLeftRight, pousse: Sprout, pret: Handshake, coeur: Heart, bulle: MessageCircle, ecran: Tv, reporter: CalendarClock, poignee: GripVertical, photo: ImagePlus, archive: Archive, ordre: ListOrdered, cercle: Circle, filtre: Funnel,
  epargne: PiggyBank, dette: Landmark, pieces: Coins, don: HandHeart, repeter: Repeat, flamme: Flame, appel: Phone, heure: Clock, lire: Play, pause: Pause, precedent: SkipBack, suivant: SkipForward, volume: Volume2, casque: Headphones, options: EllipsisVertical, etude: GraduationCap, lieu: MapPin, modifier: Pencil, importer: Upload, telecharger: Download, agrandir: ZoomIn, reduire: ZoomOut, bibliotheque: Library, personne: UserRound, parchemin: ScrollText, suite: Ellipsis, pleinEcran: Maximize, finPleinEcran: Minimize,
} satisfies Record<string, LucideIcon>;

export type NomIcone = keyof typeof ICONES;

export function Icone({ nom, taille = 20 }: { nom: NomIcone; taille?: number }) {
  const I = ICONES[nom];
  return <I aria-hidden="true" size={taille} strokeWidth={1.85} absoluteStrokeWidth={taille > 26} />;
}
