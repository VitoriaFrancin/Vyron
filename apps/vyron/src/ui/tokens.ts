// Design tokens do Vyron — preto + azul petróleo (decisão de estética, 2026-12-01).
// Contraste verificado (WCAG): texto 17,5:1; textMuted ≥ 6:1 nos cards; textFaint 3,65:1 (só texto grande).

export const colors = {
  bg: '#05080A',
  surface1: '#0B1215',
  surface2: '#111B1F',
  surface3: '#17252A',
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(79,179,196,0.28)',

  text: '#E8F1F2',
  textMuted: '#8A9BA0',
  textFaint: '#5E7076',

  // Petróleo: cor principal (ações, seleção)
  petrolDeep: '#08323C',
  petrol: '#0E6577',
  primary: '#137C90',
  petrolLight: '#4FB3C4',

  // Ciano: reservado à IA (Vyron, conector, confirmações)
  accent: '#2BC4D8',

  success: '#3DD68C',
  warning: '#F5B84B',
  danger: '#F26B6B',
} as const;

export const gradients = {
  primary: ['#0B5566', '#137C90', '#1B97AB'] as const,
  orb: ['#B8F3FA', '#2BC4D8', '#0E6577', '#04161B'] as const,
  heroGlow: ['rgba(19,124,144,0.35)', 'rgba(5,8,10,0)'] as const,
};

export const glow = {
  primary: '0px 8px 24px rgba(27,151,171,0.35)',
  accent: '0px 0px 32px rgba(43,196,216,0.45)',
  card: '0px 12px 32px rgba(0,0,0,0.45)',
} as const;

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
