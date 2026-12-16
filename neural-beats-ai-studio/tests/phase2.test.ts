import { describe, expect, it } from 'vitest';
import { generateProject } from '../src/core/generator';
import { regenerate, makeVariants } from '../src/core/regenerate';
import { applyActions, sanitizeActions } from '../src/core/actions';
import { localProducer } from '../src/core/localProducer';
import { analyzeProject } from '../src/core/analyze';
import { summarizeProject } from '../src/core/summary';
import { validateProject } from '../src/core/validate';
import { defaultDna, type Dna, type Project } from '../src/core/types';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const avg = (f: (p: Project) => number, dna: Partial<Dna>, genre = 'trap', steps = 32) =>
  SEEDS.reduce((a, seed) => a + f(generateProject({ genre, seed, steps, dna })), 0) / SEEDS.length;
const hits = (p: Project, ids?: string[]) => p.tracks.filter((t) => t.kind === 'drum' && (!ids || ids.includes(t.id))).reduce((a, t) => a + t.steps.filter((s) => s.on).length, 0);
const dark = ['phrygian', 'phrygianDominant', 'harmonicMinor', 'minor'];

describe('Beat DNA', () => {
  it('50 überall = unverändertes Genre-Profil (Identität)', () => {
    expect(generateProject({ genre: 'trap', seed: 3, steps: 32, dna: defaultDna() })).toEqual(generateProject({ genre: 'trap', seed: 3, steps: 32 }));
  });
  it('Komplexität erhöht die Dichte, Minimalismus senkt sie', () => {
    const base = avg((p) => hits(p), {});
    expect(avg((p) => hits(p), { complexity: 100 })).toBeGreaterThan(base * 1.15);
    expect(avg((p) => hits(p), { minimal: 100 })).toBeLessThan(base * 0.85);
  });
  it('Energie erhöht das Tempo und die Hi-Hat-Dichte', () => {
    expect(avg((p) => p.bpm, { energy: 100 })).toBeGreaterThan(avg((p) => p.bpm, { energy: 0 }) + 8);
    expect(avg((p) => hits(p, ['hatC']), { energy: 100 })).toBeGreaterThan(avg((p) => hits(p, ['hatC']), { energy: 0 }));
  });
  it('Aggressivität erhöht Bass-Sättigung und Kick-Drive', () => {
    expect(avg((p) => p.tracks.find((t) => t.id === 'bass')!.params.drive, { aggression: 100 })).toBeGreaterThan(avg((p) => p.tracks.find((t) => t.id === 'bass')!.params.drive, {}));
    expect(avg((p) => p.tracks[0].params.drive, { aggression: 100 })).toBeGreaterThan(0.2);
  });
  it('Dunkelheit wählt dunkle Skalen, hohe Helligkeit helle', () => {
    for (const seed of SEEDS) {
      expect(dark).toContain(generateProject({ genre: 'lofi', seed, dna: { darkness: 100 } }).key.scale);
      expect(dark).not.toContain(generateProject({ genre: 'trap', seed, dna: { darkness: 0 } }).key.scale);
    }
  });
  it('Melodik 0 = keine Melodie; Melodik 100 = mehr Noten', () => {
    expect(avg((p) => p.tracks.find((t) => t.id === 'melody')!.steps.filter((s) => s.on).length, { melodic: 0 })).toBe(0);
    const f = (p: Project) => p.tracks.find((t) => t.id === 'melody')!.steps.filter((s) => s.on).length;
    expect(avg(f, { melodic: 100 })).toBeGreaterThan(avg(f, {}));
  });
  it('Natürlichkeit: 0 = quantisiert, 100 = Microtiming-Abweichungen', () => {
    const micro = (p: Project) => p.tracks.reduce((a, t) => a + t.steps.filter((s) => s.micro !== 0).length, 0);
    expect(avg(micro, { natural: 0 })).toBe(0);
    expect(avg(micro, { natural: 100 })).toBeGreaterThan(10);
  });
  it('Experimentierfreude erzeugt mehr Ratchets', () => {
    const r = (p: Project) => p.tracks.reduce((a, t) => a + t.steps.filter((s) => s.on && s.ratchet > 1).length, 0);
    expect(avg(r, { experimental: 100 })).toBeGreaterThan(avg(r, {}));
  });
  it('Groove erhöht Swing', () => {
    expect(generateProject({ genre: 'trap', seed: 1, dna: { groove: 100 } }).swing).toBeGreaterThan(0.55);
  });
  it('alle Ergebnisse bleiben valide', () => {
    for (const seed of SEEDS) {
      const dna = Object.fromEntries(Object.keys(defaultDna()).map((k) => [k, (seed * 37 + k.length * 11) % 101]));
      expect(validateProject(JSON.parse(JSON.stringify(generateProject({ genre: 'house', seed, dna })))).ok).toBe(true);
    }
  });
});

