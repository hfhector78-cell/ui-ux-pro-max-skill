import { getGenre, type GenreProfile } from './genres';
import { hashString, mulberry32, pick, rangeInt, type Rng } from './rng';
import { SCALES, degreeToMidi, type ScaleName } from './theory';
import { defaultStep, type Project, type Step, type Track, type Voice } from './types';

export interface GenerateOptions {
  genre: string;
  seed: number;
  /** 16 | 32 | 64 | 128 */
  steps?: number;
  bpm?: number;
}

const BAR = 16;
const WEIGHT: Record<string, number> = { x: 1, o: 0.5, a: 0.25, '.': 0 };
const parse = (p: string): number[] => Array.from({ length: BAR }, (_, i) => WEIGHT[p[i] ?? '.'] ?? 0);

const emptySteps = (n: number): Step[] => Array.from({ length: n }, defaultStep);

/** Jede Spur bekommt einen eigenen RNG-Strom => Änderungen an einer Spur verschieben die anderen nicht. */
const streamFor = (seed: number, name: string): Rng => mulberry32((seed ^ hashString(name)) >>> 0);

function drumSteps(profile: GenreProfile, name: keyof GenreProfile['drums'], seed: number, total: number): Step[] {
  const weights = parse(profile.drums[name]);
  const rng = streamFor(seed, name);
  const bars = total / BAR;
  const steps = emptySteps(total);
  for (let bar = 0; bar < bars; bar++) {
    const lastBar = bars > 1 && bar === bars - 1;
    for (let i = 0; i < BAR; i++) {
      const s = steps[bar * BAR + i];
      const w = weights[i];
      let hit = w >= 1 || (w > 0 && rng() < w);
      // Fill im letzten Takt: Snare/Clap-Run, dichtere Hats
      if (lastBar && i >= 12 && (name === 'snare' || name === 'hatC') && rng() < 0.5) hit = true;
      if (!hit) continue;
      s.on = true;
      const accent = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.85 : 0.7;
      const base = name === 'hatC' || name === 'hatO' ? profile.hatVelocity : name === 'perc' ? 0.6 : 0.95;
      s.vel = Math.min(1, +(base * (name === 'hatC' ? accent : 1) * (0.92 + rng() * 0.08)).toFixed(2));
      if (name === 'hatC' && rng() < profile.hatRoll) s.ratchet = pick(rng, [2, 3, 4]);
      if (lastBar && i >= 12 && name === 'hatC') s.ratchet = Math.max(s.ratchet, 3);
    }
  }
  // Ghost-/Zusatzhits wirken ohne Probability stabiler; nur Hats bekommen leichte Wahrscheinlichkeit
  if (name === 'hatC') steps.forEach((s, i) => { if (s.on && i % 2 === 1) s.prob = 0.85; });
  return steps;
}

function bassSteps(profile: GenreProfile, kick: Step[], root: number, scale: ScaleName, prog: number[], seed: number, total: number): Step[] {
  const rng = streamFor(seed, 'bass');
  const steps = emptySteps(total);
  const kickMode = profile.bass.mode === 'kick';
  const patW = kickMode ? [] : parse(profile.bass.mode);
  const baseC = 12 * (profile.bass.octave + 1);
  for (let bar = 0; bar < total / BAR; bar++) {
    const deg = prog[bar % prog.length];
    const hits: number[] = [];
    for (let i = 0; i < BAR; i++) {
      const hit = kickMode ? kick[bar * BAR + i].on || (i % 4 === 3 && rng() < 0.12) : patW[i] >= 1 || rng() < patW[i];
      if (hit) hits.push(i);
    }
    if (hits.length === 0) hits.push(0);
    hits.forEach((i, k) => {
      const next = hits[k + 1] ?? BAR;
      const s = steps[bar * BAR + i];
      // Quinte / Oktave als Variation, Grundton bleibt Anker
      const r = rng();
      const d = deg + (i !== 0 && r < 0.12 ? 4 : 0);
      s.on = true;
      s.note = degreeToMidi(root, scale, d, baseC) + (i !== 0 && r > 0.93 ? 12 : 0);
      s.vel = i === 0 ? 1 : 0.85;
      s.len = Math.max(1, Math.min(8, next - i));
    });
  }
  return steps;
}

