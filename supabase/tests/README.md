# Testes do banco (pgTAP)

`database/*.test.sql` roda no CI (job **Banco**) com `supabase db start` + `supabase test db`.
Cobrem RLS e as regras "a IA propõe, só o app confirma" (claim `client_id` dos tokens OAuth).
