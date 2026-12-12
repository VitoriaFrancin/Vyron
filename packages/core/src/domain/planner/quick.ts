import { addDays, type CivilDate, civilToIso, weekday } from './time.ts';

export type QuickTask = { title: string; due_date: string | null; due_time: string | null; priority: number; matched: string[] };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const WEEKDAYS: Record<string, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const MONTHS: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

/**
 * Entende data, hora e prioridade escritas junto do título, como num app de tarefas:
 * "dentista amanhã 15h", "pagar luz dia 20", "reunião sexta às 9:30", "ligar pro banco hoje !!", "prova 12/01".
 * O que foi entendido sai do título. Datas sem ano vão para a próxima ocorrência (nunca para o passado).
 */
export function parseQuickTask(input: string, today: CivilDate, defaultDate: string | null): QuickTask {
  let text = ` ${input.trim()} `;
  const matched: string[] = [];
  let date: CivilDate | null = null;
  let time: string | null = null;
  let priority = 0;

  const take = (re: RegExp, fn: (m: RegExpExecArray) => boolean) => {
    const m = re.exec(fold(text));
    if (m && fn(m)) {
      matched.push(text.slice(m.index, m.index + m[0].length).trim());
      text = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length);
    }
  };

  // prioridade: "!!!", "!!", "!", "urgente"
  take(/\s(!{1,3})(?=\s)/, (m) => ((priority = Math.min(3, m[1]!.length)), true));
  take(/\s(urgente):?(?=\s)/, () => ((priority = 3), true));

  // hora: "15h", "15h30", "às 9", "as 9:30", "9:30", "às 18 horas"
  take(/\s(?:as\s+|a\s+partir\s+das\s+)?(\d{1,2})(?:h(\d{2})?|:(\d{2})|\s*horas?)(?=\s)/, (m) => {
    const h = Number(m[1]);
    const min = Number(m[2] ?? m[3] ?? 0);
    if (h > 23 || min > 59) return false;
    time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    return true;
  });
  if (!time) {
    take(/\sas\s+(\d{1,2})(?=\s)/, (m) => {
      const h = Number(m[1]);
      if (h > 23) return false;
      time = `${String(h).padStart(2, '0')}:00`;
      return true;
    });
  }

  // data
  take(/\s(hoje)(?=\s)/, () => ((date = today), true));
  if (!date) take(/\s(depois de amanha)(?=\s)/, () => ((date = addDays(today, 2)), true));
  if (!date) take(/\s(amanha)(?=\s)/, () => ((date = addDays(today, 1)), true));
  if (!date)
    take(/\s(?:na\s+|no\s+|nesta\s+|neste\s+|proxima\s+|proximo\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?(?=\s)/, (m) => {
      const target = WEEKDAYS[m[1]!]!;
      let diff = (target - weekday(today) + 7) % 7;
      if (diff === 0) diff = 7; // "sexta" dita numa sexta = a próxima
      date = addDays(today, diff);
      return true;
    });
  if (!date)
    take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => {
      const d = Number(m[1]);
      const mo = Number(m[2]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
      let y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : today.year;
      if (!m[3] && (mo < today.month || (mo === today.month && d < today.day))) y++;
      date = { year: y, month: mo, day: d };
      return true;
    });
  if (!date)
    take(/\s(?:dia\s+)(\d{1,2})(?:\s+de\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*)?(?=\s)/, (m) => {
      const d = Number(m[1]);
      if (d < 1 || d > 31) return false;
      let mo = m[2] ? MONTHS[m[2]]! : today.month;
      let y = today.year;
      if (!m[2] && d < today.day) mo++;
      if (mo > 12) ((mo = 1), y++);
      if (m[2] && (mo < today.month || (mo === today.month && d < today.day))) y++;
      date = { year: y, month: mo, day: d };
      return true;
    });

  const title = text.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim().replace(/^[-,;]\s*|\s*[-,;]$/g, '');
  const dueDate = date ? civilToIso(date) : time ? (defaultDate ?? civilToIso(today)) : defaultDate;
  return { title: title || input.trim(), due_date: dueDate, due_time: time, priority, matched };
}
