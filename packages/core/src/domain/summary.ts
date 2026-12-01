/** Dados do dia para o resumo (sem IA ou como entrada para a IA). */
export type DayData = {
  name: string | null;
  greeting: string;
  agenda: { title: string; time: string | null }[]; // time null = dia inteiro
  overdue: number;
  tasksToday: string[];
  habitsDue: number;
  routines: string[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`);

/** Resumo curto calculado localmente (sem IA). */
export function localDaySummary(d: DayData): string {
  const parts: string[] = [`${d.greeting}${d.name ? `, ${d.name}` : ''}.`];
  if (d.agenda.length) {
    const first = d.agenda.find((a) => a.time) ?? d.agenda[0]!;
    parts.push(
      `Hoje você tem ${plural(d.agenda.length, 'compromisso', 'compromissos')}` +
        (first.time ? `, começando com ${first.title} às ${first.time}.` : `: ${first.title}.`),
    );
  } else parts.push('Sua agenda está livre hoje.');
  if (d.tasksToday.length) parts.push(`${plural(d.tasksToday.length, 'tarefa', 'tarefas')} para hoje: ${list(d.tasksToday.slice(0, 3))}${d.tasksToday.length > 3 ? '…' : '.'}`);
  if (d.overdue) parts.push(`${plural(d.overdue, 'tarefa atrasada', 'tarefas atrasadas')} pedindo atenção.`);
  if (d.routines.length || d.habitsDue) {
    const bits = [d.routines.length ? `rotina ${list(d.routines)}` : '', d.habitsDue ? plural(d.habitsDue, 'hábito', 'hábitos') : ''].filter(Boolean);
    parts.push(`No ritmo do dia: ${bits.join(' e ')}.`);
  }
  return parts.join(' ');
}
