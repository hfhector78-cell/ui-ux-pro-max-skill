import { sanitizeActions, type Action } from '../core/actions';
import { summarizeProject } from '../core/summary';
import type { Project } from '../core/types';

export interface AiAnswer { reply: string; actions: Action[]; warnings: string[] }

export async function checkAi(): Promise<boolean> {
  try {
    const r = await fetch('/api/health');
    return r.ok && (await r.json()).ai === true;
  } catch {
    return false;
  }
}

/** Fragt den Claude-Producer über das Backend (kein Schlüssel im Browser). Antwort wird client-seitig erneut validiert. */
export async function askClaude(message: string, project: Project, history: { role: 'user' | 'assistant'; content: string }[]): Promise<AiAnswer> {
  const r = await fetch('/api/producer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message, summary: summarizeProject(project), history }),
    signal: AbortSignal.timeout(70_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message ?? `Backend-Fehler ${r.status}`);
  const s = sanitizeActions(j.actions);
  return { reply: String(j.reply ?? ''), actions: s.actions, warnings: s.warnings };
}
