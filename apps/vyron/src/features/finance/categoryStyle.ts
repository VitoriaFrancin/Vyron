import { BookOpen, Car, CircleEllipsis, HeartPulse, House, type LucideIcon, Popcorn, ShoppingBag, Sparkles, Utensils, Wallet } from 'lucide-react-native';

// Ícone e cor por categoria principal (lista inicial do Vyron). Tons suaves para o fundo escuro.
const STYLES: Record<string, { icon: LucideIcon; color: string }> = {
  Moradia: { icon: House, color: '#9A86D6' },
  Alimentação: { icon: Utensils, color: '#D9837A' },
  Transporte: { icon: Car, color: '#6E9FCF' },
  Saúde: { icon: HeartPulse, color: '#E08AA6' },
  Lazer: { icon: Popcorn, color: '#C08AD6' },
  Compras: { icon: ShoppingBag, color: '#D9B44A' },
  Educação: { icon: BookOpen, color: '#7CC48A' },
  'Cuidados pessoais': { icon: Sparkles, color: '#9CC3E6' },
  Salário: { icon: Wallet, color: '#3DD68C' },
};

export function categoryStyle(name: string | null | undefined): { icon: LucideIcon; color: string } {
  return (name && STYLES[name]) || { icon: CircleEllipsis, color: '#8B9BA5' };
}
