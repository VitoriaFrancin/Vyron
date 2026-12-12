-- Hábitos no estilo HabitNow: ícone e cor por hábito e nota por dia.
-- Ícone e cor são chaves de listas fixas do app (nada de texto livre ou URL).
alter table public.habits
  add column icon text check (icon is null or icon ~ '^[a-z][a-z0-9-]{0,29}$'),
  add column color text check (color is null or color ~ '^[a-z]{1,16}$');

-- Nota do dia (ex.: "li 20 páginas no ônibus"). Um registro pode ter nota com valor 0 (dia não cumprido com observação).
alter table public.habit_logs
  add column note text check (note is null or char_length(note) between 1 and 500);
