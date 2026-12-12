-- Modo fila: os treinos com dia marcado viram uma sequência (1 → 2 → 3). Faltar não pula treino; ele vai
-- para o próximo dia em que a usuária treinar.
alter table public.workout_settings add column rotation boolean not null default false;
