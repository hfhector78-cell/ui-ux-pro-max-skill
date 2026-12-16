import { getGenre, type GenreProfile } from './genres';
import { pick, type Rng } from './rng';
import type { ScaleName } from './theory';
import { clamp } from './theory';
import type { BassVoice, Dna, MelodyVoice } from './types';

export type DrumName = 'kick' | 'snare' | 'clap' | 'hatC' | 'hatO' | 'perc';
export const DRUM_NAMES: DrumName[] = ['kick', 'snare', 'clap', 'hatC', 'hatO', 'perc'];

/** Aufgelöstes Profil: Patterns als Wahrscheinlichkeiten pro 16tel (statt Strings) – Basis für Fusion und DNA. */
export interface ResolvedProfile {
  id: string;
  label: string;
  bpm: [number, number];
  swing: number;
  scales: ScaleName[];
  progressions: number[][];
  drums: Record<DrumName, number[]>;
  hatRoll: number;
  hatVelocity: number;
  bass: { voice: BassVoice; mode: 'kick' | number[]; octave: number; drive: number; decay: number };
  melody: { voice: MelodyVoice; density: number; octave: number; maxLen: number };
}

const W: Record<string, number> = { x: 1, o: 0.5, a: 0.25, '.': 0 };
const parse = (p: string): number[] => Array.from({ length: 16 }, (_, i) => W[p[i] ?? '.'] ?? 0);

export function resolve(g: GenreProfile): ResolvedProfile {
  const drums = {} as Record<DrumName, number[]>;
  for (const n of DRUM_NAMES) drums[n] = parse(g.drums[n]);
  return {
    id: g.id, label: g.label, bpm: [...g.bpm], swing: g.swing, scales: [...g.scales],
    progressions: g.progressions.map((p) => [...p]), drums, hatRoll: g.hatRoll, hatVelocity: g.hatVelocity,
    bass: { ...g.bass, mode: g.bass.mode === 'kick' ? 'kick' : parse(g.bass.mode) },
    melody: { ...g.melody },
  };
}

function weightedPick<T>(rng: Rng, entries: [T, number][]): T {
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = rng() * total;
  for (const [v, w] of entries) { r -= w; if (r < 0) return v; }
  return entries[entries.length - 1][0];
}

/** Genre Fusion: Drum-Wahrscheinlichkeiten werden gewichtet gemittelt, Klangcharakter-Entscheidungen (Bass-/Melodie-Stimme, Skala, Akkordfolge) gewichtet gezogen. */
export function blendProfiles(weights: Record<string, number>, rng: Rng): ResolvedProfile {
  const entries = Object.entries(weights).filter(([id, w]) => w > 0 && Number.isFinite(w) && id.length > 0);
  const known = entries.map(([id, w]) => [getGenre(id), w] as [GenreProfile, number]);
  if (known.length === 0) return resolve(getGenre('trap'));
  if (known.length === 1) return resolve(known[0][0]);
  const total = known.reduce((a, [, w]) => a + w, 0);
  const res = known.map(([g, w]) => [resolve(g), w / total] as [ResolvedProfile, number]);
  const avg = (f: (p: ResolvedProfile) => number) => res.reduce((a, [p, w]) => a + f(p) * w, 0);
  const drums = {} as Record<DrumName, number[]>;
  for (const n of DRUM_NAMES) drums[n] = Array.from({ length: 16 }, (_, i) => +avg((p) => p.drums[n][i]).toFixed(3));
  const bassSrc = weightedPick(rng, res.map(([p, w]) => [p, w] as [ResolvedProfile, number]));
  const melSrc = weightedPick(rng, res.map(([p, w]) => [p, w] as [ResolvedProfile, number]));
  const scaleSrc = weightedPick(rng, res.map(([p, w]) => [p, w] as [ResolvedProfile, number]));
  return {
    id: 'fusion',
    label: [...known].sort((a, b) => b[1] - a[1]).map(([g, w]) => `${g.label} ${Math.round((w / total) * 100)}%`).join(' + '),
    bpm: [Math.round(avg((p) => p.bpm[0])), Math.round(avg((p) => p.bpm[1]))],
    swing: avg((p) => p.swing),
    scales: scaleSrc.scales, progressions: scaleSrc.progressions,
    drums, hatRoll: avg((p) => p.hatRoll), hatVelocity: avg((p) => p.hatVelocity),
    bass: { ...bassSrc.bass, drive: avg((p) => p.bass.drive), decay: avg((p) => p.bass.decay) },
    melody: { ...melSrc.melody, density: avg((p) => p.melody.density) },
  };
}

