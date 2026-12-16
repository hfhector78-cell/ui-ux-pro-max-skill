import { midiToFreq } from '../core/theory';
import { tableHarmonics, type SynthPatch } from '../core/synthPatch';
import { driveCurve } from './voices';

/**
 * Parametrischer Synthesizer für Sound-Designer-Patches: subtraktiv (Säge/Rechteck/Dreieck/Sinus), FM, Wavetable
 * (eigene additive Tabellen), Sub, Rauschen, ADSR, Filter + Filterhüllkurve, LFO, Pitch-Envelope, Glide, Sättigung/Verzerrung.
 * Alles deterministisch (kein Math.random) → Offline-Render reproduzierbar. KEINE neuronale Audioerzeugung.
 */

const noise = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(ctx: BaseAudioContext): AudioBuffer {
  let b = noise.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 987654;
    for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
    noise.set(ctx, b);
  }
  return b;
}

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
function tableWave(ctx: BaseAudioContext, name: Parameters<typeof tableHarmonics>[0]): PeriodicWave {
  let m = waves.get(ctx);
  if (!m) { m = new Map(); waves.set(ctx, m); }
  let w = m.get(name);
  if (!w) {
    const h = tableHarmonics(name);
    const real = new Float32Array(h.length + 1), imag = new Float32Array(h.length + 1);
    for (let k = 0; k < h.length; k++) imag[k + 1] = h[k];
    w = ctx.createPeriodicWave(real, imag);
    m.set(name, w);
  }
  return w;
}

const clipCache = new Map<number, Float32Array>();
function hardClip(amount: number): Float32Array {
  const key = Math.round(amount * 20);
  let c = clipCache.get(key);
  if (!c) {
    const k = 1 + key * 0.7;
    c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) { const x = (i / (c.length - 1)) * 2 - 1; c[i] = Math.max(-1, Math.min(1, x * k)) / Math.min(k, 2.5); }
    clipCache.set(key, c);
  }
  return c;
}

/** Letzte Tonhöhe je Spur und Kontext (für Portamento). */
const last = new WeakMap<BaseAudioContext, Map<string, number>>();

export interface PatchContext { key: string; drum: boolean }

