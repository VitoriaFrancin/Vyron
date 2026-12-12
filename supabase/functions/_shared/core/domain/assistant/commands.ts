import { parseBRL } from '../money/money.ts';

/**
 * Comandos que o Vyron resolve no próprio aparelho, sem IA: rápidos, sem custo e sem enviar dados sensíveis
 * (finanças e saúde nunca vão para as IAs gratuitas). O que não casar aqui segue para a IA do chat.
 */
export type ExpenseItem = { amountCents: number; description: string; category: string | null };

export type Command =
  | { kind: 'finance_summary' }
  | { kind: 'day_summary'; when: 'today' | 'tomorrow' }
  | { kind: 'water'; ml: number }
  | { kind: 'can_buy'; item: string; priceCents: number }
  | { kind: 'expense'; items: ExpenseItem[]; source: string | null }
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

  // "posso comprar um tênis de 380?", "posso comprar tênis por R$ 380", "posso gastar 200 num jantar?"
  const buy =
    /^(?:posso|da pra|dá pra|consigo)\s+comprar\s+(?:um|uma|uns|umas|o|a)?\s*(.+?)\s+(?:de|por|que custa|custando)\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\??$/i.exec(text) ??
    null;
  if (buy) {
    const cents = money(buy[2]!);
    if (cents) return { kind: 'can_buy', item: capitalize(buy[1]!.trim()), priceCents: cents };
  }
  const spend = /^(?:posso|da pra|dá pra)\s+gastar\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s*(?:(?:num|numa|no|na|em|com)\s+(.+?))?\??$/i.exec(text);
  if (spend) {
    const cents = money(spend[1]!);
    if (cents) return { kind: 'can_buy', item: capitalize((spend[2] ?? 'Gasto').trim()), priceCents: cents };
  }

  // água: "bebi 300 ml", "água 500", "+250ml de agua", "bebi 1 litro", "bebi 1,5 l"
  const water = /^(?:\+|bebi|tomei|agua|registrar agua|registra agua)\s*(?:de agua\s*)?(\d+(?:[.,]\d+)?)\s*(ml|l|litros?|copos?)?(?:\s*de agua)?$/.exec(t);
  if (water && (/agua/.test(t) || water[2])) {
    const n = Number(water[1]!.replace(',', '.'));
    const unit = water[2] ?? 'ml';
    const ml = unit.startsWith('l') ? n * 1000 : unit.startsWith('copo') ? n * 250 : n;
    if (ml > 0 && ml <= 5000) return { kind: 'water', ml: Math.round(ml) };
  }

  // gasto(s): "gastei 35,90 no mercado", "gastei 45 no almoço e 12 no uber no nubank", "paguei 50 de farmácia"
  const verb = /^(?:gastei|paguei|comprei)\s+(.+)$/i.exec(text.normalize('NFC'));
  if (verb) {
    const rest = verb[1]!.trim();
    // conta/cartão no fim vale para todos: "... no nubank", "... pelo itaú", "... no cartão 7163"
    let source: string | null = null;
    const parts = rest.split(/\s*(?:,\s+|\s+e\s+)(?=(?:r\$\s*)?\d)/i); // vírgula só separa se seguida de espaço (35,90 é decimal)
    const last = parts.at(-1) ?? '';
    const lastMatch = /^(?:r\$\s*)?[\d.,]+\s*(?:reais)?\s*(?:(?:no|na|em|com|de|do|da)\s+(.+?))?(?:\s+(?:no|na|pelo|pela|no cart[aã]o|na conta)\s+(.+))?$/i.exec(last);
    if (lastMatch?.[2]) {
      source = lastMatch[2].trim();
      parts[parts.length - 1] = last.slice(0, last.length - lastMatch[2].length).replace(/\s+(?:no|na|pelo|pela|no cart[aã]o|na conta)\s*$/i, '');
    }
    const items: ExpenseItem[] = [];
    for (const part of parts) {
      const m = /^(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s*(?:(?:no|na|em|com|de|do|da|nos|nas)\s+(.+))?$/i.exec(part.trim());
      if (!m) return { kind: 'ai', text };
      const cents = money(m[1]!);
      if (!cents || cents <= 0) return { kind: 'ai', text };
      const description = capitalize((m[2] ?? 'Gasto').trim()).slice(0, 190);
      items.push({ amountCents: cents, description, category: guessCategory(description) });
    }
    if (items.length) return { kind: 'expense', items, source };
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

// Palavra-chave → subcategoria (nomes da lista inicial de categorias do Vyron).
const CATEGORY_HINTS: [RegExp, string][] = [
  [/\b(ifood|delivery|rappi|ze delivery)\b/, 'Delivery'],
  [/\b(almoco|jantar|restaurante|lanche|lanchonete|cafe|cafeteria|pizza|hamburguer|sushi|bar)\b/, 'Restaurante'],
  [/\b(mercado|supermercado|feira|hortifruti|atacadao|assai)\b/, 'Mercado'],
  [/\b(padaria|pao)\b/, 'Padaria'],
  [/\b(uber|99|taxi|cabify|corrida)\b/, 'Aplicativo'],
  [/\b(gasolina|combustivel|etanol|posto|alcool)\b/, 'Combustível'],
  [/\b(onibus|metro|trem|passagem|bilhete unico)\b/, 'Transporte público'],
  [/\b(farmacia|remedio|drogaria)\b/, 'Farmácia'],
  [/\b(consulta|medico|dentista|exame)\b/, 'Consultas'],
  [/\b(netflix|spotify|disney|prime video|hbo|max|youtube|deezer|globoplay)\b/, 'Streaming'],
  [/\b(cinema|show|teatro|balada|festa)\b/, 'Saídas'],
  [/\b(academia|smartfit|crossfit)\b/, 'Academia'],
  [/\b(salao|cabelo|manicure|barbearia|estetica)\b/, 'Beleza'],
  [/\b(roupa|roupas|sapato|tenis|camisa|vestido)\b/, 'Roupas'],
  [/\b(aluguel)\b/, 'Aluguel'],
  [/\b(condominio)\b/, 'Condomínio'],
  [/\b(luz|energia|enel|cemig|cpfl)\b/, 'Luz'],
  [/\b(agua|sabesp)\b/, 'Água'],
  [/\b(internet|wifi|vivo fibra|claro net)\b/, 'Internet'],
  [/\b(curso|faculdade|mensalidade escolar)\b/, 'Cursos'],
  [/\b(livro|livros|kindle)\b/, 'Livros'],
  [/\b(viagem|hotel|airbnb|passagem aerea)\b/, 'Viagem'],
];

/** Sugere a subcategoria pelo texto do gasto (ou null). A usuária pode trocar antes de confirmar. */
export function guessCategory(description: string): string | null {
  const t = fold(description);
  for (const [re, name] of CATEGORY_HINTS) if (re.test(t)) return name;
  return null;
}
