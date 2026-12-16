import { clamp } from './theory';
import type { Mixer, Project, Track } from './types';

/** Messwerte aus gerenderten Audiodaten + regelbasierte Mix-Vorschläge. Alles reine Funktionen (testbar). Keine KI im Sinne von ML – die Regeln sind offen sichtbar. */

export const BANDS = [
  { id: 'sub', label: 'Sub', lo: 20, hi: 60 },
  { id: 'bass', label: 'Bass', lo: 60, hi: 120 },
  { id: 'lowmid', label: 'Tiefmitten', lo: 120, hi: 500 },
  { id: 'mid', label: 'Mitten', lo: 500, hi: 2000 },
  { id: 'highmid', label: 'Präsenz', lo: 2000, hi: 6000 },
  { id: 'high', label: 'Höhen', lo: 6000, hi: 20000 },
] as const;
export type BandId = (typeof BANDS)[number]['id'];

export interface AudioStats {
  /** Sample-Peak dBFS (kein True-Peak) */
  peakDb: number;
  rmsDb: number;
  crestDb: number;
  /** Integrierte Lautheit nach ITU-R BS.1770-4 mit Gating (LUFS); null bei zu kurzem/stillem Signal */
  lufs: number | null;
  clipped: number;
  /** Stereo-Korrelation −1..1 */
  correlation: number;
  /** Energie je Band in dB (relativ zu Vollaussteuerung der Bandleistung) */
  bands: Record<BandId, number>;
}

const db = (v: number) => (v > 1e-9 ? 20 * Math.log10(v) : -120);

/** In-place Radix-2-FFT. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Mittlere Leistung je Band (Hann-Fenster, 4096er Frames, 50 % Überlappung), Summe L+R/2 → dB. */
export function bandEnergy(ch: Float32Array[], sr: number): Record<BandId, number> {
  const N = 4096;
  const win = new Float64Array(N);
  let wsum = 0;
  for (let i = 0; i < N; i++) { win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); wsum += win[i] * win[i]; }
  const acc: Record<string, number> = {};
  for (const b of BANDS) acc[b.id] = 0;
  const len = ch[0].length;
  let frames = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= len; s += N / 2) {
    for (let i = 0; i < N; i++) { let v = 0; for (const c of ch) v += c[s + i]; re[i] = (v / ch.length) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const f = (k * sr) / N;
      const pw = (re[k] * re[k] + im[k] * im[k]) / (N * wsum / N) / N * 2;
      for (const b of BANDS) if (f >= b.lo && f < b.hi) { acc[b.id] += pw; break; }
    }
    frames++;
  }
  const out = {} as Record<BandId, number>;
  for (const b of BANDS) out[b.id] = frames ? 10 * Math.log10(Math.max(acc[b.id] / frames, 1e-12)) : -120;
  return out;
}

/** K-Gewichtung nach BS.1770-4 (Hochton-Shelf + Hochpass), Koeffizienten für beliebige Samplerate. */
function kWeight(x: Float32Array, sr: number): Float64Array {
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / sr);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const b1 = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0];
  const a1 = [(2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  const f1 = 38.13547087602444, Q2 = 0.5003270373238773;
  K = Math.tan((Math.PI * f1) / sr);
  a0 = 1 + K / Q2 + K * K;
  const a2 = [(2 * (K * K - 1)) / a0, (1 - K / Q2 + K * K) / a0];
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const s1 = b1[0] * xi + b1[1] * x1 + b1[2] * x2 - a1[0] * y1 - a1[1] * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = s1;
    const s2 = s1 - 2 * u1 + u2 - a2[0] * z1 - a2[1] * z2;
    u2 = u1; u1 = s1; z2 = z1; z1 = s2;
    y[i] = s2;
  }
  return y;
}

