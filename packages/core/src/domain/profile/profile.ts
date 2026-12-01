import { z } from 'zod';

/** Nome de exibição: 1 a 80 caracteres, sem espaços nas pontas. Mesma regra do banco. */
export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Informe um nome')
  .max(80, 'Use no máximo 80 caracteres');

export type Greeting = 'Bom dia' | 'Boa tarde' | 'Boa noite';

/** Hora (0–23) no fuso informado. Se o fuso for inválido, usa o horário do aparelho. */
export function hourIn(date: Date, timeZone: string): number {
  try {
    const hour = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(date);
    return Number(hour) % 24;
  } catch {
    return date.getHours();
  }
}

/** Saudação pela hora local: 5h–11h59 bom dia, 12h–17h59 boa tarde, resto boa noite. */
export function greetingFor(date: Date, timeZone: string): Greeting {
  const hour = hourIn(date, timeZone);
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Data por extenso em pt-BR no fuso do usuário, ex.: "terça-feira, 1 de dezembro". */
export function formatLongDate(date: Date, timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  try {
    return new Intl.DateTimeFormat('pt-BR', { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('pt-BR', options).format(date);
  }
}
