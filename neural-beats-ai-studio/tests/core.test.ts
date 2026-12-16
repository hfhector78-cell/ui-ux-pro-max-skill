import { describe, expect, it } from 'vitest';
import { mulberry32, hash01 } from '../src/core/rng';
import { degreeToMidi, noteName, stepInScale, midiToFreq } from '../src/core/theory';
import { generateProject } from '../src/core/generator';
import { listGenres } from '../src/core/genres';
import { eventsForStep, stepDuration, swingOffset } from '../src/core/sequencer';
import { validateProject } from '../src/core/validate';
import { encodeWav } from '../src/audio/wav';

describe('rng', () => {
  it('ist deterministisch', () => {
    const a = mulberry32(42), b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('hash01 liegt in [0,1) und ist stabil', () => {
    expect(hash01(1, 2, 3)).toBe(hash01(1, 2, 3));
    for (let i = 0; i < 500; i++) { const v = hash01(7, i, 3); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});

describe('theory', () => {
  it('rechnet Skalenstufen und Noten', () => {
    expect(degreeToMidi(9, 'minor', 0, 48)).toBe(57); // A3
    expect(degreeToMidi(0, 'minor', 7, 48)).toBe(60); // Oktave
    expect(degreeToMidi(0, 'minor', -1, 48)).toBe(46); // Stufe 7 eine Oktave tiefer
    expect(noteName(69)).toBe('A4');
    expect(midiToFreq(69)).toBeCloseTo(440);
  });
  it('stepInScale bleibt in der Tonart', () => {
    expect(stepInScale(60, 0, 'minor', 1)).toBe(62);
    expect(stepInScale(62, 0, 'minor', 1)).toBe(63);
    expect(stepInScale(60, 0, 'minor', -1)).toBe(58);
  });
});

describe('generator', () => {
  it('ist seed-reproduzierbar', () => {
    const a = generateProject({ genre: 'trap', seed: 7, steps: 32 });
    const b = generateProject({ genre: 'trap', seed: 7, steps: 32 });
    expect(a).toEqual(b);
    expect(generateProject({ genre: 'trap', seed: 8, steps: 32 })).not.toEqual(a);
  });
  it.each(listGenres().map((g) => g.id))('%s: valide, musikalisch plausibel', (id) => {
    const g = listGenres().find((x) => x.id === id)!;
    for (const seed of [1, 2, 3, 99]) {
      const p = generateProject({ genre: id, seed, steps: 32 });
      expect(p.bpm).toBeGreaterThanOrEqual(g.bpm[0]);
      expect(p.bpm).toBeLessThanOrEqual(g.bpm[1]);
      const r = validateProject(JSON.parse(JSON.stringify(p)));
      expect(r.ok).toBe(true);
      const kick = p.tracks.find((t) => t.id === 'kick')!;
      expect(kick.steps.filter((s) => s.on).length).toBeGreaterThanOrEqual(2);
      expect(kick.steps[0].on).toBe(true); // Eins ist immer besetzt
      const bass = p.tracks.find((t) => t.id === 'bass')!;
      expect(bass.steps.some((s) => s.on)).toBe(true);
      for (const s of bass.steps.filter((s) => s.on)) { expect(s.note).toBeGreaterThanOrEqual(20); expect(s.note).toBeLessThanOrEqual(60); }
      const mel = p.tracks.find((t) => t.id === 'melody')!;
      const inKey = mel.steps.filter((s) => s.on).every((s) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(s.note % 12));
      expect(inKey).toBe(true);
    }
  });
  it('unterstützt 16/32/64/128 Steps und lehnt ungültige ab', () => {
    for (const n of [16, 32, 64, 128]) expect(generateProject({ genre: 'house', seed: 1, steps: n }).tracks[0].steps).toHaveLength(n);
    expect(() => generateProject({ genre: 'house', seed: 1, steps: 20 })).toThrow();
  });
  it('Melodietöne liegen in der gewählten Tonleiter', () => {
    const p = generateProject({ genre: 'lofi', seed: 5, steps: 64 });
    const sc = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], minorPent: [0, 3, 5, 7, 10] }[p.key.scale as 'minor'];
    for (const s of p.tracks.find((t) => t.id === 'melody')!.steps.filter((s) => s.on)) {
      expect(sc.includes((((s.note - p.key.root) % 12) + 12) % 12)).toBe(true);
    }
  });
});

describe('sequencer', () => {
  const base = () => generateProject({ genre: 'house', seed: 1, steps: 16 });
  it('Swing verzögert nur ungerade Steps', () => {
    expect(swingOffset(0, 120, 0.66)).toBe(0);
    expect(swingOffset(1, 120, 0.5)).toBe(0);
    expect(swingOffset(1, 120, 0.75)).toBeCloseTo(stepDuration(120) * 0.5);
  });
  it('Ratchets erzeugen mehrere Trigger innerhalb des Steps', () => {
    const p = base();
    const kick = p.tracks[0];
    kick.steps[0].ratchet = 4;
    const ev = eventsForStep(p, 0, 10).filter((e) => e.trackId === 'kick');
    expect(ev).toHaveLength(4);
    expect(ev[1].time - ev[0].time).toBeCloseTo(stepDuration(p.bpm) / 4);
  });
  it('Probability ist deterministisch und wirksam', () => {
    const p = base();
    p.tracks[0].steps.forEach((s) => { s.on = true; s.prob = 0.5; });
    let hits = 0;
    for (let g = 0; g < 400; g++) {
      const a = eventsForStep(p, g, 0).some((e) => e.trackId === 'kick');
      expect(a).toBe(eventsForStep(p, g, 0).some((e) => e.trackId === 'kick'));
      if (a) hits++;
    }
    expect(hits).toBeGreaterThan(140);
    expect(hits).toBeLessThan(260);
  });
  it('Polymeter: Spuren wrappen mit eigener Länge', () => {
    const p = base();
    const kick = p.tracks[0];
    kick.steps = kick.steps.slice(0, 12).map((s) => ({ ...s, on: false }));
    kick.steps[0].on = true;
    const at = [0, 12, 24, 36].map((g) => eventsForStep(p, g, 0).some((e) => e.trackId === 'kick'));
    expect(at).toEqual([true, true, true, true]);
    expect(eventsForStep(p, 16, 0).some((e) => e.trackId === 'kick')).toBe(false);
  });
  it('Microtiming verschiebt den Trigger', () => {
    const p = base();
    p.tracks[0].steps[0].micro = 0.25;
    const e = eventsForStep(p, 0, 1).find((x) => x.trackId === 'kick')!;
    expect(e.time).toBeCloseTo(1 + 0.25 * stepDuration(p.bpm));
  });
});

describe('validate', () => {
  it('klemmt extreme Werte und verwirft Müll', () => {
    const p = JSON.parse(JSON.stringify(generateProject({ genre: 'trap', seed: 1 })));
    p.bpm = 9999; p.swing = 3; p.masterVolume = -4;
    p.tracks[0].steps[0].vel = 50; p.tracks[0].steps[0].note = 1e9; p.tracks[0].params.decay = 1000;
    p.tracks[1].voice = 'evil';
    const r = validateProject(p);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.project.bpm).toBe(300); expect(r.project.swing).toBe(0.75); expect(r.project.masterVolume).toBe(0);
      expect(r.project.tracks[0].steps[0].vel).toBe(1); expect(r.project.tracks[0].steps[0].note).toBe(127);
      expect(r.project.tracks[0].params.decay).toBe(2);
      expect(r.project.tracks.find((t) => t.id === 'snare')).toBeUndefined();
      expect(r.warnings.length).toBe(1);
    }
    expect(validateProject(null).ok).toBe(false);
    expect(validateProject({ version: 2, tracks: [] }).ok).toBe(false);
    const nan = JSON.parse(JSON.stringify(generateProject({ genre: 'trap', seed: 1 })));
    nan.bpm = 'abc';
    const r2 = validateProject(nan);
    expect(r2.ok && r2.project.bpm).toBe(120);
  });
});

describe('wav', () => {
  it('schreibt gültigen RIFF-Header', () => {
    const l = new Float32Array([0, 1, -1, 0.5]);
    const w = encodeWav({ numberOfChannels: 2, sampleRate: 44100, length: 2, getChannelData: (c) => (c === 0 ? l.slice(0, 2) : l.slice(2)) });
    const dv = new DataView(w.buffer);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...w.slice(8, 12))).toBe('WAVE');
    expect(dv.getUint32(40, true)).toBe(8);
    expect(w.length).toBe(44 + 8);
    expect(dv.getInt16(46, true)).toBe(-32768);
    expect(dv.getInt16(48, true)).toBe(32767);
  });
});
