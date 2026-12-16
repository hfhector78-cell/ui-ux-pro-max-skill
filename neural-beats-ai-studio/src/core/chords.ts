import { SCALES, degreeToMidi } from './theory';
import type { Project, Step } from './types';

export const CHORDS = {
  keiner: [] as number[], maj: [4, 7], min: [3, 7], dim: [3, 6], sus2: [2, 7], sus4: [5, 7],
  maj7: [4, 7, 11], min7: [3, 7, 10], dom7: [4, 7, 10], power: [7, 12],
} as const;
export type ChordName = keyof typeof CHORDS;

/** Diatonischer Dreiklang über einer Note der Tonleiter (Intervalle über der Grundnote); [] wenn Note nicht in der Tonart. */
export function diatonicTriad(note: number, root: number, scale: keyof typeof SCALES): number[] {
  const s: readonly number[] = SCALES[scale];
  const pc = (((note - root) % 12) + 12) % 12;
  const deg = s.indexOf(pc);
  if (deg < 0) return [];
  const up = (d: number) => s[((deg + d) % s.length)] + 12 * Math.floor((deg + d) / s.length);
  return [up(2) - up(0), up(4) - up(0)];
}

/** Alle aktiven Noten einer Spur diatonisch harmonisieren. */
export function harmonize(p: Project, trackId: string): Project {
  return {
    ...p,
    tracks: p.tracks.map((t) => (t.id !== trackId || t.locked ? t : {
      ...t, steps: t.steps.map((s): Step => (s.on ? { ...s, extra: diatonicTriad(s.note, p.key.root, p.key.scale) } : s)),
    })),
  };
}

/** Ersetzt die Spur durch einen Akkord pro Takt aus der Projekt-Akkordfolge (Dreiklänge, ganze Takte). */
export function chordsFromProgression(p: Project, trackId: string, baseC = 60): Project {
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      if (t.id !== trackId || t.locked) return t;
      const steps = t.steps.map((s): Step => ({ ...s, on: false, extra: [] }));
      for (let bar = 0; bar * 16 < steps.length; bar++) {
        const note = degreeToMidi(p.key.root, p.key.scale, p.progression[bar % p.progression.length], baseC);
        steps[bar * 16] = { ...steps[bar * 16], on: true, note, vel: 0.7, len: 16, ratchet: 1, prob: 1, micro: 0, extra: diatonicTriad(note, p.key.root, p.key.scale) };
      }
      return { ...t, steps };
    }),
  };
}