/** Integrierte Lautheit (LUFS) nach BS.1770-4: 400-ms-Blöcke, 75 % Überlappung, absolutes Gate −70 LUFS, relatives Gate −10 LU. Nur L/R-Kanäle (Gewicht 1). */
export function integratedLufs(ch: Float32Array[], sr: number): number | null {
  const w = ch.slice(0, 2).map((c) => kWeight(c, sr));
  const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr);
  const z: number[] = [];
  for (let s = 0; s + blk <= w[0].length; s += hop) {
    let sum = 0;
    for (const c of w) { let e = 0; for (let i = s; i < s + blk; i++) e += c[i] * c[i]; sum += e / blk; }
    z.push(sum);
  }
  if (!z.length) return null;
  const lufs = (v: number) => -0.691 + 10 * Math.log10(v);
  const abs = z.filter((v) => v > 0 && lufs(v) > -70);
  if (!abs.length) return null;
  const rel = lufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((v) => lufs(v) > rel);
  if (!gated.length) return null;
  return lufs(gated.reduce((a, b) => a + b, 0) / gated.length);
}

export function measure(ch: Float32Array[], sr: number): AudioStats {
  let peak = 0, sum = 0, clipped = 0, n = 0;
  for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; if (a >= 0.999) clipped++; sum += c[i] * c[i]; n++; }
  const rms = Math.sqrt(sum / Math.max(1, n));
  let lr = 0, ll = 0, rr = 0;
  if (ch.length > 1) for (let i = 0; i < ch[0].length; i++) { lr += ch[0][i] * ch[1][i]; ll += ch[0][i] ** 2; rr += ch[1][i] ** 2; }
  return {
    peakDb: db(peak), rmsDb: db(rms), crestDb: db(peak) - db(rms), lufs: integratedLufs(ch, sr), clipped,
    correlation: ch.length > 1 && ll > 1e-9 && rr > 1e-9 ? lr / Math.sqrt(ll * rr) : 1,
    bands: bandEnergy(ch, sr),
  };
}

export type MixPatch =
  | { kind: 'mixer'; trackId: string; mixer: Partial<Mixer> }
  | { kind: 'volume'; trackId: string; volume: number }
  | { kind: 'master'; masterVolume: number };

export interface Suggestion {
  id: string;
  area: 'level' | 'frequency' | 'stereo' | 'dynamics' | 'master';
  /** Kurztitel */
  title: string;
  /** Messwerte, auf denen der Vorschlag beruht */
  reason: string;
  patch: MixPatch;
}

export interface MixMeasurement { mix: AudioStats; tracks: Record<string, AudioStats> }

const f1 = (v: number) => v.toFixed(1);

