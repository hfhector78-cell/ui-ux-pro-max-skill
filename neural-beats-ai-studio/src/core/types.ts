import type { ScaleName } from './theory';

export type DrumVoice = 'kick' | 'snare' | 'clap' | 'hatC' | 'hatO' | 'perc';
export type BassVoice = '808' | 'sub' | 'saw';
export type MelodyVoice = 'pluck' | 'keys' | 'pad';
export type Voice = DrumVoice | BassVoice | MelodyVoice | 'sample' | 'synth';
export type TrackKind = 'drum' | 'bass' | 'melody' | 'sample';
export type { SynthPatch } from './synthPatch';

export const STEP_COUNTS = [16, 32, 64, 128] as const;

export interface Step {
  on: boolean;
  /** 0..1 */
  vel: number;
  /** MIDI-Note (Bass/Melodie; bei Drums ignoriert) */
  note: number;
  /** Trigger-Wahrscheinlichkeit 0..1 */
  prob: number;
  /** Microtiming in Steps, -0.5..0.5 */
  micro: number;
  /** Ratchet: 1..4 Wiederholungen innerhalb des Steps */
  ratchet: number;
  /** Notenlänge in Steps (Bass/Melodie) */
  len: number;
  /** Akkord: zusätzliche Intervalle in Halbtönen über `note` (Melodie/Bass), z. B. [3, 7] = Moll-Dreiklang */
  extra: number[];
}

export interface Mixer {
  /** Eingangsgain in dB */
  gain: number;
  eq: { low: number; mid: number; high: number };
  comp: { on: boolean; threshold: number; ratio: number };
  filter: { type: 'off' | 'lp' | 'hp'; freq: number };
  /** Kanal-Verzerrung 0..1 */
  dist: number;
  limiter: boolean;
  /** Chorus-Mix 0..1 */
  chorus: number;
  /** Stereobreite 0..2 (1 = unverändert, 0 = mono) */
  width: number;
  sendReverb: number;
  sendDelay: number;
  /** Sidechain-Ducking durch die Kick, 0..1 */
  sidechain: number;
}
export const defaultMixer = (): Mixer => ({
  gain: 0, eq: { low: 0, mid: 0, high: 0 }, comp: { on: false, threshold: -18, ratio: 3 }, filter: { type: 'off', freq: 8000 },
  dist: 0, limiter: false, chorus: 0, width: 1, sendReverb: 0, sendDelay: 0, sidechain: 0,
});

export interface Fx {
  reverb: { decay: number; level: number };
  delay: { division: '4n' | '8n' | '8nd' | '16n'; feedback: number; level: number };
}
export const defaultFx = (): Fx => ({ reverb: { decay: 2, level: 0.6 }, delay: { division: '8nd', feedback: 0.35, level: 0.5 } });

export interface Pad {
  trackId: string | null;
  /** MIDI-Note, die auf melodischen/Sample-Spuren gespielt wird (Slice = note − 36) */
  note: number;
}

export interface TrackParams {
  /** Stimmung in Halbtönen */
  tune: number;
  /** Decay-Multiplikator 0.25..2 */
  decay: number;
  /** Sättigung 0..1 */
  drive: number;
}

export const DNA_KEYS = ['energy', 'aggression', 'darkness', 'emotion', 'complexity', 'groove', 'melodic', 'atmosphere', 'experimental', 'bass', 'natural', 'minimal'] as const;
export type DnaKey = (typeof DNA_KEYS)[number];
/** Beat DNA: 0..100, 50 = neutral (Genre-Profil unverändert). */
export type Dna = Record<DnaKey, number>;
export const defaultDna = (): Dna => Object.fromEntries(DNA_KEYS.map((k) => [k, 50])) as Dna;

export interface Track {
  id: string;
  /** Gesperrt: weder Regeneration noch KI-Aktionen dürfen die Spur verändern. */
  locked: boolean;
  name: string;
  kind: TrackKind;
  voice: Voice;
  color: string;
  steps: Step[];
  /** Sample-Spuren: ID in der Sample-Bibliothek */
  sampleId?: string;
  /** Sample-Spuren: Slice-Grenzen in Sekunden (Chop); Note 36 + i spielt Slice i */
  slices?: number[];
  /** Sample-Spuren: Schleife über die Notenlänge (Loop-Punkte aus der Bibliothek) */
  loop?: boolean;
  /** Voice 'synth': Sound-Designer-Patch */
  patch?: import('./synthPatch').SynthPatch;
  mixer: Mixer;
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  params: TrackParams;
}

export const SECTION_KINDS = ['intro', 'verse', 'prehook', 'hook', 'chorus', 'bridge', 'breakdown', 'buildup', 'drop', 'outro'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

/** Songabschnitt (Pattern-Block): welche Spuren spielen, mit welchen (variierten) Patterns. */
export interface Section {
  id: string;
  kind: SectionKind;
  name: string;
  /** Länge in Takten (1..8) */
  bars: number;
  /** IDs der aktiven Spuren */
  tracks: string[];
  /** Abweichende Patterns je Spur (Pattern-Block). Länge = Vielfaches von 16 Steps, loopt innerhalb des Abschnitts. Fehlt ein Eintrag, gilt das Spur-Pattern. */
  patterns: Record<string, Step[]>;
  /** Velocity-Faktor des Abschnitts 0.3..1.3 */
  vel: number;
}

export const AUTOMATION_PARAMS = ['volume', 'filter', 'master'] as const;
export type AutomationParam = (typeof AUTOMATION_PARAMS)[number];
export interface AutomationPoint { /** Song-Position in 16tel-Steps */ t: number; /** volume/master: 0..1.5 (Faktor), filter: Hz (20..20000) */ v: number }
export interface AutomationLane {
  id: string;
  param: AutomationParam;
  /** Spur-ID (volume, filter) – bei 'master' ignoriert */
  trackId: string;
  points: AutomationPoint[];
}

export interface Project {
  version: 1;
  name: string;
  bpm: number;
  /** Swing als Verhältnis 0.5 (straight) … 0.75 */
  swing: number;
  genre: string;
  seed: number;
  key: { root: number; scale: ScaleName };
  masterVolume: number;
  /** Herkunft der Musikdaten – wird in der UI angezeigt */
  engine: 'local' | 'ai' | 'manual';
  dna: Dna;
  /** Genre-Gewichte (Fusion), z. B. { trap: 50, techno: 30 } */
  fusion: Record<string, number>;
  /** Akkordfolge als Skalenstufen pro Takt */
  progression: number[];
  fx: Fx;
  pads: Pad[];
  /** Song-Arrangement; leer = reiner Pattern-/Loop-Modus */
  arrangement: Section[];
  automation: AutomationLane[];
  tracks: Track[];
}

export const defaultStep = (): Step => ({ on: false, vel: 0.85, note: 36, prob: 1, micro: 0, ratchet: 1, len: 1, extra: [] });