export function playPatch(ctx: BaseAudioContext, out: AudioNode, p: SynthPatch, t: number, vel: number, note: number, dur: number, pc: PatchContext): void {
  const midi = pc.drum ? p.pitch : note;
  const target = midiToFreq(midi);
  let prev = last.get(ctx);
  if (!prev) { prev = new Map(); last.set(ctx, prev); }
  const from = prev.get(pc.key);
  prev.set(pc.key, target);
  const glideFrom = p.glide > 0 && from !== undefined && !pc.drum ? from : target;

  const { a, d, s, r } = p.amp;
  const hold = pc.drum ? a + d : Math.max(dur, a + d);
  const end = t + hold + r;
  const peak = Math.max(0.0002, vel * p.gain * 0.5);

  // Ausgangskette: Sättigung → harte Verzerrung → Amp-Hüllkurve
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(peak, t + a);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t + a + d);
  amp.gain.setValueAtTime(Math.max(0.0001, peak * s), t + hold);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  let tail: AudioNode = amp;
  tail.connect(out);
  if (p.dist > 0.02) { const ws = ctx.createWaveShaper(); ws.curve = hardClip(p.dist) as Float32Array<ArrayBuffer>; ws.oversample = '2x'; ws.connect(tail); tail = ws; }
  if (p.sat > 0.02) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(p.sat) as Float32Array<ArrayBuffer>; ws.oversample = '2x'; ws.connect(tail); tail = ws; }

  // Filter
  const f = ctx.createBiquadFilter();
  f.type = p.filter.type === 'lp' ? 'lowpass' : p.filter.type === 'hp' ? 'highpass' : 'bandpass';
  f.Q.value = p.filter.res;
  const cut = p.filter.cutoff;
  if (Math.abs(p.filter.env) > 0.01) {
    const hi = Math.min(18000, Math.max(40, cut * Math.pow(2, p.filter.env)));
    f.frequency.setValueAtTime(hi, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, cut), t + p.filter.envDecay);
  } else f.frequency.setValueAtTime(cut, t);
  f.connect(tail);

  const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const detuned: AudioParam[] = [];
  const mkOsc = (type: 'wave' | OscillatorType, freqMul: number, cents: number, wt?: PeriodicWave): OscillatorNode => {
    const o = ctx.createOscillator();
    if (wt) o.setPeriodicWave(wt); else o.type = type as OscillatorType;
    o.frequency.setValueAtTime(glideFrom * freqMul, t);
    if (glideFrom !== target) o.frequency.exponentialRampToValueAtTime(target * freqMul, t + Math.max(0.005, p.glide));
    o.detune.setValueAtTime(cents, t);
    sources.push(o); detuned.push(o.detune);
    return o;
  };
  const mix = ctx.createGain();
  mix.connect(f);
  const typeOf = (w: SynthPatch['osc1']['wave']): OscillatorType => (w === 'saw' ? 'sawtooth' : w === 'sine' ? 'sine' : w === 'triangle' ? 'triangle' : 'square');

  const o1mul = Math.pow(2, p.osc1.octave);
  const lvl1 = ctx.createGain();
  lvl1.gain.value = p.osc2.on ? 1 : 1;
  lvl1.connect(mix);
  if (p.osc1.wave === 'fm') {
    const car = mkOsc('sine', o1mul, p.osc1.detune);
    const mod = ctx.createOscillator();
    mod.frequency.setValueAtTime(glideFrom * o1mul * p.fm.ratio, t);
    if (glideFrom !== target) mod.frequency.exponentialRampToValueAtTime(target * o1mul * p.fm.ratio, t + Math.max(0.005, p.glide));
    mod.detune.setValueAtTime(p.osc1.detune, t);
    sources.push(mod); detuned.push(mod.detune);
    const depth = ctx.createGain();
    const base = target * o1mul * p.fm.ratio * p.fm.index;
    depth.gain.setValueAtTime(base, t);
    depth.gain.exponentialRampToValueAtTime(Math.max(1, base * 0.05), t + p.fm.decay);
    mod.connect(depth); depth.connect(car.frequency);
    car.connect(lvl1);
  } else if (p.osc1.wave === 'wavetable') {
    mkOsc('wave', o1mul, p.osc1.detune, tableWave(ctx, p.wavetable.table)).connect(lvl1);
  } else mkOsc(typeOf(p.osc1.wave), o1mul, p.osc1.detune).connect(lvl1);
  lvl1.gain.value = p.osc2.on ? 1 - p.osc2.mix * 0.4 : 1;

  if (p.osc2.on) {
    const g2 = ctx.createGain(); g2.gain.value = p.osc2.mix;
    mkOsc(typeOf(p.osc2.wave), Math.pow(2, p.osc2.octave), p.osc2.detune).connect(g2); g2.connect(mix);
  }
  if (p.sub > 0.01) {
    const gs = ctx.createGain(); gs.gain.value = p.sub * 0.9;
    mkOsc('sine', o1mul * 0.5, 0).connect(gs); gs.connect(mix);
  }
  if (p.noise.level > 0.01) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf(ctx);
    n.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = p.noise.color === 'bright' ? 'highpass' : p.noise.color === 'dark' ? 'lowpass' : 'allpass';
    nf.frequency.value = p.noise.color === 'bright' ? 5000 : 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(p.noise.level * 0.9, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.01, Math.min(p.noise.decay, hold + r)));
    n.connect(nf); nf.connect(ng); ng.connect(mix);
    n.start(t, (t * 7.31) % 1.5);
    sources.push(n);
  }
  // Pitch-Envelope (auf alle Oszillatoren über detune: schneller Abfall von +amount Halbtönen auf 0)
  if (Math.abs(p.pitchEnv.amount) > 0.01) {
    for (const dp of detuned) {
      const base = dp.value;
      dp.cancelScheduledValues(t);
      dp.setValueAtTime(base + p.pitchEnv.amount * 100, t);
      dp.setTargetAtTime(base, t, p.pitchEnv.decay / 3);
    }
  }
  // LFO
  if (p.lfo.target !== 'off' && p.lfo.depth > 0.01) {
    const l = ctx.createOscillator(); l.frequency.value = p.lfo.rate;
    const lg = ctx.createGain();
    if (p.lfo.target === 'pitch') { lg.gain.value = p.lfo.depth * 100; for (const dp of detuned) lg.connect(dp); }
    else if (p.lfo.target === 'filter') { lg.gain.value = p.lfo.depth * 2400; lg.connect(f.detune); }
    else { lg.gain.value = p.lfo.depth * peak * 0.5; lg.connect(amp.gain); }
    l.connect(lg); l.start(t); l.stop(end + 0.05);
  }
  for (const src of sources) { if (!(src instanceof AudioBufferSourceNode)) src.start(t); src.stop(end + 0.05); }
}
