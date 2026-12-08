import { parseBRL } from '../money/money.ts';

/**
 * Comandos que o Vyron resolve no próprio aparelho, sem IA: rápidos, sem custo e sem enviar dados sensíveis
 * (finanças e saúde nunca vão para as IAs gratuitas). O que não casar aqui segue para a IA do chat.
 */
export type Command =
  | { kind: 'finance_summary' }
  | { kind: 'day_summary'; when: 'today' | 'tomorrow' }
  | { kind: 'water'; ml: number }
  | { kind: 'expense'; amountCents: number; description: string; source: string | null }
  | { kind: 'ai'; text: string };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** "35", "35,90", "R$ 1.200,50", "35.90" (ponto decimal com 2 casas) → centavos. */
function money(raw: string): number | null {
  const s = raw.replace(/r\$\s?/i, '').trim();
  if (/^\d+\.\d{2}$/.test(s)) return Math.round(Number(s) * 100);
  return parseBRL(s);
}

const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export function parseCommand(input: string): Command {
  const text = input.trim();
  const t = fold(text);

  if (/^(resumo|como (estao|andam|vao) (as |minhas )?financas|minhas financas|financas|quanto (posso|tenho para|tenho pra|da pra) gastar|saldo)\b/.test(t) || /resumo financeiro/.test(t)) {
    return { kind: 'finance_summary' };
  }

  if (/^(meu dia|resumo do dia|o que tenho hoje|agenda (de )?hoje|como esta meu dia|hoje)\??$/.test(t)) return { kind: 'day_summary', when: 'today' };
  if (/^(o que tenho amanha|agenda (de )?amanha|meu dia amanha|amanha)\??$/.test(t)) return { kind: 'day_summary', when: 'tomorrow' };

  // água: "bebi 300 ml", "água 500", "+250ml de agua", "bebi 1 litro", "bebi 1,5 l"
  const water = /^(?:\+|bebi|tomei|agua|registrar agua|registra agua)\s*(?:de agua\s*)?(\d+(?:[.,]\d+)?)\s*(ml|l|litros?|copos?)?(?:\s*de agua)?$/.exec(t);
  if (water && (/agua/.test(t) || water[2])) {
    const n = Number(water[1]!.replace(',', '.'));
    const unit = water[2] ?? 'ml';
    const ml = unit.startsWith('l') ? n * 1000 : unit.startsWith('copo') ? n * 250 : n;
    if (ml > 0 && ml <= 5000) return { kind: 'water', ml: Math.round(ml) };
  }

  // gasto: "gastei 35,90 no mercado", "gastei R$ 120 com uber no nubank", "paguei 50 de farmácia"
  const exp = /^(?:gastei|paguei|comprei)\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s*(?:(?:no|na|em|com|de|do|da)\s+(.+?))?(?:\s+(?:no|na|pelo|pela|com o|com a|no cartao|na conta)\s+([^\s].*))?$/.exec(
    text.toLowerCase().normalize('NFC'),
  );
  if (exp) {
    const cents = money(exp[1]!);
    if (cents && cents > 0) {
      return { kind: 'expense', amountCents: cents, description: capitalize((exp[2] ?? 'Gasto').trim()).slice(0, 190), source: exp[3]?.trim() ?? null };
    }
  }

  return { kind: 'ai', text };
}

/** Escolhe a conta/cartão cujo nome mais combina com o que a usuária escreveu ("nubank", "itaú 7163"). */
export function matchSource<T extends { name: string }>(items: T[], hint: string | null): T | null {
  if (!hint) return null;
  const words = fold(hint).split(' ').filter((w) => w.length >= 2);
  let best: { item: T; score: number } | null = null;
  for (const item of items) {
    const n = fold(item.name);
    const score = words.filter((w) => n.includes(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best?.item ?? null;
}
