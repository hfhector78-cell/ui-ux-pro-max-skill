import { noteName } from './theory';
import type { Project } from './types';

/** Kompakte, KI-taugliche Projektbeschreibung (spart Token; enthält nur Musikdaten). */
export function summarizeProject(p: Project): Record<string, unknown> {
  return {
    bpm: p.bpm, swing: +p.swing.toFixed(3), genre: p.genre, fusion: p.fusion, seed: p.seed,
    key: { root: p.key.root, scale: p.key.scale }, progression: p.progression, dna: p.dna, steps: p.tracks[0]?.steps.length ?? 16,
    arrangement: p.arrangement.map((s) => ({ id: s.id, kind: s.kind, bars: s.bars, tracks: s.tracks, vel: +s.vel.toFixed(2) })),
    tracks: p.tracks.map((t) => ({
      id: t.id, kind: t.kind, voice: t.voice, locked: t.locked, mute: t.mute, volume: +t.volume.toFixed(2), params: t.params,
      // Drums: 'x' = Hit, '.' = leer. Bass/Melodie: "Index:Note" je aktivem Step.
      pattern: t.kind === 'drum'
        ? t.steps.map((s) => (s.on ? 'x' : '.')).join('')
        : t.steps.map((s, i) => (s.on ? `${i}:${noteName(s.note)}` : null)).filter(Boolean).join(' '),
    })),
  };
}
