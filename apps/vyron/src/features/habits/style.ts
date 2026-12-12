import {
  Bed,
  BookOpen,
  Brain,
  Briefcase,
  Dumbbell,
  Footprints,
  Droplet,
  Heart,
  Leaf,
  type LucideIcon,
  Music,
  PenLine,
  PiggyBank,
  Pill,
  Sparkles,
  Sun,
  Target,
  Utensils,
  Languages,
} from 'lucide-react-native';

/** Ícones disponíveis para hábitos (a chave é o que fica no banco). */
export const HABIT_ICONS: Record<string, LucideIcon> = {
  target: Target,
  'book-open': BookOpen,
  droplet: Droplet,
  dumbbell: Dumbbell,
  footprints: Footprints,
  bed: Bed,
  brain: Brain,
  leaf: Leaf,
  heart: Heart,
  pill: Pill,
  utensils: Utensils,
  'pen-line': PenLine,
  languages: Languages,
  music: Music,
  'piggy-bank': PiggyBank,
  briefcase: Briefcase,
  sun: Sun,
  sparkles: Sparkles,
};

/** Cores de hábito: tons sóbrios que funcionam sobre o fundo escuro. */
export const HABIT_COLORS: Record<string, string> = {
  teal: '#28C5D2',
  green: '#3DD68C',
  blue: '#6E9FCF',
  violet: '#A48BE0',
  pink: '#E07FAF',
  red: '#F26B6B',
  orange: '#F0975A',
  yellow: '#D9B44A',
};

export function habitStyle(h: { icon: string | null; color: string | null }) {
  return {
    Icon: (h.icon && HABIT_ICONS[h.icon]) || Target,
    color: (h.color && HABIT_COLORS[h.color]) || HABIT_COLORS.teal!,
  };
}

/** Cor com transparência (#RRGGBB → rgba). */
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