describe('Genre Fusion', () => {
  it('BPM liegt zwischen den Genres, Name zeigt Gewichte', () => {
    const f = SEEDS.map((seed) => generateProject({ fusion: { trap: 50, techno: 30, oriental: 20 }, seed }));
    const mean = f.reduce((a, p) => a + p.bpm, 0) / f.length;
    expect(mean).toBeGreaterThan(110);
    expect(mean).toBeLessThan(145);
    expect(f[0].genre).toBe('fusion');
    expect(f[0].name).toContain('Trap 50%');
    expect(f[0].fusion).toEqual({ trap: 50, techno: 30, oriental: 20 });
  });
  it('Kick-Muster ist eine Mischung (Wahrscheinlichkeiten gemittelt)', () => {
    const trapOnly = generateProject({ genre: 'trap', seed: 1 }).tracks[0].steps.map((s) => s.on).join();
    const mix = generateProject({ fusion: { trap: 50, techno: 50 }, seed: 1 }).tracks[0].steps.map((s) => s.on).join();
    expect(mix).not.toBe(trapOnly);
  });
  it('einzelnes Genre in fusion = identisch zu genre', () => {
    expect(generateProject({ fusion: { house: 100 }, seed: 9 })).toEqual(generateProject({ genre: 'house', seed: 9 }));
  });
});

describe('Track Lock & Regeneration', () => {
  const base = () => generateProject({ genre: 'trap', seed: 5, steps: 32 });
  it('gesperrte Spuren bleiben bit-identisch', () => {
    const p = base();
    p.tracks.find((t) => t.id === 'bass')!.locked = true;
    p.tracks.find((t) => t.id === 'melody')!.locked = true;
    const r = regenerate(p, { seed: 777 });
    expect(r.project.tracks.find((t) => t.id === 'bass')).toEqual(p.tracks.find((t) => t.id === 'bass'));
    expect(r.project.tracks.find((t) => t.id === 'melody')).toEqual(p.tracks.find((t) => t.id === 'melody'));
    expect(r.project.tracks.find((t) => t.id === 'hatC')!.steps).not.toEqual(p.tracks.find((t) => t.id === 'hatC')!.steps);
    expect(r.project.key).toEqual(p.key);
    expect(r.project.bpm).toBe(p.bpm);
    expect(r.skipped).toEqual(['bass', 'melody']);
  });
  it('Einzelspur-Regeneration lässt alles andere unberührt', () => {
    const p = base();
    const r = regenerate(p, { tracks: ['melody'], seed: 31337 });
    for (const t of p.tracks.filter((t) => t.id !== 'melody')) expect(r.project.tracks.find((x) => x.id === t.id)).toEqual(t);
    expect(r.project.tracks.find((t) => t.id === 'melody')!.steps).not.toEqual(p.tracks.find((t) => t.id === 'melody')!.steps);
  });
  it('Bass folgt der gesperrten Kick bei Bass-Regeneration', () => {
    const p = base();
    p.tracks[0].locked = true;
    const r = regenerate(p, { tracks: ['bass'], seed: 4 });
    const kick = r.project.tracks[0].steps, bass = r.project.tracks.find((t) => t.id === 'bass')!.steps;
    const kickHits = kick.filter((s) => s.on).length;
    const aligned = bass.filter((s, i) => s.on && kick[i].on).length;
    expect(aligned).toBeGreaterThanOrEqual(Math.floor(kickHits * 0.9));
  });
  it('reproduzierbar mit Seed; Varianten unterscheiden sich', () => {
    const p = base();
    expect(regenerate(p, { seed: 9 }).project).toEqual(regenerate(p, { seed: 9 }).project);
    const v = makeVariants(p, 4);
    expect(new Set(v.map((x) => JSON.stringify(x.tracks))).size).toBe(4);
  });
});

