// Design tokens do Vyron — preto + azul petróleo (decisão de estética, 2026-12-01).
// Contraste verificado (WCAG): texto 17,5:1; textMuted ≥ 6:1 nos cards; textFaint 3,65:1 (só texto grande).

import { isDark } from './theme';

const dark = {
  // Paleta noturna (revisão 2026-12-08): escuro sóbrio + azul-petróleo, sem neon.
  bg: '#080D12',
  surface0: '#0D151C', // fundo secundário (áreas, barras)
  surface1: '#111D25', // cards
  surface2: '#172630', // elementos elevados, campos
  surface3: '#1E313C', // trilhas de progresso, hover
  border: '#233640',
  borderSoft: 'rgba(35,54,64,0.6)',
  borderStrong: 'rgba(19,168,181,0.45)',

  text: '#EAF1F4',
  textMuted: '#8B9BA5',
  textFaint: '#5F717C',

  petrolDeep: '#0A3A42', // fundo de item selecionado
  petrol: '#087E8B',
  primary: '#087E8B',
  petrolLight: '#13A8B5',
  accent: '#28C5D2', // destaque luminoso (IA, foco, seleção)
  onPrimary: '#FFFFFF', // texto/ícone sobre botões petróleo

  success: '#3DD68C',
  warning: '#F5B84B',
  danger: '#F26B6B',

  tabBar: 'rgba(8,13,18,0.94)',
  tick: 'rgba(255,255,255,0.12)',
};

// Paleta clara ("normal"): fundo gelo, cards brancos, mesmo petróleo. Tons de destaque mais escuros
// para manter contraste no branco (accent 4,2:1; textMuted ~6:1; success/warning/danger ≥ 4,4:1).
const light: typeof dark = {
  bg: '#F2F6F7',
  surface0: '#E8EEF0',
  surface1: '#FFFFFF',
  surface2: '#EDF2F4',
  surface3: '#DCE5E9',
  border: '#D2DDE1',
  borderSoft: 'rgba(210,221,225,0.8)',
  borderStrong: 'rgba(8,126,139,0.45)',

  text: '#0E1B22',
  textMuted: '#51636D',
  textFaint: '#74858F',

  petrolDeep: '#D7EEF1',
  petrol: '#087E8B',
  primary: '#087E8B',
  petrolLight: '#0B95A3',
  accent: '#0B8A97',
  onPrimary: '#FFFFFF',

  success: '#1B8A55',
  warning: '#A86A12',
  danger: '#C93C3C',

  tabBar: 'rgba(255,255,255,0.96)',
  tick: 'rgba(14,27,34,0.10)',
};

export const colors = isDark ? dark : light;

export const gradients = {
  primary: ['#086C78', '#087E8B', '#0F96A3'] as const,
  orb: ['#B8F3FA', '#28C5D2', '#087E8B', '#04161B'] as const,
  heroGlow: isDark ? (['rgba(8,126,139,0.22)', 'rgba(8,13,18,0)'] as const) : (['rgba(8,126,139,0.12)', 'rgba(242,246,247,0)'] as const),
};

// Profundidade discreta: sombra + um leve halo, nunca neon. No claro, sombras bem mais leves.
export const glow = isDark
  ? {
      primary: '0px 6px 18px rgba(8,126,139,0.28)',
      accent: '0px 0px 24px rgba(40,197,210,0.25)',
      card: '0px 8px 24px rgba(0,0,0,0.35)',
      focus: '0px 0px 0px 2px rgba(40,197,210,0.55)',
    }
  : {
      primary: '0px 6px 16px rgba(8,126,139,0.22)',
      accent: '0px 0px 18px rgba(8,126,139,0.15)',
      card: '0px 4px 14px rgba(14,40,50,0.07)',
      focus: '0px 0px 0px 2px rgba(8,126,139,0.5)',
    };

export const motion = { fast: 120, base: 200, slow: 320 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;

export const fonts = {
  light: 'Sora_300Light',
  regular: 'Sora_400Regular',
  medium: 'Sora_500Medium',
  semibold: 'Sora_600SemiBold',
  bold: 'Sora_700Bold',
  // Destaque editorial nas falas do Vyron (como "still falling" nas referências)
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

// Escala pensada para celular (~360 dp de largura). Títulos grandes demais quebravam em 2–3 linhas.
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, display: 30, hero: 44 } as const;
/** Limite do "tamanho da fonte" do sistema: acima disso o texto vaza dos cartões e botões. */
export const MAX_FONT_SCALE = 1.2;

// Cores do destino do dinheiro (barra "já tem destino"): tons suaves, legíveis no fundo escuro, sem neon.
export const bucketColors = {
  fixas: '#6E9FCF',
  faturas: '#D9B44A',
  anuais: '#9CC3E6',
  metas: '#7CC48A',
  diaadia: '#D9837A',
  livre: '#28C5D2',
} as const;
