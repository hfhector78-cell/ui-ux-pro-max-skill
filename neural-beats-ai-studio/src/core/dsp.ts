/** Reine Sample-DSP (Float32Array-Kanäle). Kein DOM → in Node testbar. Alle Funktionen liefern neue Arrays. */
export type Channels = Float32Array[];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const peakOf = (ch: Channels): number => ch.reduce((m, c) => { for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i])); return m; }, 0);

export function normalize(ch: Channels, target = 0.97): Channels {
  const p = peakOf(ch);
  const g = p > 1e-9 ? target / p : 1;
  return ch.map((c) => c.map((v) => v * g));
}
export const reverse = (ch: Channels): Channels => ch.map((c) => c.slice().reverse());
export const trim = (ch: Channels, start: number, end: number): Channels =>
  ch.map((c) => c.slice(clamp(Math.floor(start), 0, c.length), clamp(Math.ceil(end), 0, c.length)));

/** Lineare Ein-/Ausblendung (Samples). */
export function fade(ch: Channels, inSamples: number, outSamples: number): Channels {
  return ch.map((c) => {
    const o = c.slice();
    const n = o.length;
    for (let i = 0; i < Math.min(inSamples, n); i++) o[i] *= i / inSamples;
    for (let i = 0; i < Math.min(outSamples, n); i++) o[n - 1 - i] *= i / outSamples;
    return o;
  });
}

/** Lineares Resampling um `rate` (>1 = schneller/höher, kürzer). */
export function resample(ch: Channels, rate: number): Channels {
  return ch.map((c) => {
    const n = Math.max(1, Math.floor(c.length / rate));
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * rate;
      const k = Math.floor(p);
      const f = p - k;
      o[i] = (c[k] ?? 0) * (1 - f) + (c[k + 1] ?? c[k] ?? 0) * f;
    }
    return o;
  });
}

/**
 * Time-Stretching per WSOLA (Waveform Similarity Overlap-Add): Tonhöhe bleibt, Länge × factor.
 * Die Ausrichtung wird auf Kanal 0 gesucht und für alle Kanäle übernommen (Stereobild bleibt erhalten).
 * Qualität: gut für Loops/Drums/Einzelstimmen, bei dichtem Polyphon-Material hörbare Artefakte.
 */
export function timeStretch(ch: Channels, factor: number, frame = 1024): Channels {
  if (Math.abs(factor - 1) < 1e-3 || ch.length === 0) return ch.map((c) => c.slice());
  const f = clamp(factor, 0.25, 4);
  const x0 = ch[0];
  const n = x0.length;
  const hs = frame / 2;
  const ha = hs / f;
  const tol = frame / 4;
  const outLen = Math.ceil(n * f) + frame;
  const outs = ch.map(() => new Float32Array(outLen));
  const win = Float32Array.from({ length: frame }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame));
  let prev = 0;
  const frames = Math.ceil((n * f) / hs);
  for (let k = 0; k < frames; k++) {
    let pos: number;
    if (k === 0) pos = 0;
    else {
      const target = Math.round(k * ha);
      const natural = prev + hs;
      let best = clamp(target, 0, Math.max(0, n - frame));
      let bestScore = -Infinity;
      if (natural + hs < n) {
        for (let d = -tol; d <= tol; d += 2) {
          const cand = target + d;
          if (cand < 0 || cand + frame > n) continue;
          let s = 0;
          for (let i = 0; i < hs; i += 2) s += x0[cand + i] * x0[natural + i];
          if (s > bestScore) { bestScore = s; best = cand; }
        }
      }
      pos = best;
    }
    const o = k * hs;
    for (let c = 0; c < ch.length; c++) {
      const src = ch[c];
      const dst = outs[c];
      for (let i = 0; i < frame && pos + i < n && o + i < outLen; i++) dst[o + i] += src[pos + i] * win[i];
    }
    prev = pos;
  }
  const finalLen = Math.round(n * f);
  return outs.map((o) => o.slice(0, finalLen));
}

/** Pitch-Shift ohne Längenänderung: Resampling (ändert Tonhöhe + Länge) + WSOLA-Stretch zurück auf die Originallänge. */
export function pitchShift(ch: Channels, semitones: number): Channels {
  if (semitones === 0) return ch.map((c) => c.slice());
  const r = Math.pow(2, semitones / 12);
  const shifted = resample(ch, r);
  const out = timeStretch(shifted, r);
  const n = ch[0].length;
  return out.map((c) => { const o = new Float32Array(n); o.set(c.subarray(0, n)); return o; });
}

export const mixToMono = (ch: Channels): Float32Array => {
  if (ch.length === 1) return ch[0];
  const o = new Float32Array(ch[0].length);
  for (const c of ch) for (let i = 0; i < o.length; i++) o[i] += c[i] / ch.length;
  return o;
};