/** Regeln → Vorschläge. Jeder Vorschlag nennt die Messwerte; nichts wird automatisch angewendet. */
export function adviseMix(p: Project, m: MixMeasurement, opts: { targetLufs?: number } = {}): Suggestion[] {
  const out: Suggestion[] = [];
  const target = opts.targetLufs ?? -14;
  const byVoice = (pred: (t: Track) => boolean) => p.tracks.find(pred);
  const kick = byVoice((t) => t.voice === 'kick');
  const bass = byVoice((t) => t.kind === 'bass');
  const tstat = (t?: Track) => (t ? m.tracks[t.id] : undefined);

  // 1) Clipping / Spitzen
  if (m.mix.clipped > 0 || m.mix.peakDb > -0.5) {
    // Der Master-Bus sättigt oberhalb von ~0,8 (Kompressor + Soft-Clip): der gemessene Peak versteckt, wie weit das Signal darüber liegt.
    // Eine Minimal-Absenkung (z. B. 0,5 dB) würde den Peak daher kaum ändern – wir beginnen mit −3 dB und bitten um erneutes Messen.
    const need = -3;
    out.push({
      id: 'master-peak', area: 'master', title: `Master um ${f1(Math.abs(need))} dB absenken`,
      reason: `Sample-Peak ${f1(m.mix.peakDb)} dBFS, ${m.mix.clipped} Samples ≥ 0,999 → der Master-Bus sättigt bereits (Soft-Clip), die wahre Übersteuerung ist größer als gemessen. Erster Schritt −3 dB (Ziel ≤ −1 dBFS, danach neu messen).`,
      patch: { kind: 'master', masterVolume: clamp(p.masterVolume * Math.pow(10, need / 20), 0.05, 1) },
    });
  }
  // 2) Lautheit
  if (m.mix.lufs !== null && m.mix.peakDb <= -0.5) {
    const diff = target - m.mix.lufs;
    if (Math.abs(diff) > 1.5) {
      const nv = clamp(p.masterVolume * Math.pow(10, clamp(diff, -12, 6) / 20), 0.05, 1);
      const reach = p.masterVolume * Math.pow(10, diff / 20) > 1;
      out.push({
        id: 'master-loudness', area: 'master', title: `Master-Pegel Richtung ${target} LUFS`,
        reason: `Integriert ${f1(m.mix.lufs)} LUFS (BS.1770, Ziel ${target}). ${reach ? 'Der Master-Regler reicht nicht bis zum Ziel (max. 100 %); mehr Lautheit bräuchte einen Limiter mit mehr Gain.' : `Änderung ${diff > 0 ? '+' : ''}${f1(diff)} dB.`} Der Master-Bus hat einen festen Kompressor + Soft-Clip, Peaks danach neu messen.`,
        patch: { kind: 'master', masterVolume: nv },
      });
    }
  }
  // 3) Kick/Bass-Konflikt (Sub/Bass-Bänder)
  const ks = tstat(kick), bs = tstat(bass);
  if (kick && bass && ks && bs && bass.mixer.sidechain < 0.3) {
    const kLow = Math.max(ks.bands.sub, ks.bands.bass), bLow = Math.max(bs.bands.sub, bs.bands.bass);
    if (kLow > -90 && bLow > -90 && Math.abs(kLow - bLow) < 8) {
      out.push({
        id: 'kick-bass', area: 'frequency', title: `Sidechain auf „${bass.name}“ (Kick/Bass-Abstimmung)`,
        reason: `Unter 120 Hz: Kick ${f1(kLow)} dB vs. Bass ${f1(bLow)} dB (Abstand ${f1(Math.abs(kLow - bLow))} dB < 8) → beide füllen dasselbe Band. Die Kick duckt den Bass dann kurz.`,
        patch: { kind: 'mixer', trackId: bass.id, mixer: { sidechain: 0.5 } },
      });
    }
  }
  // 4) Tiefen-Matsch: andere Spuren mit viel Energie unter 120 Hz → Hochpass
  for (const t of p.tracks) {
    const s = m.tracks[t.id];
    if (!s || t.voice === 'kick' || t.kind === 'bass' || t.mixer.filter.type === 'hp' || s.rmsDb < -50) continue;
    const low = 10 * Math.log10(10 ** (s.bands.sub / 10) + 10 ** (s.bands.bass / 10));
    const total = 10 * Math.log10(Object.values(s.bands).reduce((a, b) => a + 10 ** (b / 10), 0));
    if (low - total > -6 && t.kind !== 'sample') {
      out.push({
        id: `hp-${t.id}`, area: 'frequency', title: `Hochpass bei 120 Hz auf „${t.name}“`,
        reason: `${f1(total - low)} dB unter dem Gesamtpegel liegt der Anteil <120 Hz – er konkurriert mit Kick/Bass.`,
        patch: { kind: 'mixer', trackId: t.id, mixer: { filter: { type: 'hp', freq: t.voice === 'pad' ? 160 : 120 } } },
      });
    }
  }
  // 5) Lautstärkeverhältnisse: Spur >6 dB lauter als die Kick (außer Bass) bzw. kaum hörbar
  if (ks) {
    for (const t of p.tracks) {
      const s = m.tracks[t.id];
      if (!s || t === kick || t.kind === 'bass' || t.mute || s.rmsDb < -60) continue;
      const rel = s.rmsDb - ks.rmsDb;
      if (rel > 6) {
        const cut = clamp(rel - 3, 0, 9);
        out.push({
          id: `lvl-${t.id}`, area: 'level', title: `„${t.name}“ um ${f1(cut)} dB leiser`,
          reason: `RMS ${f1(s.rmsDb)} dB liegt ${f1(rel)} dB über der Kick (${f1(ks.rmsDb)} dB) – maskiert den Groove-Kern.`,
          patch: { kind: 'volume', trackId: t.id, volume: clamp(t.volume * Math.pow(10, -cut / 20), 0.02, 1) },
        });
      } else if (rel < -22 && t.volume < 0.95) {
        out.push({
          id: `lvl-${t.id}`, area: 'level', title: `„${t.name}“ um 4 dB lauter`,
          reason: `RMS ${f1(s.rmsDb)} dB liegt ${f1(-rel)} dB unter der Kick – im Mix kaum wahrnehmbar.`,
          patch: { kind: 'volume', trackId: t.id, volume: clamp(t.volume * Math.pow(10, 4 / 20), 0.02, 1) },
        });
      }
    }
  }
  // 6) Stereo: Mix-Korrelation niedrig → Spuren mit schwacher Korrelation schmaler
  if (m.mix.correlation < 0.3) {
    for (const t of p.tracks) {
      const s = m.tracks[t.id];
      if (!s || s.rmsDb < -50 || s.correlation > 0.5 || t.mixer.width <= 0.6) continue;
      out.push({
        id: `wd-${t.id}`, area: 'stereo', title: `„${t.name}“ schmaler (Breite 60 %)`,
        reason: `Mix-Korrelation ${f1(m.mix.correlation)} (< 0,3, Mono-Kompatibilität gefährdet); Spur selbst ${f1(s.correlation)}.`,
        patch: { kind: 'mixer', trackId: t.id, mixer: { width: 0.6 } },
      });
    }
  }
  // 7) Bass mono
  if (bass && bass.mixer.width > 1.05) {
    out.push({ id: 'bass-mono', area: 'stereo', title: `Bass „${bass.name}“ auf Mono-Breite`, reason: `Breite ${Math.round(bass.mixer.width * 100)} % – Tiefbass sollte mittig bleiben (Vinyl/Club-Anlagen).`, patch: { kind: 'mixer', trackId: bass.id, mixer: { width: 1 } } });
  }
  // 8) Dynamik: Schlagzeug-Spitzen ohne Limiter (Crest sehr hoch)
  if (m.mix.crestDb > 20 && m.mix.lufs !== null && m.mix.lufs < target - 3) {
    const t = p.tracks.find((x) => x.voice === 'snare') ?? p.tracks.find((x) => x.voice === 'clap');
    if (t && !t.mixer.comp.on) out.push({
      id: 'dyn-comp', area: 'dynamics', title: `Kompressor auf „${t.name}“`,
      reason: `Crest-Faktor ${f1(m.mix.crestDb)} dB (>20): kurze Spitzen verhindern Lautheit.`,
      patch: { kind: 'mixer', trackId: t.id, mixer: { comp: { on: true, threshold: -20, ratio: 3 } } },
    });
  }
  return out;
}

/** Wendet ausgewählte Vorschläge an (reine Funktion → ein Undo-Schritt in der UI). Gesperrte Spuren werden nicht angetastet. */
export function applySuggestions(p: Project, list: Suggestion[]): Project {
  let q = p;
  for (const s of list) {
    const x = s.patch;
    if (x.kind === 'master') q = { ...q, masterVolume: x.masterVolume };
    else {
      const t = q.tracks.find((y) => y.id === x.trackId);
      if (!t || t.locked) continue;
      q = { ...q, tracks: q.tracks.map((y) => (y.id !== t.id ? y : x.kind === 'volume' ? { ...y, volume: x.volume } : { ...y, mixer: { ...y.mixer, ...x.mixer } })) };
    }
  }
  return q;
}
