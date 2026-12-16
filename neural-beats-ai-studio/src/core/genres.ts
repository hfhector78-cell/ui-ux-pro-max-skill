import type { BassVoice, MelodyVoice } from './types';
import type { ScaleName } from './theory';

/**
 * Pattern-Notation (16 Zeichen = 1 Takt, 16tel):
 *   x = immer, o = 50 %, a = 25 %, . = nie
 */
export interface GenreProfile {
  id: string;
  label: string;
  bpm: [number, number];
  swing: number;
  scales: ScaleName[];
  /** Akkordfolgen als Skalenstufen (je Takt eine) */
  progressions: number[][];
  drums: { kick: string; snare: string; clap: string; hatC: string; hatO: string; perc: string };
  /** Wahrscheinlichkeit, dass ein Hi-Hat-Hit zum Ratchet/Roll wird */
  hatRoll: number;
  hatVelocity: number;
  bass: { voice: BassVoice; mode: 'kick' | string; octave: number; drive: number; decay: number };
  melody: { voice: MelodyVoice; density: number; octave: number; maxLen: number };
}

const P = (s: string): string => s;

/** Modulare Registry: neue Genres per registerGenre() hinzufügbar. */
const registry = new Map<string, GenreProfile>();
export const registerGenre = (g: GenreProfile): void => void registry.set(g.id, g);
export const getGenre = (id: string): GenreProfile => registry.get(id) ?? registry.get('trap')!;
export const listGenres = (): GenreProfile[] => [...registry.values()];

