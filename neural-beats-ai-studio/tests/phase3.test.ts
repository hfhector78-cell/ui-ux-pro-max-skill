import { describe, expect, it } from 'vitest';
import { fade, normalize, peakOf, pitchShift, resample, reverse, timeStretch, trim } from '../src/core/dsp';
import { detectBpm, detectKey, detectTransients } from '../src/core/sampleAnalysis';
import { CHORDS, chordsFromProgression, diatonicTriad, harmonize } from '../src/core/chords';
import { quantizeTrack, recordHit } from '../src/core/record';
import { padForNote, parseMidi } from '../src/core/midi';
import { eventsForStep } from '../src/core/sequencer';
import { generateProject } from '../src/core/generator';
import { validateProject } from '../src/core/validate';
import { defaultMixer } from '../src/core/types';

const SR = 44100;
const sine = (f: number, sec: number, amp = 0.5) => Float32Array.from({ length: Math.floor(SR * sec) }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / SR));
/** Frequenz über Nulldurchgänge (aufsteigend). */
const freqOf = (x: Float32Array, from = 0, to = x.length) => { let z = 0; for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) z++; return (z * SR) / (to - from); };
const clicks = (bpm: number, sec: number) => { const x = new Float32Array(Math.floor(SR * sec)); const iv = Math.round((60 / bpm) * SR); for (let p = 0; p < x.length; p += iv) for (let i = 0; i < 400 && p + i < x.length; i++) x[p + i] = (1 - i / 400) * Math.sin(i * 0.4) * 0.9; return x; };
const chord = (notes: number[], sec: number) => { const x = new Float32Array(Math.floor(SR * sec)); for (const m of notes) { const f = 440 * 2 ** ((m - 69) / 12); for (let i = 0; i < x.length; i++) x[i] += (0.3 / notes.length) * (Math.sin(2 * Math.PI * f * i / SR) + 0.4 * Math.sin(4 * Math.PI * f * i / SR)); } return x; };

describe('Sample-DSP', () => {
  it('normalize/reverse/trim/fade', () => {
    const x = [Float32Array.from([0.1, -0.2, 0.05, 0.1])];
    expect(peakOf(normalize(x, 0.9))).toBeCloseTo(0.9);
    expect([...reverse(x)[0]]).toEqual([...x[0]].reverse());
    expect(trim(x, 1, 3)[0]).toHaveLength(2);
    const f = fade([new Float32Array(100).fill(1)], 10, 10)[0];
    expect(f[0]).toBe(0); expect(f[99]).toBe(0); expect(f[50]).toBe(1); expect(f[5]).toBeCloseTo(0.5);
    expect(normalize([new Float32Array(4)])[0]).toHaveLength(4); // Stille bleibt stabil
  });
  it('resample ändert Länge und Frequenz', () => {
    const r = resample([sine(440, 1)], 2)[0];
    expect(r.length).toBeCloseTo(SR / 2, -2);
    expect(freqOf(r)).toBeGreaterThan(860); expect(freqOf(r)).toBeLessThan(900);
  });
  it('timeStretch: Länge × Faktor, Tonhöhe bleibt', () => {
    for (const fac of [0.75, 1.5, 2]) {
      const o = timeStretch([sine(440, 1)], fac)[0];
      expect(o.length / SR).toBeCloseTo(fac, 1);
      const mid = freqOf(o, Math.floor(o.length * 0.2), Math.floor(o.length * 0.8));
      expect(Math.abs(mid - 440)).toBeLessThan(15);
      expect(peakOf([o])).toBeLessThan(0.7); // kein Aufblähen
    }
  });
  it('pitchShift: +12 Halbtöne verdoppelt die Frequenz, Länge bleibt', () => {
    const x = sine(300, 1);
    const up = pitchShift([x], 12)[0];
    expect(up.length).toBe(x.length);
    expect(Math.abs(freqOf(up, 8000, 36000) - 600)).toBeLessThan(25);
    const down = pitchShift([x], -12)[0];
    expect(Math.abs(freqOf(down, 8000, 36000) - 150)).toBeLessThan(10);
  });
  it('Stereo bleibt synchron (gleiche Ausrichtung)', () => {
    const l = sine(440, 0.5), r = sine(440, 0.5);
    const [a, b] = timeStretch([l, r], 1.3);
    expect(a).toEqual(b);
  });
});

