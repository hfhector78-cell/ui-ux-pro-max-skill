import { clamp } from './theory';
import type { Project, Step } from './types';

/**
 * Echtzeitaufnahme: schreibt einen Treffer an die (gebrochene) globale Step-Position `pos`.
 * quantize = true → exakt auf den nächsten Step; sonst Abweichung als Microtiming (±0.5 Step).
 */
export function recordHit(p: Project, trackId: string, pos: number, o: { vel: number; note: number; quantize: boolean }): Project {
  const t = p.tracks.find((x) => x.id === trackId);
  if (!t || t.locked) return p;
  const n = t.steps.length;
  const idx = Math.round(pos);
  const frac = pos - idx;
  const si = ((idx % n) + n) % n;
  const old = t.steps[si];
  const step: Step = {
    ...old, on: true, vel: clamp(+o.vel.toFixed(2), 0.05, 1), note: t.kind === 'drum' ? old.note : o.note,
    micro: o.quantize ? 0 : clamp(+frac.toFixed(3), -0.5, 0.5), ratchet: 1, prob: 1, len: old.on ? old.len : 1, extra: old.on && t.kind !== 'drum' ? old.extra : [],
  };
  return { ...p, engine: 'manual', tracks: p.tracks.map((x) => (x.id === trackId ? { ...x, steps: x.steps.map((s, i) => (i === si ? step : s)) } : x)) };
}

/** Nachträgliche Quantisierung: strength 0..1 zieht Microtiming zum Raster. */
export function quantizeTrack(p: Project, trackId: string, strength: number): Project {
  return {
    ...p, engine: 'manual',
    tracks: p.tracks.map((t) => (t.id !== trackId || t.locked ? t : { ...t, steps: t.steps.map((s) => ({ ...s, micro: +(s.micro * (1 - clamp(strength, 0, 1))).toFixed(3) })) })),
  };
}
