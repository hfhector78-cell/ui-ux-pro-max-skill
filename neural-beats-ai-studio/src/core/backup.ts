import type { SampleMeta } from '../audio/samples';
import { validateProject } from './validate';
import type { Project } from './types';

/** Backup-Bundle: Projekt + alle referenzierten Samples (16-Bit-WAV als Base64) – schließt die Lücke „Samples nicht in der Projektdatei“. */
export interface Backup { format: 'neural-beats-backup'; version: 1; created: string; project: Project; samples: { meta: SampleMeta; wavBase64: string }[] }

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function makeBackup(project: Project, samples: { meta: SampleMeta; wav: Uint8Array }[]): string {
  const used = new Set(project.tracks.map((t) => t.sampleId).filter(Boolean));
  const b: Backup = {
    format: 'neural-beats-backup', version: 1, created: new Date().toISOString(), project,
    samples: samples.filter((s) => used.has(s.meta.id)).map((s) => ({ meta: s.meta, wavBase64: toBase64(s.wav) })),
  };
  return JSON.stringify(b);
}

const ID = /^[\w-]{1,64}$/;
/** Liest ein Backup (untrusted). Gibt auch ein reines Projekt-JSON zurück (ohne Samples). */
export function readBackup(text: string): { ok: true; project: Project; samples: { meta: SampleMeta; wav: Uint8Array }[]; warnings: string[] } | { ok: false; errors: string[] } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, errors: ['Keine gültige JSON-Datei'] }; }
  const o = raw as Record<string, unknown>;
  const isBackup = o && typeof o === 'object' && o.format === 'neural-beats-backup';
  const v = validateProject(isBackup ? o.project : raw);
  if (!v.ok) return v;
  const samples: { meta: SampleMeta; wav: Uint8Array }[] = [];
  const warnings = [...v.warnings];
  if (isBackup && Array.isArray(o.samples)) {
    for (const s of (o.samples as unknown[]).slice(0, 200)) {
      const r = s as { meta?: SampleMeta; wavBase64?: unknown };
      if (!r?.meta || typeof r.meta.id !== 'string' || !ID.test(r.meta.id) || typeof r.wavBase64 !== 'string' || r.wavBase64.length > 120_000_000) { warnings.push('Ungültiges Sample übersprungen'); continue; }
      try { samples.push({ meta: r.meta, wav: fromBase64(r.wavBase64) }); } catch { warnings.push(`Sample ${r.meta.id} nicht lesbar`); }
    }
  }
  return { ok: true, project: v.project, samples, warnings };
}
