import {
  ArrowUpRight, BedDouble, Bike, BookOpen, Cake, CalendarDays, ChartColumnBig, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Cloud, Coins, Dumbbell, FileText, Flame, FolderLock, Footprints, Goal,
  HandHeart, HeartPulse, House, IdCard, Image, KeyRound, Landmark, LayoutGrid, Lightbulb, Link, Lock, MapPin, Moon, MoonStar, Mountain, Pencil, Phone, PiggyBank, Pin, Plus, Receipt, Repeat, Search, SlidersHorizontal, SquareKanban,
  Sun, SunMoon, Sunrise, Target, Trash2, Upload, Users, Wallet, Wrench, X, type LucideIcon,
} from 'lucide-react';

/** Un seul jeu d'icônes, Lucide (licence ISC), au même trait partout. */
const ICONES = {
  accueil: House, idee: Lightbulb, plus: Plus, reglages: SlidersHorizontal, recherche: Search, coche: Check, fermer: X, epingle: Pin, corbeille: Trash2, lien: Link, cle: KeyRound, salat: MoonStar, sport: Bike, finances: Wallet, menu: LayoutGrid,
  famille: Users, calendrier: CalendarDays, projet: SquareKanban, objectif: Target, document: FolderLock, livre: BookOpen, corps: HeartPulse, bilan: ChartColumnBig, cadenas: Lock, avant: ChevronLeft, apres: ChevronRight, haut: ChevronUp, bas: ChevronDown,
  outil: Wrench, nuage: Cloud, vers: ArrowUpRight, soleil: Sun, lune: Moon, auto: SunMoon, lever: Sunrise, veloRoute: Bike, vtt: Mountain, marche: Footprints, football: Goal, renforcement: Dumbbell, sommeil: BedDouble, gateau: Cake, papier: FileText, facture: Receipt, identite: IdCard,
  image: Image, epargne: PiggyBank, dette: Landmark, pieces: Coins, don: HandHeart, repeter: Repeat, flamme: Flame, appel: Phone, heure: Clock, lieu: MapPin, modifier: Pencil, importer: Upload,
} satisfies Record<string, LucideIcon>;

export type NomIcone = keyof typeof ICONES;

export function Icone({ nom, taille = 20 }: { nom: NomIcone; taille?: number }) {
  const I = ICONES[nom];
  return <I aria-hidden="true" size={taille} strokeWidth={1.85} absoluteStrokeWidth={taille > 26} />;
}
