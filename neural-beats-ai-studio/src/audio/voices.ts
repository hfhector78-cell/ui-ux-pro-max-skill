import { midiToFreq } from '../core/theory';
import type { Track } from '../core/types';
import { sampleBuffers } from './samples';
import { defaultPatch } from '../core/synthPatch';
import { playPatch } from './synth';

/**
 * Parametrische Echtzeit-Synthese (subtraktiv / FM / Rauschen). KEINE neuronale Audioerzeugung.
 * Alle Funktionen planen Knoten auf `ctx` zum Zeitpunkt `t` und räumen sich über stop() selbst auf.
 */

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345; // deterministisch (kein Math.random) => Offline-Render reproduzierbar
    for (let i = 0; i < d.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      d[i] = (s / 2147483648) - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

const curveCache = new Map<number, Float32Array>();
export function driveCurve(amount: number): Float32Array {
  const key = Math.round(amount * 20);
  let c = curveCache.get(key);
  if (!c) {
    const k = 1 + key * 1.5;
    c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) {
      const x = (i / (c.length - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    curveCache.set(key, c);
  }
  return c;
}

/** Hängt optional Sättigung davor und gibt den Eingangsknoten zurück. */
export function withDrive(ctx: BaseAudioContext, out: AudioNode, drive: number): AudioNode {
  if (drive < 0.02) return out;
  const ws = ctx.createWaveShaper();
  ws.curve = driveCurve(drive) as Float32Array<ArrayBuffer>;
  ws.oversample = '2x';
  ws.connect(out);
  return ws;
}

function env(ctx: BaseAudioContext, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number, t: number, end: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.start(t);
  o.stop(end);
  return o;
}

function noise(ctx: BaseAudioContext, t: number, end: number): AudioBufferSourceNode {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  n.start(t, 0);
  n.stop(end);
  return n;
}

const semis = (s: number): number => Math.pow(2, s / 12);

function kick(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, p: Track['params']): void {
  const dec = 0.38 * p.decay;
  const end = t + dec + 0.1;
  const tune = semis(p.tune);
  const o = osc(ctx, 'sine', 170 * tune, t, end);
  o.frequency.exponentialRampToValueAtTime(48 * tune, t + 0.045);
  o.frequency.exponentialRampToValueAtTime(38 * tune, t + dec);
  o.connect(env(ctx, withDrive(ctx, out, p.drive), t, vel, 0.002, dec));
  // Transient-Klick
  const n = noise(ctx, t, t + 0.02);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2500;
  n.connect(hp);
  hp.connect(env(ctx, out, t, vel * 0.25, 0.001, 0.012));
}

function snare(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, p: Track['params']): void {
  const dec = 0.2 * p.decay;
  const tune = semis(p.tune);
  const dest = withDrive(ctx, out, p.drive);
  const n = noise(ctx, t, t + dec + 0.05);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2200 * tune;
  bp.Q.value = 0.7;
  n.connect(bp);
  bp.connect(env(ctx, dest, t, vel * 0.8, 0.001, dec));
  const o = osc(ctx, 'triangle', 220 * tune, t, t + 0.15);
  o.frequency.exponentialRampToValueAtTime(130 * tune, t + 0.08);
  o.connect(env(ctx, dest, t, vel * 0.6, 0.001, 0.1 * p.decay));
}

function clap(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, p: Track['params']): void {
  const dest = withDrive(ctx, out, p.drive);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500 * semis(p.tune);
  bp.Q.value = 1.1;
  bp.connect(dest);
  [0, 0.011, 0.023].forEach((off) => {
    const n = noise(ctx, t + off, t + off + 0.03);
    n.connect(env(ctx, bp, t + off, vel * 0.7, 0.001, 0.012));
  });
  const tail = noise(ctx, t + 0.034, t + 0.034 + 0.25 * p.decay + 0.05);
  tail.connect(env(ctx, bp, t + 0.034, vel * 0.55, 0.001, 0.16 * p.decay));
}

const METAL = [205.3, 304.4, 369.6, 522.7, 540.0, 812.1];
function hat(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, p: Track['params'], open: boolean): void {
  const dec = (open ? 0.28 : 0.045) * p.decay;
  const tune = semis(p.tune);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 10000;
  bp.Q.value = 0.8;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  bp.connect(hp);
  hp.connect(env(ctx, withDrive(ctx, out, p.drive), t, vel * 0.5, 0.001, dec));
  METAL.forEach((f) => osc(ctx, 'square', f * tune, t, t + dec + 0.03).connect(bp));
}

function perc(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, p: Track['params']): void {
  const tune = semis(p.tune);
  const dec = 0.09 * p.decay;
  const dest = withDrive(ctx, out, p.drive);
  const o = osc(ctx, 'sine', 900 * tune, t, t + dec + 0.05);
  o.frequency.exponentialRampToValueAtTime(520 * tune, t + dec);
  o.connect(env(ctx, dest, t, vel * 0.7, 0.001, dec));
  const o2 = osc(ctx, 'triangle', 1430 * tune, t, t + 0.05);
  o2.connect(env(ctx, dest, t, vel * 0.3, 0.001, 0.03));
}

function bass808(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, note: number, dur: number, p: Track['params']): void {
  const f = midiToFreq(note + p.tune);
  const len = Math.max(0.18, Math.min(2.5, dur)) * p.decay;
  const dest = withDrive(ctx, out, p.drive);
  const o = osc(ctx, 'sine', f * 1.18, t, t + len + 0.15);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.004);
  g.gain.setTargetAtTime(vel * 0.55, t + 0.01, len * 0.5);
  g.gain.setTargetAtTime(0.0001, t + len, 0.04);
  o.connect(g);
  g.connect(dest);
  // 2. Harmonische: macht die 808 auch auf kleinen Lautsprechern hörbar
  const h = osc(ctx, 'triangle', f * 2, t, t + len + 0.15);
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(0.0001, t);
  hg.gain.linearRampToValueAtTime(vel * 0.12, t + 0.004);
  hg.gain.setTargetAtTime(0.0001, t + 0.05, len * 0.25);
  h.connect(hg);
  hg.connect(dest);
}

function bassFilter(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, note: number, dur: number, p: Track['params'], saw: boolean): void {
  const f = midiToFreq(note + p.tune);
  const len = Math.max(0.1, dur) * p.decay;
  const end = t + len + 0.1;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = saw ? 5 : 1;
  const top = saw ? 1800 : 500;
  lp.frequency.setValueAtTime(top, t);
  lp.frequency.exponentialRampToValueAtTime(saw ? 250 : 160, t + Math.min(len, 0.25));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel * 0.7, t + 0.005);
  g.gain.setTargetAtTime(0.0001, t + len, 0.03);
  lp.connect(g);
  g.connect(withDrive(ctx, out, p.drive));
  osc(ctx, 'sine', f, t, end).connect(lp);
  osc(ctx, saw ? 'sawtooth' : 'triangle', f, t, end).connect(lp);
  if (saw) osc(ctx, 'square', f * 1.005, t, end).connect(lp);
}

function pluck(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, note: number, dur: number, p: Track['params']): void {
  const f = midiToFreq(note + p.tune);
  const len = Math.max(0.12, Math.min(0.6, dur)) * p.decay;
  const end = t + len + 0.2;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(4200, t);
  lp.frequency.exponentialRampToValueAtTime(500, t + len);
  lp.Q.value = 2;
  lp.connect(env(ctx, withDrive(ctx, out, p.drive), t, vel * 0.35, 0.003, len + 0.1));
  osc(ctx, 'sawtooth', f, t, end).connect(lp);
  const d = osc(ctx, 'sawtooth', f * 1.006, t, end);
  d.connect(lp);
}

function keys(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, note: number, dur: number, p: Track['params']): void {
  const f = midiToFreq(note + p.tune);
  const len = Math.max(0.3, Math.min(1.4, dur + 0.3)) * p.decay;
  const end = t + len + 0.2;
  const dest = withDrive(ctx, out, p.drive);
  const mod = osc(ctx, 'sine', f * 2, t, end);
  const idx = ctx.createGain();
  idx.gain.setValueAtTime(f * 1.6, t);
  idx.gain.exponentialRampToValueAtTime(f * 0.05, t + len * 0.6);
  mod.connect(idx);
  const car = osc(ctx, 'sine', f, t, end);
  idx.connect(car.frequency);
  car.connect(env(ctx, dest, t, vel * 0.4, 0.003, len));
}

function pad(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, note: number, dur: number, p: Track['params']): void {
  const len = Math.max(0.5, dur) * p.decay;
  const end = t + len + 0.6;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(700, t);
  lp.frequency.linearRampToValueAtTime(1600, t + len * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel * 0.22, t + 0.12);
  g.gain.setTargetAtTime(0.0001, t + len, 0.18);
  lp.connect(g);
  g.connect(withDrive(ctx, out, p.drive));
  // Grundton + Quinte + Oktave (modusneutral), jeweils leicht verstimmt
  [0, 7, 12].forEach((iv) => {
    [-6, 6].forEach((c) => {
      const o = osc(ctx, 'sawtooth', midiToFreq(note + p.tune + iv), t, end);
      o.detune.value = c;
      o.connect(lp);
    });
  });
}

function sample(ctx: BaseAudioContext, out: AudioNode, track: Track, t: number, vel: number, note: number, dur: number): void {
  const s = track.sampleId ? sampleBuffers.get(track.sampleId) : undefined;
  if (!s) return; // Sample fehlt (z. B. importiertes Projekt) → Stille statt Fehler
  const p = track.params;
  const src = ctx.createBufferSource();
  src.buffer = s.buffer;
  src.playbackRate.value = semis(p.tune);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vel, t);
  src.connect(g);
  g.connect(withDrive(ctx, out, p.drive));
  const total = s.buffer.duration;
  if (track.slices && track.slices.length > 0) {
    const i = Math.max(0, Math.min(track.slices.length - 1, Math.round(note) - 36));
    const a = track.slices[i];
    const b = track.slices[i + 1] ?? total;
    const len = Math.max(0.005, (b - a) / semis(p.tune));
    src.start(t, a, b - a);
    g.gain.setValueAtTime(vel, t + Math.max(0, len - 0.004));
    g.gain.linearRampToValueAtTime(0, t + len);
  } else if (track.loop && s.meta.loopEnd > s.meta.loopStart) {
    src.loop = true;
    src.loopStart = s.meta.loopStart;
    src.loopEnd = s.meta.loopEnd;
    src.start(t, 0);
    const end = t + Math.max(0.05, dur);
    g.gain.setValueAtTime(vel, end);
    g.gain.linearRampToValueAtTime(0, end + 0.01);
    src.stop(end + 0.02);
  } else {
    src.start(t);
  }
}

