export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  minorPent: [0, 3, 5, 7, 10],
  majorPent: [0, 2, 4, 7, 9],
} as const;
export type ScaleName = keyof typeof SCALES;
export const SCALE_NAMES = Object.keys(SCALES) as ScaleName[];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const pitchClassName = (pc: number): string => NOTE_NAMES[((pc % 12) + 12) % 12];
export const noteName = (midi: number): string => `${pitchClassName(midi)}${Math.floor(midi / 12) - 1}`;
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Skalenstufe (0-basiert, auch negativ / > Skalenlänge) → MIDI-Note. baseC = MIDI-Nummer eines C. */
export function degreeToMidi(rootPc: number, scale: ScaleName, degree: number, baseC: number): number {
  const s = SCALES[scale];
  const oct = Math.floor(degree / s.length);
  const idx = ((degree % s.length) + s.length) % s.length;
  return baseC + rootPc + s[idx] + 12 * oct;
}

/** Nächste Skalenstufe zu einer MIDI-Note (für Transposition im Editor). */
export function stepInScale(midi: number, rootPc: number, scale: ScaleName, dir: 1 | -1): number {
  const s: readonly number[] = SCALES[scale];
  let m = midi;
  for (let i = 0; i < 13; i++) {
    m += dir;
    const rel = (((m - rootPc) % 12) + 12) % 12;
    if (s.includes(rel)) return m;
  }
  return midi + dir;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
