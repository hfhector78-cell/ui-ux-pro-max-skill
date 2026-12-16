import { parametricGenerator, registerPlugin, listGenerators } from '../core/plugins';
import { designFromText, type SynthPatch } from '../core/synthPatch';
import { playPatch } from './synth';

/** Rendert einen Patch offline (eine Note/ein Hit) → Kanäle. `note` null = One-Shot nach Patch-Tonhöhe (Drum). */
export async function renderPatch(patch: SynthPatch, o: { seconds?: number; sampleRate?: number; note?: number; drum?: boolean } = {}): Promise<Float32Array[]> {
  const sr = o.sampleRate ?? 44100;
  const seconds = o.seconds ?? Math.min(6, Math.max(0.3, patch.amp.a + patch.amp.d + patch.amp.r + (o.drum ? 0 : 0.5)));
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
  const g = ctx.createGain();
  g.connect(ctx.destination);
  playPatch(ctx, g, patch, 0, 0.9, o.note ?? 48, Math.max(0.2, seconds - patch.amp.r - 0.05), { key: 'render', drum: o.drum ?? false });
  const b = await ctx.startRendering();
  return [b.getChannelData(0), b.getChannelData(1)];
}

let done = false;
/** Registriert den eingebauten (parametrischen) Anbieter einmalig über die Plugin-Schnittstelle. */
export function ensureBuiltinGenerators(): void {
  if (done || listGenerators().some((g) => g.id === 'parametric-synth')) return;
  done = true;
  registerPlugin({ id: 'builtin-synth', name: 'Eingebauter Synth', version: '1.0.0', generators: [parametricGenerator((p, s, sr) => renderPatch(p, { seconds: s, sampleRate: sr }), designFromText)] });
}