/** Spielt einen Trigger der Spur auf `out` ab. */
export function playVoice(ctx: BaseAudioContext, out: AudioNode, track: Track, t: number, vel: number, note: number, dur: number): void {
  const p = track.params;
  const v = Math.max(0, Math.min(1, vel));
  switch (track.voice) {
    case 'kick': return kick(ctx, out, t, v, p);
    case 'snare': return snare(ctx, out, t, v, p);
    case 'clap': return clap(ctx, out, t, v, p);
    case 'hatC': return hat(ctx, out, t, v, p, false);
    case 'hatO': return hat(ctx, out, t, v, p, true);
    case 'perc': return perc(ctx, out, t, v, p);
    case '808': return bass808(ctx, out, t, v, note, dur, p);
    case 'sub': return bassFilter(ctx, out, t, v, note, dur, p, false);
    case 'saw': return bassFilter(ctx, out, t, v, note, dur, p, true);
    case 'pluck': return pluck(ctx, out, t, v, note, dur, p);
    case 'keys': return keys(ctx, out, t, v, note, dur, p);
    case 'pad': return pad(ctx, out, t, v, note, dur, p);
    case 'sample': return sample(ctx, out, track, t, v, note, dur);
    case 'synth': return playPatch(ctx, out, track.patch ?? defaultPatch(), t, v, note, dur, { key: track.id, drum: track.kind === 'drum' });
  }
}
