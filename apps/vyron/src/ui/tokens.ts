// Design tokens do Vyron (proposta técnica, seção 8). Fonte única de cores, espaços e raios.
export const colors = {
  bg: '#07090D',
  surface1: '#0E1218',
  surface2: '#151B23',
  border: 'rgba(255,255,255,0.08)',
  text: '#E6EDF3',
  textMuted: '#8B97A6',
  primary: '#2F7BFF',
  accent: '#22D3EE',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, display: 40 } as const;
