import { contextTool } from './context.ts';
import { habitTools } from './habits.ts';
import { plannerTools } from './planner.ts';
import type { ToolDef } from './tools.ts';

export * from './tools.ts';

/** Todas as ferramentas disponíveis. Saúde e finanças entram aqui só nas suas fases. */
export const ALL_TOOLS: ToolDef[] = [contextTool, ...plannerTools, ...habitTools];
