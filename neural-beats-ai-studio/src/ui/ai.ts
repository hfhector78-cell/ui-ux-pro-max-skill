import { cleanPatch, type SynthPatch } from '../core/synthPatch';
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

export interface SoundAnswer { name: string; kind: 'drum' | 'bass' | 'melody'; patch: SynthPatch; reply: string }

/** Fragt Claude nach einem Synth-Patch (Parameter, kein Audio). Die Antwort wird client-seitig geklemmt (cleanPatch). */
export async function askSound(message: string): Promise<SoundAnswer> {
  const r = await fetch('/api/sound', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
    signal: AbortSignal.timeout(70_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message ?? `Backend-Fehler ${r.status}`);
  return { name: String(j.name ?? 'Sound'), kind: j.kind === 'drum' || j.kind === 'bass' ? j.kind : 'melody', patch: cleanPatch(j.patch), reply: String(j.reply ?? '') };
}