function melodySteps(profile: GenreProfile, root: number, scale: ScaleName, prog: number[], seed: number, total: number): Step[] {
  const rng = streamFor(seed, 'melody');
  const steps = emptySteps(total);
  const baseC = 12 * (profile.melody.octave + 1);
  const scaleLen = SCALES[scale].length;
  let prev = 0;
  for (let bar = 0; bar < total / BAR; bar++) {
    const chord = prog[bar % prog.length];
    const hits: number[] = [];
    for (let i = 0; i < BAR; i++) {
      const w = (i % 4 === 0 ? 0.75 : i % 2 === 0 ? 0.4 : 0.15) * profile.melody.density * 2;
      if ((i === 0 && profile.melody.density > 0) || rng() < w) hits.push(i);
    }
    hits.forEach((i, k) => {
      const next = hits[k + 1] ?? BAR;
      const strong = i % 4 === 0 || k === hits.length - 1;
      let d: number;
      if (strong) d = chord + pick(rng, [0, 2, 4]); // Akkordton
      else d = prev + pick(rng, [-2, -1, -1, 1, 1, 2]); // Schrittweise Bewegung
      d = Math.max(chord - 3, Math.min(chord + scaleLen, d));
      prev = d;
      const s = steps[bar * BAR + i];
      s.on = true;
      s.note = degreeToMidi(root, scale, d, baseC);
      s.vel = +(0.6 + rng() * 0.3 + (i % 4 === 0 ? 0.1 : 0)).toFixed(2);
      s.len = Math.max(1, Math.min(profile.melody.maxLen, next - i));
    });
  }
  return steps;
}

const track = (id: string, name: string, kind: Track['kind'], voice: Voice, color: string, steps: Step[], extra: Partial<Track> = {}): Track => ({
  id, name, kind, voice, color, steps, volume: 0.8, pan: 0, mute: false, solo: false,
  params: { tune: 0, decay: 1, drive: 0 }, ...extra,
});

export function generateProject(opts: GenerateOptions): Project {
  const profile = getGenre(opts.genre);
  const total = opts.steps ?? 16;
  if (total % BAR !== 0) throw new Error('steps muss ein Vielfaches von 16 sein');
  const seed = opts.seed >>> 0;
  const rng = mulberry32(seed);
  const bpm = opts.bpm ?? rangeInt(rng, profile.bpm[0], profile.bpm[1]);
  const scale = pick(rng, profile.scales);
  const root = rangeInt(rng, 0, 11);
  const prog = pick(rng, profile.progressions);

  const kick = drumSteps(profile, 'kick', seed, total);
  const d = (n: keyof GenreProfile['drums']) => drumSteps(profile, n, seed, total);
  const tracks: Track[] = [
    track('kick', 'Kick', 'drum', 'kick', '#ff4d6d', kick, { volume: 0.9 }),
    track('snare', 'Snare', 'drum', 'snare', '#ffb703', d('snare'), { volume: 0.75 }),
    track('clap', 'Clap', 'drum', 'clap', '#ffd166', d('clap'), { volume: 0.7 }),
    track('hatC', 'Closed Hat', 'drum', 'hatC', '#06d6a0', d('hatC'), { volume: 0.55, pan: 0.15 }),
    track('hatO', 'Open Hat', 'drum', 'hatO', '#4cc9f0', d('hatO'), { volume: 0.5, pan: -0.15 }),
    track('perc', 'Perc', 'drum', 'perc', '#b388ff', d('perc'), { volume: 0.55, pan: 0.3 }),
    track('bass', profile.bass.voice === '808' ? '808 Bass' : 'Bass', 'bass', profile.bass.voice, '#ff7b00',
      bassSteps(profile, kick, root, scale, prog, seed, total),
      { volume: 0.85, params: { tune: 0, decay: profile.bass.decay, drive: profile.bass.drive } }),
    track('melody', 'Melodie', 'melody', profile.melody.voice, '#00e5ff',
      melodySteps(profile, root, scale, prog, seed, total), { volume: 0.55, pan: -0.1 }),
  ];

  return {
    version: 1,
    name: `${profile.label} #${seed}`,
    bpm,
    swing: profile.swing,
    genre: profile.id,
    seed,
    key: { root, scale },
    masterVolume: 0.8,
    engine: 'local',
    tracks,
  };
}