describe('Sample-Analyse', () => {
  it('Transienten', () => {
    const t = detectTransients([clicks(120, 4)], SR);
    expect(t.length).toBeGreaterThanOrEqual(7); expect(t.length).toBeLessThanOrEqual(9);
    expect(detectTransients([new Float32Array(SR)], SR)).toEqual([]);
  });
  it.each([90, 120, 140])('BPM %i', (bpm) => {
    const r = detectBpm([clicks(bpm, 12)], SR)!;
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(2);
    expect(r.confidence).toBeGreaterThan(0.2);
  });
  it('BPM: Stille/zu kurz => null', () => {
    expect(detectBpm([new Float32Array(SR * 6)], SR)).toBeNull();
    expect(detectBpm([clicks(120, 1)], SR)).toBeNull();
  });
  it('Tonart mit Konfidenz', () => {
    const am = detectKey([chord([57, 60, 64], 6)], SR)!;
    expect([am.root, am.mode]).toEqual([9, 'minor']);
    const c = detectKey([chord([60, 64, 67], 6)], SR)!;
    expect([c.root, c.mode]).toEqual([0, 'major']);
    expect(c.confidence).toBeGreaterThan(0); expect(c.correlation).toBeGreaterThan(0.5);
    expect(detectKey([new Float32Array(SR * 3)], SR)).toBeNull();
  });
});

describe('Akkorde', () => {
  it('diatonische Dreiklänge in A-Moll', () => {
    expect(diatonicTriad(57, 9, 'minor')).toEqual([3, 7]); // Am
    expect(diatonicTriad(59, 9, 'minor')).toEqual([3, 6]); // Bdim
    expect(diatonicTriad(58, 9, 'minor')).toEqual([]); // nicht in der Tonart
    expect(CHORDS.maj7).toEqual([4, 7, 11]);
  });
  it('harmonize / chordsFromProgression respektieren Locks', () => {
    const p = generateProject({ genre: 'lofi', seed: 2, steps: 32 });
    const h = harmonize(p, 'melody');
    expect(h.tracks.find((t) => t.id === 'melody')!.steps.some((s) => s.extra.length === 2)).toBe(true);
    const c = chordsFromProgression(p, 'melody');
    const m = c.tracks.find((t) => t.id === 'melody')!;
    expect(m.steps.filter((s) => s.on)).toHaveLength(2);
    expect(m.steps[0].extra).toHaveLength(2);
    p.tracks.find((t) => t.id === 'melody')!.locked = true;
    expect(harmonize(p, 'melody')).toEqual(p);
  });
  it('Sequencer spielt Akkordtöne', () => {
    const p = generateProject({ genre: 'lofi', seed: 2, steps: 16 });
    const m = p.tracks.find((t) => t.id === 'melody')!;
    m.steps[0] = { ...m.steps[0], on: true, note: 60, extra: [4, 7], prob: 1, ratchet: 1 };
    const ev = eventsForStep(p, 0, 0).filter((e) => e.trackId === 'melody');
    expect(ev.map((e) => e.note).sort()).toEqual([60, 64, 67]);
    expect(ev[0].vel).toBeLessThan(m.steps[0].vel);
  });
});

describe('Aufnahme & Quantisierung', () => {
  const p = generateProject({ genre: 'house', seed: 1, steps: 16 });
  it('quantisiert auf den nächsten Step (wrap)', () => {
    const r = recordHit(p, 'perc', 18.2, { vel: 0.7, note: 36, quantize: true });
    const s = r.tracks.find((t) => t.id === 'perc')!.steps[2];
    expect(s).toMatchObject({ on: true, vel: 0.7, micro: 0 });
  });
  it('unquantisiert: Abweichung als Microtiming', () => {
    const r = recordHit(p, 'perc', 5.3, { vel: 1, note: 36, quantize: false });
    expect(r.tracks.find((t) => t.id === 'perc')!.steps[5].micro).toBeCloseTo(0.3);
    const neg = recordHit(p, 'perc', 4.75, { vel: 1, note: 36, quantize: false });
    expect(neg.tracks.find((t) => t.id === 'perc')!.steps[5].micro).toBeCloseTo(-0.25);
  });
  it('melodische Spur nimmt die Note auf; gesperrte Spuren nicht', () => {
    const r = recordHit(p, 'melody', 3, { vel: 0.8, note: 67, quantize: true });
    expect(r.tracks.find((t) => t.id === 'melody')!.steps[3].note).toBe(67);
    const q = structuredClone(p); q.tracks.find((t) => t.id === 'perc')!.locked = true;
    expect(recordHit(q, 'perc', 2, { vel: 1, note: 36, quantize: true })).toBe(q);
  });
  it('quantizeTrack', () => {
    const r = recordHit(p, 'perc', 5.4, { vel: 1, note: 36, quantize: false });
    expect(quantizeTrack(r, 'perc', 1).tracks.find((t) => t.id === 'perc')!.steps[5].micro).toBe(0);
    expect(quantizeTrack(r, 'perc', 0.5).tracks.find((t) => t.id === 'perc')!.steps[5].micro).toBeCloseTo(0.2);
  });
});

