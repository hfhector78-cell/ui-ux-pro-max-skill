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

export interface Track {
  id: string;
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
  engine: 'local' | 'manual';
  tracks: Track[];
}

export const defaultStep = (): Step => ({ on: false, vel: 0.85, note: 36, prob: 1, micro: 0, ratchet: 1, len: 1 });