[
  {
    id: 'trap', label: 'Trap', bpm: [130, 150], swing: 0.5, scales: ['minor', 'phrygian', 'harmonicMinor'],
    progressions: [[0, 0, 5, 4], [0, 5, 3, 4], [0, 0, 2, 4]],
    drums: { kick: P('x......a..x.o...'), snare: P('........x.......'), clap: P('........x...a...'), hatC: P('xoxoxoxoxoxoxoxo'), hatO: P('..............o.'), perc: P('..a...a...a...a.') },
    hatRoll: 0.28, hatVelocity: 0.75,
    bass: { voice: '808', mode: 'kick', octave: 1, drive: 0.35, decay: 1.4 },
    melody: { voice: 'keys', density: 0.35, octave: 5, maxLen: 6 },
  },
  {
    id: 'drill', label: 'Drill', bpm: [138, 146], swing: 0.52, scales: ['minor', 'phrygian'],
    progressions: [[0, 0, 5, 6], [0, 3, 0, 4]],
    drums: { kick: P('x......x..x.a...'), snare: P('........x.....a.'), clap: P('........x.......'), hatC: P('x.x.xxx.x.x.xxx.'), hatO: P('...........o....'), perc: P('a..a..a...a.....') },
    hatRoll: 0.35, hatVelocity: 0.7,
    bass: { voice: '808', mode: 'kick', octave: 1, drive: 0.4, decay: 1.2 },
    melody: { voice: 'pluck', density: 0.3, octave: 5, maxLen: 4 },
  },
  {
    id: 'boombap', label: 'Boom Bap', bpm: [84, 96], swing: 0.6, scales: ['minor', 'dorian'],
    progressions: [[0, 3, 0, 4], [0, 5, 3, 4], [0, 2, 3, 4]],
    drums: { kick: P('x.....a.x.o.....'), snare: P('....x.......x...'), clap: P('................'), hatC: P('x.x.x.x.x.x.x.xo'), hatO: P('......a.......a.'), perc: P('....a.....a.....') },
    hatRoll: 0.04, hatVelocity: 0.6,
    bass: { voice: 'sub', mode: 'kick', octave: 1, drive: 0.1, decay: 1 },
    melody: { voice: 'keys', density: 0.4, octave: 5, maxLen: 6 },
  },
  {
    id: 'phonk', label: 'Phonk', bpm: [128, 145], swing: 0.52, scales: ['phrygian', 'minor', 'harmonicMinor'],
    progressions: [[0, 0, 5, 4], [0, 1, 0, 6]],
    drums: { kick: P('x..a..x...o.x...'), snare: P('....x.......x...'), clap: P('....x.......x...'), hatC: P('x.x.x.x.xxx.x.x.'), hatO: P('..o...o...o...o.'), perc: P('..a.a...a.a.a...') },
    hatRoll: 0.18, hatVelocity: 0.7,
    bass: { voice: '808', mode: 'kick', octave: 1, drive: 0.7, decay: 1.1 },
    melody: { voice: 'pluck', density: 0.45, octave: 5, maxLen: 3 },
  },
  {
    id: 'lofi', label: 'Lo-Fi', bpm: [70, 88], swing: 0.62, scales: ['dorian', 'minor', 'minorPent'],
    progressions: [[0, 3, 5, 4], [0, 5, 3, 6], [1, 4, 0, 0]],
    drums: { kick: P('x.....o..x.o....'), snare: P('....x.......x...'), clap: P('................'), hatC: P('x.x.x.x.x.x.x.xo'), hatO: P('..............a.'), perc: P('a.....a.....a...') },
    hatRoll: 0, hatVelocity: 0.45,
    bass: { voice: 'sub', mode: 'x.....x...x.....', octave: 1, drive: 0.05, decay: 1.2 },
    melody: { voice: 'keys', density: 0.3, octave: 5, maxLen: 8 },
  },
  {
    id: 'house', label: 'House', bpm: [120, 128], swing: 0.54, scales: ['minor', 'dorian'],
    progressions: [[0, 0, 5, 4], [0, 3, 5, 4]],
    drums: { kick: P('x...x...x...x...'), snare: P('................'), clap: P('....x.......x...'), hatC: P('a.a.a.a.a.a.a.a.'), hatO: P('..x...x...x...x.'), perc: P('...a...a...a...a') },
    hatRoll: 0, hatVelocity: 0.6,
    bass: { voice: 'saw', mode: '..x...x...x...x.', octave: 1, drive: 0.15, decay: 0.6 },
    melody: { voice: 'pluck', density: 0.4, octave: 5, maxLen: 2 },
  },
  {
    id: 'techno', label: 'Techno', bpm: [128, 140], swing: 0.5, scales: ['phrygian', 'minor'],
    progressions: [[0, 0, 0, 1], [0, 0, 5, 0]],
    drums: { kick: P('x...x...x...x...'), snare: P('................'), clap: P('....x.......x...'), hatC: P('a.a.a.a.a.a.a.a.'), hatO: P('..x...x...x...x.'), perc: P('a..a..a...a..a..') },
    hatRoll: 0, hatVelocity: 0.55,
    bass: { voice: 'saw', mode: '.xxx.xxx.xxx.xxx', octave: 1, drive: 0.3, decay: 0.45 },
    melody: { voice: 'pluck', density: 0.25, octave: 4, maxLen: 2 },
  },
  {
    id: 'dnb', label: 'Drum & Bass', bpm: [170, 176], swing: 0.5, scales: ['minor', 'phrygian'],
    progressions: [[0, 0, 5, 4], [0, 3, 0, 6]],
    drums: { kick: P('x.........x.....'), snare: P('....x.......x...'), clap: P('................'), hatC: P('x.x.x.x.x.x.x.x.'), hatO: P('......a.......o.'), perc: P('a..a..a.........') },
    hatRoll: 0.06, hatVelocity: 0.6,
    bass: { voice: 'saw', mode: 'x..x..x...x..x..', octave: 1, drive: 0.35, decay: 0.8 },
    melody: { voice: 'pad', density: 0.15, octave: 4, maxLen: 16 },
  },
  {
    id: 'reggaeton', label: 'Reggaeton', bpm: [90, 98], swing: 0.5, scales: ['minor', 'harmonicMinor'],
    progressions: [[0, 5, 3, 4], [0, 0, 5, 4]],
    drums: { kick: P('x...x...x...x...'), snare: P('...x..x....x..x.'), clap: P('................'), hatC: P('x.x.x.x.x.x.x.x.'), hatO: P('..............a.'), perc: P('...x..x....x..x.') },
    hatRoll: 0.03, hatVelocity: 0.55,
    bass: { voice: '808', mode: 'x..x..x.x..x..x.', octave: 1, drive: 0.2, decay: 0.9 },
    melody: { voice: 'pluck', density: 0.4, octave: 5, maxLen: 3 },
  },
  {
    id: 'afrobeat', label: 'Afrobeat', bpm: [96, 108], swing: 0.56, scales: ['dorian', 'minorPent', 'majorPent'],
    progressions: [[0, 3, 4, 3], [0, 4, 5, 3]],
    drums: { kick: P('x.....x..x......'), snare: P('....x.......x...'), clap: P('................'), hatC: P('x.xxx.xxx.xxx.xx'), hatO: P('......o.......o.'), perc: P('o..o..o..o..o...') },
    hatRoll: 0.05, hatVelocity: 0.55,
    bass: { voice: 'sub', mode: 'x..x..x..x..x...', octave: 1, drive: 0.1, decay: 1 },
    melody: { voice: 'pluck', density: 0.5, octave: 5, maxLen: 2 },
  },
  {
    id: 'oriental', label: 'Oriental', bpm: [88, 108], swing: 0.5, scales: ['phrygianDominant', 'harmonicMinor'],
    progressions: [[0, 0, 1, 0], [0, 1, 0, 6]],
    drums: { kick: P('x.......x.......'), snare: P('..a...x.....x...'), clap: P('................'), hatC: P('x.x.x.x.x.x.x.x.'), hatO: P('......a.......a.'), perc: P('a.x...x...x.a...') },
    hatRoll: 0.05, hatVelocity: 0.5,
    bass: { voice: 'sub', mode: 'x.......x...x...', octave: 1, drive: 0.1, decay: 1.1 },
    melody: { voice: 'pluck', density: 0.5, octave: 5, maxLen: 3 },
  },
].forEach((g) => registerGenre(g as GenreProfile));