describe('MIDI', () => {
  it('parst Nachrichten', () => {
    expect(parseMidi([0x99, 36, 100])).toMatchObject({ type: 'noteon', channel: 9, a: 36, b: 100 });
    expect(parseMidi([0x90, 36, 0])!.type).toBe('noteoff');
    expect(parseMidi([0x80, 40, 10])!.type).toBe('noteoff');
    expect(parseMidi([0xb0, 1, 64])!.type).toBe('cc');
    expect(parseMidi([0xe0, 0, 64])).toBeNull();
    expect(parseMidi([0x90])).toBeNull();
  });
  it('Pad-Mapping 36–51', () => {
    expect([35, 36, 51, 52].map(padForNote)).toEqual([-1, 0, 15, -1]);
  });
});

describe('Projektmodell Phase 3', () => {
  it('Generator liefert Mixer, FX und 16 Pads', () => {
    const p = generateProject({ genre: 'trap', seed: 1 });
    expect(p.pads).toHaveLength(16);
    expect(p.pads[0].trackId).toBe('kick');
    expect(generateProject({ genre: 'trap', seed: 1, mix: false }).tracks.every((t) => t.mixer.eq.low === 0 && !t.mixer.comp.on)).toBe(true);
    expect(p.tracks.find((t) => t.id === 'kick')!.mixer.comp.on).toBe(true); // produzierter Grundmix
  });
  it('Altprojekte (ohne Phase-3-Felder) werden mit Defaults geladen', () => {
    const p = JSON.parse(JSON.stringify(generateProject({ genre: 'trap', seed: 1 })));
    delete p.fx; delete p.pads; p.tracks.forEach((t: any) => { delete t.mixer; t.steps.forEach((s: any) => delete s.extra); });
    const r = validateProject(p);
    expect(r.ok && r.project.tracks[0].mixer).toEqual(defaultMixer());
    expect(r.ok && r.project.pads[0].trackId).toBe('kick');
    expect(r.ok && r.project.tracks[0].steps[0].extra).toEqual([]);
  });
  it('klemmt Mixer-/FX-/Pad-Müll', () => {
    const p = JSON.parse(JSON.stringify(generateProject({ genre: 'trap', seed: 1 })));
    p.tracks[0].mixer = { gain: 999, eq: { low: -99 }, comp: { threshold: 5, ratio: 1e6 }, filter: { type: 'evil', freq: -5 }, width: 50, sidechain: 9 };
    p.fx = { reverb: { decay: 1e9 }, delay: { division: 'x', feedback: 5 } };
    p.pads[0] = { trackId: 'gibtsnicht', note: 9999 };
    p.tracks[1].sampleId = '../../etc/passwd'; p.tracks[1].extra;
    const r = validateProject(p);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const m = r.project.tracks[0].mixer;
      expect([m.gain, m.eq.low, m.comp.threshold, m.comp.ratio, m.filter.type, m.filter.freq, m.width, m.sidechain]).toEqual([24, -18, 0, 20, 'off', 20, 2, 1]);
      expect(r.project.fx.reverb.decay).toBe(6);
      expect(r.project.fx.delay).toMatchObject({ division: '8nd', feedback: 0.9 });
      expect(r.project.pads[0]).toEqual({ trackId: null, note: 127 });
      expect(r.project.tracks[1].sampleId).toBeUndefined();
    }
  });
});