/** amt > 0: Nicht-Kern-Hits (Gewicht < 1) häufiger, optional Geisternoten auf leeren Steps; amt < 0: seltener. Kern-Hits (1) bleiben. */
function boost(w: number[], amt: number, floor = 0): number[] {
  if (amt === 0) return w;
  return w.map((x) => {
    if (x >= 1) return x;
    if (amt > 0) return Math.min(1, x + (1 - x) * amt * 0.6 + (x === 0 ? floor * amt : 0));
    return Math.max(0, x * (1 + amt));
  });
}

const DARK: ScaleName[] = ['phrygian', 'phrygianDominant', 'harmonicMinor', 'minor'];
const BRIGHT: ScaleName[] = ['major', 'dorian', 'majorPent'];
const SAD: ScaleName[] = ['minor', 'dorian', 'harmonicMinor', 'minorPent'];

/** Wendet Beat DNA auf das Profil an. Alle Regler stehen bei 50 neutral (Identität). */
export function applyDna(base: ResolvedProfile, dna: Dna): ResolvedProfile {
  const d = (k: keyof Dna) => (dna[k] - 50) / 50;
  const p: ResolvedProfile = {
    ...base, bpm: [...base.bpm], scales: [...base.scales],
    drums: { ...base.drums }, bass: { ...base.bass }, melody: { ...base.melody },
  };
  const energy = d('energy'), aggr = d('aggression'), dark = d('darkness'), emo = d('emotion');
  const cx = d('complexity'), grv = d('groove'), mel = d('melodic'), atm = d('atmosphere');
  const exp = d('experimental'), bas = d('bass'), min = d('minimal');

  p.bpm = [Math.round(p.bpm[0] * (1 + 0.08 * energy)), Math.round(p.bpm[1] * (1 + 0.08 * energy))];
  p.hatVelocity = clamp(p.hatVelocity + 0.12 * energy + 0.08 * aggr, 0.2, 1);
  p.drums.hatC = boost(p.drums.hatC, 0.5 * energy, 0.2);
  p.drums.perc = boost(p.drums.perc, 0.3 * energy, 0.2);
  p.drums.kick = boost(p.drums.kick, 0.25 * energy, 0.1);

  // Komplexität: Geisternoten und Rolls; Minimalismus: Ausdünnen (negativ = Maximalismus)
  const dens = cx - min;
  p.drums.kick = boost(p.drums.kick, dens * 0.7, 0.12);
  p.drums.snare = boost(p.drums.snare, dens * 0.6, 0.1);
  p.drums.hatC = boost(p.drums.hatC, dens, 0.2);
  p.drums.hatO = boost(p.drums.hatO, dens * 0.8 + 0.4 * atm, 0.12);
  p.drums.perc = boost(p.drums.perc, dens, 0.2);
  p.hatRoll = clamp(p.hatRoll + 0.22 * cx + 0.15 * aggr + 0.2 * exp, 0, 0.85);

  p.swing = clamp(p.swing + 0.08 * grv, 0.5, 0.75);

  p.bass.drive = clamp(p.bass.drive + 0.4 * aggr + 0.3 * bas, 0, 1);
  p.bass.decay = clamp(p.bass.decay * (1 + 0.4 * bas), 0.25, 2);

  if (dark > 0.3) { const s = p.scales.filter((x) => DARK.includes(x)); p.scales = s.length ? s : ['phrygian', 'minor']; }
  if (dark < -0.3) { const s = p.scales.filter((x) => BRIGHT.includes(x)); p.scales = s.length ? s : ['dorian', 'major']; }
  if (emo > 0.3) { const s = p.scales.filter((x) => SAD.includes(x)); p.scales = s.length ? s : ['minor', 'dorian']; }
  if (dark > 0.6) p.melody.octave = Math.max(3, p.melody.octave - 1);
  if (dark < -0.6) p.melody.octave = Math.min(6, p.melody.octave + 1);
  p.melody.maxLen = Math.max(1, Math.round(p.melody.maxLen * (1 + 0.8 * emo)));
  if (emo > 0.5) p.melody.voice = 'keys';
  if (atm > 0.5) { p.melody.voice = 'pad'; p.melody.maxLen = Math.max(p.melody.maxLen, 12); }
  p.melody.density = mel <= -0.9 ? 0 : clamp(p.melody.density * (1 + 0.9 * mel) * (1 - 0.7 * Math.max(0, min)) * (atm > 0.5 ? 0.6 : 1) + 0.08 * emo, 0, 1);
  return p;
}

export const pickScale = (p: ResolvedProfile, rng: Rng): ScaleName => pick(rng, p.scales);
