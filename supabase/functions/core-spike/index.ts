// Spike da Fase 0: prova que @vyron/core roda sem alterações no Deno das Edge Functions.
// Resultado (2026-12-01): HTTP 200, mesmos valores do app. Pode ser removida na Fase 1.
import { formatBRL, parseBRL, splitInstallments } from '../_shared/core/index.ts';

Deno.serve(() => {
  const cents = parseBRL('1.234,56');
  const body = {
    runtime: `Deno ${Deno.version.deno}`,
    parse: cents,
    format: cents === null ? null : formatBRL(cents),
    installments: splitInstallments(10000, 3),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
});
