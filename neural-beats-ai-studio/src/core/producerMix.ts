import { clamp } from './theory';
import { defaultMixer, type Dna, type Mixer, type Track } from './types';

/**
 * „Produzierter“ Grundmix für frisch erzeugte Spuren: Jede Rolle bekommt Kompression, EQ, Sättigung, Breite,
 * Sends und Sidechain, statt mit neutralen Reglern zu starten. Alles ist normaler Mixer-Zustand (manuell änderbar,
 * von der Mix-Analyse messbar); Beat DNA verschiebt die Werte (Aggressivität → Sättigung, Atmosphäre → Hall, …).
 */
export function producerMixer(t: Track, dna: Dna): Mixer {
  const d = (k: keyof Dna): number => (dna[k] - 50) / 50; // −1..1
  const m = defaultMixer();
  const sat = (base: number): number => +clamp(base + 0.12 * d('aggression') + 0.06 * d('bass'), 0, 0.6).toFixed(2);
  const verb = (base: number): number => +clamp(base + 0.15 * d('atmosphere') - 0.05 * d('minimal'), 0, 0.7).toFixed(2);
  const bright = (db: number): number => Math.round(clamp(db - 2 * d('darkness'), -6, 6));

  switch (t.voice) {
    case 'kick':
      return { ...m, comp: { on: true, threshold: -16, ratio: 4 }, eq: { low: 2, mid: -2, high: bright(1) }, dist: sat(0.06), limiter: true };
    case 'snare':
      return { ...m, comp: { on: true, threshold: -18, ratio: 3.5 }, eq: { low: 0, mid: 1, high: bright(2) }, dist: sat(0.1), sendReverb: verb(0.16), limiter: true };
    case 'clap':
      return { ...m, eq: { low: -2, mid: 1, high: bright(1) }, width: 1.35, sendReverb: verb(0.22), dist: sat(0.04) };
    case 'hatC':
      return { ...m, filter: { type: 'hp', freq: 450 }, eq: { low: 0, mid: 0, high: bright(1) }, width: 1.4, sendDelay: 0.06 };
    case 'hatO':
      return { ...m, filter: { type: 'hp', freq: 550 }, eq: { low: 0, mid: 0, high: bright(1) }, width: 1.4, sendReverb: verb(0.14), sidechain: 0.25 };
    case '808':
    case 'sub':
      return { ...m, comp: { on: true, threshold: -20, ratio: 4 }, eq: { low: 2, mid: -2, high: 0 }, filter: { type: 'lp', freq: 7000 }, dist: sat(0.2), width: 0, sidechain: 0.5, limiter: true };
    case 'saw':
      return { ...m, comp: { on: true, threshold: -20, ratio: 3 }, eq: { low: 1, mid: 0, high: 0 }, filter: { type: 'lp', freq: 5500 }, dist: sat(0.12), width: 0.4, sidechain: 0.5, limiter: true };
    case 'pad':
      return { ...m, filter: { type: 'hp', freq: 140 }, eq: { low: -1, mid: -1, high: bright(0) }, chorus: 0.3, width: 1.6, sendReverb: verb(0.35), sendDelay: 0.1, sidechain: 0.4 };
    case 'pluck':
    case 'keys':
      return { ...m, filter: { type: 'hp', freq: 160 }, eq: { low: -1, mid: -1, high: bright(0) }, chorus: 0.2, width: 1.4, sendReverb: verb(0.25), sendDelay: 0.18, sidechain: 0.3 };
    default:
      return m;
  }
}

export function applyProducerMix(tracks: Track[], dna: Dna): void {
  for (const t of tracks) t.mixer = producerMixer(t, dna);
}
