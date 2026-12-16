import { mixToMono, type Channels } from './dsp';

/** Onset-Stärke: positive Differenz der Frame-Energie (dB) – robust für Drums/Loops. */
function onsetEnvelope(x: Float32Array, hop: number, win: number): Float32Array {
  const frames = Math.max(0, Math.floor((x.length - win) / hop));
  const e = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let i = 0; i < win; i++) { const v = x[f * hop + i]; s += v * v; }
    e[f] = 10 * Math.log10(s / win + 1e-10);
  }
  const o = new Float32Array(frames);
  for (let f = 1; f < frames; f++) o[f] = Math.max(0, e[f] - e[f - 1]);
  return o;
}

/** Transienten (Sample-Indizes). Adaptive Schwelle + Mindestabstand. */
export function detectTransients(ch: Channels, sr: number, minGapMs = 80): number[] {
  const x = mixToMono(ch);
  const hop = 256, win = 512;
  const env = onsetEnvelope(x, hop, win);
  if (env.length === 0) return [];
  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  const sd = Math.sqrt(env.reduce((a, b) => a + (b - mean) ** 2, 0) / env.length);
  const thr = Math.max(mean + 1.5 * sd, 3); // mind. 3 dB Anstieg
  const gap = (minGapMs / 1000) * sr / hop;
  const out: number[] = [];
  let last = -Infinity;
  for (let f = 1; f < env.length - 1; f++) {
    if (env[f] >= thr && env[f] >= env[f - 1] && env[f] >= env[f + 1] && f - last >= gap) { out.push(f * hop); last = f; }
  }
  return out;
}

export interface BpmResult { bpm: number; confidence: number }

/** Tempo per Autokorrelation der Onset-Hüllkurve (70–180 BPM, Oktavfehler gedämpft). Confidence 0..1. */
export function detectBpm(ch: Channels, sr: number): BpmResult | null {
  const x = mixToMono(ch);
  const hop = 128;
  const env = onsetEnvelope(x, hop, 512);
  if (env.length < sr / hop * 3) return null; // < 3 s
  const fps = sr / hop;
  const n = env.length;
  const mean = env.reduce((a, b) => a + b, 0) / n;
  const e = env.map((v) => v - mean);
  const ac = (lag: number): number => { let s = 0; for (let i = 0; i + lag < n; i++) s += e[i] * e[i + lag]; return s / (n - lag); };
  const ac0 = ac(0);
  if (ac0 < 1e-9) return null;
  const minLag = Math.floor((60 / 180) * fps), maxLag = Math.ceil((60 / 70) * fps);
  const vals = new Map<number, number>();
  const get = (l: number) => { if (!vals.has(l)) vals.set(l, ac(l)); return vals.get(l)!; };
  let best = -Infinity, bestLag = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    // Tempo-Prior (log-normal um 120 BPM) löst Oktav-Mehrdeutigkeiten (70 vs. 140) auf
    const bpmC = (60 * fps) / lag;
    const score = (get(lag) + 0.5 * get(lag * 2) + 0.25 * get(lag * 4)) * Math.exp(-0.5 * (Math.log2(bpmC / 120) / 0.9) ** 2);
    if (score > best) { best = score; bestLag = lag; }
  }
  const a = get(bestLag - 1), b = get(bestLag), c = get(bestLag + 1);
  const denom = a - 2 * b + c;
  const off = denom !== 0 ? clampN(0.5 * (a - c) / denom, -1, 1) : 0;
  return { bpm: (60 * fps) / (bestLag + off), confidence: clampN(b / ac0, 0, 1) };
}
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Krumhansl-Schmuckler Tonartprofile
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export interface KeyResult { root: number; mode: 'major' | 'minor'; correlation: number; confidence: number }

const corr = (a: number[], b: number[]): number => {
  const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da > 0 && db > 0 ? n / Math.sqrt(da * db) : 0;
};

/** Tonart per Chromagramm (Goertzel C2–B6) + K-S-Profile. `confidence` = Abstand zum zweitbesten Kandidaten (0..1). Für Drums ohne Tonhöhe nicht aussagekräftig. */
export function detectKey(ch: Channels, sr: number): KeyResult | null {
  const x = mixToMono(ch);
  const win = 8192, hop = 4096;
  const frames = Math.min(120, Math.floor((x.length - win) / hop));
  if (frames < 1) return null;
  const chroma = new Array<number>(12).fill(0);
  const hann = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  const buf = new Float32Array(win);
  const stride = Math.max(1, Math.floor((x.length - win) / hop / frames));
  for (let f = 0; f < frames; f++) {
    const off = f * stride * hop;
    for (let i = 0; i < win; i++) buf[i] = x[off + i] * hann[i];
    for (let midi = 36; midi <= 95; midi++) {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      if (freq > sr / 2.2) continue;
      const w = (2 * Math.PI * freq) / sr, coef = 2 * Math.cos(w);
      let s1 = 0, s2 = 0;
      for (let i = 0; i < win; i++) { const s = buf[i] + coef * s1 - s2; s2 = s1; s1 = s; }
      chroma[midi % 12] += Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coef * s1 * s2));
    }
  }
  const total = chroma.reduce((a, b) => a + b, 0);
  if (total < 1e-6) return null;
  const cands: KeyResult[] = [];
  for (let r = 0; r < 12; r++) {
    const rot = Array.from({ length: 12 }, (_, i) => chroma[(i + r) % 12]);
    cands.push({ root: r, mode: 'major', correlation: corr(rot, MAJOR), confidence: 0 });
    cands.push({ root: r, mode: 'minor', correlation: corr(rot, MINOR), confidence: 0 });
  }
  cands.sort((a, b) => b.correlation - a.correlation);
  return { ...cands[0], confidence: clampN((cands[0].correlation - cands[1].correlation) / 0.1, 0, 1) };
}