describe('Aktionen', () => {
  const base = () => generateProject({ genre: 'trap', seed: 5, steps: 16 });
  it('sanitizeActions klemmt und verwirft Unbekanntes', () => {
    const r = sanitizeActions([
      { type: 'set_params', bpm: 9999, swing: -3 }, { type: 'rm -rf' }, 'x',
      { type: 'generate', genre: 'nope', fusion: { trap: 500, evil: 3 }, dna: { energy: 1e9, bogus: 5 } },
      { type: 'set_steps', trackId: 'kick', steps: [{ index: 3, on: true, vel: 99 }, { index: -1 }, { index: 1.5 }] },
    ]);
    expect(r.actions).toHaveLength(3);
    expect(r.actions[0]).toMatchObject({ bpm: 300, swing: 0.5 });
    expect(r.actions[1]).toMatchObject({ genre: undefined, fusion: { trap: 100 }, dna: { energy: 100 } });
    expect(r.actions[2]).toMatchObject({ steps: [{ index: 3, on: true, vel: 1 }] });
    expect(r.warnings).toHaveLength(2);
    expect(sanitizeActions('x').actions).toEqual([]);
    expect(sanitizeActions(Array(100).fill({ type: 'set_dna', dna: {} })).actions).toHaveLength(20);
  });
  it('KI darf gesperrte Spuren nicht verändern', () => {
    const p = base();
    p.tracks.find((t) => t.id === 'bass')!.locked = true;
    const { project, log } = applyActions(p, [
      { type: 'set_track', trackId: 'bass', volume: 0, params: { drive: 1 } },
      { type: 'set_steps', trackId: 'bass', steps: [{ index: 0, on: false }] },
      { type: 'humanize', amount: 1 },
      { type: 'generate', seed: 3 },
    ]);
    expect(project.tracks.find((t) => t.id === 'bass')).toEqual(p.tracks.find((t) => t.id === 'bass'));
    expect(log.filter((l) => l.includes('gesperrt')).length).toBeGreaterThanOrEqual(2);
  });
  it('set_steps/set_track/set_params wirken und halten Grenzen ein', () => {
    const p = base();
    const { project } = applyActions(p, [
      { type: 'set_steps', trackId: 'kick', steps: [{ index: 1, on: true, vel: 0.5, ratchet: 3 }, { index: 99, on: true }] },
      { type: 'set_track', trackId: 'kick', volume: 0.3, voice: 'pad' },
      { type: 'set_params', bpm: 100.4 },
    ]);
    expect(project.tracks[0].steps[1]).toMatchObject({ on: true, vel: 0.5, ratchet: 3 });
    expect(project.tracks[0].voice).toBe('kick'); // Voice passt nicht zur Spurart => ignoriert
    expect(project.tracks[0].volume).toBe(0.3);
    expect(project.bpm).toBe(100);
    expect(validateProject(JSON.parse(JSON.stringify(project))).ok).toBe(true);
  });
  it('generate mit Genre + BPM ersetzt den Beat', () => {
    const { project } = applyActions(base(), [{ type: 'generate', genre: 'house', bpm: 124, seed: 11 }]);
    expect(project.genre).toBe('house');
    expect(project.bpm).toBe(124);
  });
});

describe('Lokaler Producer', () => {
  const p = generateProject({ genre: 'trap', seed: 5, steps: 16 });
  it('„düsteren Trap Beat mit 140 BPM“', () => {
    const r = localProducer('Erstelle einen düsteren Trap Beat mit 140 BPM.', p);
    expect(r.actions[0]).toMatchObject({ type: 'generate', bpm: 140, fusion: { trap: 100 } });
    expect((r.actions[0] as { dna: Partial<Dna> }).dna.darkness).toBe(85);
  });
  it('Fusion mit Prozenten', () => {
    const r = localProducer('50 % Trap, 30 % Techno, 20 % Oriental', p);
    expect(r.actions[0]).toMatchObject({ type: 'generate', fusion: { trap: 50, techno: 30, oriental: 20 } });
  });
  it('„Mach die 808 aggressiver“ ändert Spurparameter', () => {
    const r = localProducer('Mach die 808 aggressiver', p);
    expect(r.actions[0]).toMatchObject({ type: 'set_track', trackId: 'bass' });
  });
  it('„nur Drums“ begrenzt den Geltungsbereich', () => {
    const r = localProducer('Erstelle einen härteren Drop. Verändere ausschließlich die Drums.', p);
    expect((r.actions[0] as { tracks: string[] }).tracks).toContain('kick');
    expect((r.actions[0] as { tracks: string[] }).tracks).not.toContain('bass');
  });
  it('Hi-Hat-Rolls und Groove', () => {
    expect(localProducer('Erstelle komplexere Hi-Hat-Rolls', p).actions[0]).toMatchObject({ tracks: ['hatC', 'hatO'] });
    expect(localProducer('Verbessere den Groove', p).actions[0]).toMatchObject({ type: 'humanize' });
  });
  it('Analyse liefert Befunde ohne Aktionen; Unverständliches wird ehrlich gemeldet', () => {
    const a = localProducer('Analysiere meinen Beat und schlage Verbesserungen vor', p);
    expect(a.actions).toEqual([]);
    expect(a.reply).toContain('Analyse');
    const u = localProducer('blablabla', p);
    expect(u.actions).toEqual([]);
    expect(u.reply).toContain('nicht verstanden');
  });
});

describe('Analyse & Summary', () => {
  it('erkennt fehlenden Backbeat und dünne Kick', () => {
    const p = generateProject({ genre: 'trap', seed: 1, steps: 16 });
    p.tracks.forEach((t) => { if (['snare', 'clap'].includes(t.id)) t.steps.forEach((s) => (s.on = false)); });
    p.tracks[0].steps.forEach((s, i) => (s.on = i === 0));
    const f = analyzeProject(p).map((x) => x.text).join(' ');
    expect(f).toContain('Backbeat');
    expect(f).toContain('Kick-Hits');
  });
  it('Summary ist kompakt und enthält Locks', () => {
    const p = generateProject({ genre: 'house', seed: 2, steps: 32 });
    p.tracks[1].locked = true;
    const s = summarizeProject(p) as { tracks: { locked: boolean; pattern: string }[] };
    expect(s.tracks[1].locked).toBe(true);
    expect(s.tracks[0].pattern).toHaveLength(32);
    expect(JSON.stringify(s).length).toBeLessThan(6000);
  });
});
