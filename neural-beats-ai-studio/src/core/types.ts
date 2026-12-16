import type { ScaleName } from './theory';

export type DrumVoice = 'kick' | 'snare' | 'clap' | 'hatC' | 'hatO' | 'perc';
export type BassVoice = '808' | 'sub' | 'saw';
export type MelodyVoice = 'pluck' | 'keys' | 'pad';
export type Voice = DrumVoice | BassVoice | MelodyVoice;
export type TrackKind = 'drum' | 'bass' | 'melody';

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
  volume: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  params: TrackParams;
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
  tracks: Track[];
}

export const defaultStep = (): Step => ({ on: false, vel: 0.85, note: 36, prob: 1, micro: 0, ratchet: 1, len: 1 });
