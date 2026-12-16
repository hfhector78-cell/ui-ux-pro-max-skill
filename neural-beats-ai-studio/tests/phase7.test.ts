import { describe, expect, it } from 'vitest';
import { generateProject } from '../src/core/generator';
import { listGenres } from '../src/core/genres';
import { applyActions } from '../src/core/actions';
import { producerMixer } from '../src/core/producerMix';
import { cleanMixer } from '../src/core/validate';
import { defaultDna } from '../src/core/types';

describe('Produzierter Grundmix', () => {
  it('jede Rolle bekommt einen eigenen, gültigen Mix; Ergebnis ist klemm-stabil', () => {
    const p = generateProject({ genre: 'trap', seed: 7 });
    const by = (id: string) => p.tracks.find((t) => t.id === id)!.mixer;
    expect(by('kick').comp.on).toBe(true);
    expect(by('hatC').filter.type).toBe('hp');
    expect(by('hatC').width).toBeGreaterThan(1);
    expect(by('bass').width).toBe(0); // Sub bleibt mono
    expect(by('bass').sidechain).toBeGreaterThan(0);
    expect(by('melody').sendReverb).toBeGreaterThan(0);
    for (const t of p.tracks) expect(cleanMixer(t.mixer)).toEqual(t.mixer);
  });
  it('für alle Genres, Seeds und DNA-Extreme innerhalb der Grenzen', () => {
    for (const g of listGenres()) for (const v of [0, 100]) {
      const dna = Object.fromEntries(Object.keys(defaultDna()).map((k) => [k, v]));
      const p = generateProject({ genre: g.id, seed: 3, dna });
      for (const t of p.tracks) expect(cleanMixer(t.mixer)).toEqual(t.mixer);
    }
  });
  it('Beat DNA verschiebt den Mix: Aggressivität → mehr Sättigung, Atmosphäre → mehr Hall, Dunkelheit → weniger Höhen', () => {
    const t = generateProject({ genre: 'trap', seed: 7 }).tracks;
    const lo = { ...defaultDna(), aggression: 0, atmosphere: 0, darkness: 0 };
    const hi = { ...defaultDna(), aggression: 100, atmosphere: 100, darkness: 100 };
    const bass = t.find((x) => x.id === 'bass')!, mel = t.find((x) => x.id === 'melody')!, sn = t.find((x) => x.id === 'snare')!;
    expect(producerMixer(bass, hi).dist).toBeGreaterThan(producerMixer(bass, lo).dist);
    expect(producerMixer(mel, hi).sendReverb).toBeGreaterThan(producerMixer(mel, lo).sendReverb);
    expect(producerMixer(sn, hi).eq.high).toBeLessThan(producerMixer(sn, lo).eq.high);
  });
  it('mix:false liefert neutrale Regler; Muster und Seed sind identisch (nur der Mix unterscheidet sich)', () => {
    const a = generateProject({ genre: 'house', seed: 11, mix: false });
    const b = generateProject({ genre: 'house', seed: 11 });
    expect(a.tracks.map((t) => t.steps)).toEqual(b.tracks.map((t) => t.steps));
    expect(a.tracks.every((t) => !t.mixer.comp.on && t.mixer.sendReverb === 0)).toBe(true);
  });
  it('„Neuer Beat“ und DNA-Neuerzeugung (Beat-Finder) respektieren gesperrte Spuren inkl. ihres Mixers', () => {
    const p0 = generateProject({ genre: 'trap', seed: 1 });
    const kick = p0.tracks.find((t) => t.id === 'kick')!;
    const p = { ...p0, tracks: p0.tracks.map((t) => (t.id === 'kick' ? { ...t, locked: true, mixer: { ...t.mixer, dist: 0.5 } } : t)) };
    const r = applyActions(p, [{ type: 'generate', seed: 99, dna: { aggression: 90 } }]).project;
    expect(r.tracks.find((t) => t.id === 'kick')!.steps).toEqual(kick.steps);
    expect(r.tracks.find((t) => t.id === 'kick')!.mixer.dist).toBe(0.5);
    expect(r.tracks.find((t) => t.id === 'snare')!.steps).not.toEqual(p.tracks.find((t) => t.id === 'snare')!.steps);
  });
});
