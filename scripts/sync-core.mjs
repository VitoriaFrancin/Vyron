// Copia packages/core/src para supabase/functions/_shared/core (sem testes).
// As Edge Functions (Deno) importam dessa cópia. O CI falha se a cópia estiver desatualizada.
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'packages/core/src');
const dest = join(root, 'supabase/functions/_shared/core');

rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true, filter: (path) => !path.endsWith('.test.ts') });
console.log(`core sincronizado em ${dest}`);
