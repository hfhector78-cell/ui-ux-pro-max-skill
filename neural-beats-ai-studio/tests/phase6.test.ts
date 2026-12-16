import { describe, expect, it } from 'vitest';
import { generateProject } from '../src/core/generator';
import { applyPreset, capturePreset, cleanPreset, exportPresets, factoryPresets, importPresets, searchPresets, type Preset } from '../src/core/presets';
import { BEGINNER_VIEWS, normalizeView, parseMode, visibleViews } from '../src/core/uiMode';
import { cleanPatch, defaultPatch } from '../src/core/synthPatch';
import { defaultMixer, type Project } from '../src/core/types';

const proj = (): Project => generateProject({ genre: 'trap', seed: 5, steps: 16 });
const synthProject = (): Project => {
  const p = proj();
  return { ...p, tracks: p.tracks.map((t, i) => (i === 0 ? { ...t, voice: 'synth' as const, patch: { ...defaultPatch(), filter: { ...defaultPatch().filter, cutoff: 1234 } } } : t)) };
};

describe('UI-Modus', () => {
  it('Beginner sieht weniger Ansichten, Pro alle', () => {
    expect(visibleViews('pro').length).toBe(9);
    expect(visibleViews('beginner').map(([id]) => id)).toEqual([...BEGINNER_VIEWS]);
    expect(visibleViews('beginner').length).toBeLessThan(visibleViews('pro').length);
  });
  it('normalizeView fällt auf den Sequencer zurück', () => {
    expect(normalizeView('beginner', 'mixer')).toBe('seq');
    expect(normalizeView('beginner', 'pads')).toBe('pads');
    expect(normalizeView('pro', 'mixer')).toBe('mixer');
  });
  it('parseMode: unbekannt/leer → beginner', () => {
    expect(parseMode('pro')).toBe('pro');
    for (const v of [null, undefined, '', 'x', 1]) expect(parseMode(v)).toBe('beginner');
  });
});

describe('Presets', () => {
  it('Werks-Presets sind gültig, eindeutig und schreibgeschützt', () => {
    const f = factoryPresets();
    expect(new Set(f.map((p) => p.id)).size).toBe(f.length);
    expect(f.every((p) => p.factory && p.id.startsWith('factory:'))).toBe(true);
    for (const k of ['patch', 'mixer', 'dna'] as const) expect(f.some((p) => p.kind === k)).toBe(true);
    for (const p of f) expect(cleanPreset({ ...p, id: 'x-' + p.id.replace(/\W/g, '') })?.kind).toBe(p.kind);
  });
  it('cleanPreset klemmt extreme Werte und lehnt Unbrauchbares ab', () => {
    const m = cleanPreset({ id: 'a1', kind: 'mixer', name: ' Test ', created: 1, data: { gain: 999, dist: -5, eq: { low: 99 }, width: 50 } })!;
    const d = m.data as ReturnType<typeof defaultMixer>;
    expect(m.name).toBe('Test');
    expect(d.gain).toBe(24); expect(d.dist).toBe(0); expect(d.eq.low).toBe(18); expect(d.width).toBe(2);
    expect(cleanPreset(null)).toBeNull();
    expect(cleanPreset({ id: 'a', kind: 'evil', name: 'x', data: {} })).toBeNull();
    expect(cleanPreset({ id: 'bad id!', kind: 'mixer', name: 'x', data: {} })).toBeNull();
    expect(cleanPreset({ id: 'a', kind: 'mixer', name: '   ', data: {} })).toBeNull();
    expect(cleanPreset({ id: 'factory:x', kind: 'mixer', name: 'x', data: {} })).toBeNull();
    expect(cleanPreset({ id: 'a', kind: 'project', name: 'x', data: { kaputt: true } })).toBeNull();
    const patch = cleanPreset({ id: 'p', kind: 'patch', name: 'x', data: { filter: { cutoff: 1e9 }, fm: { index: 1e6 } } })!.data as ReturnType<typeof defaultPatch>;
    expect(patch.filter.cutoff).toBeLessThanOrEqual(20000);
    expect(patch.fm.index).toBeLessThanOrEqual(12);
    expect(patch).toEqual(cleanPatch(patch));
    expect(cleanPreset({ id: 'q', kind: 'mixer', name: 'x', factory: true, data: {} })!.factory).toBe(false);
  });
  it('capturePreset: Mixer, DNA, Patch, Projekt; Fehlerfälle', () => {
    const p = synthProject();
    const id = p.tracks[0].id;
    expect(capturePreset('mixer', 'Mein Mix', p, id)).toMatchObject({ kind: 'mixer', name: 'Mein Mix', factory: false });
    expect(capturePreset('dna', 'D', p, id)).toMatchObject({ kind: 'dna' });
    expect(capturePreset('project', 'P', p, id)).toMatchObject({ kind: 'project' });
    const patch = capturePreset('patch', 'Patch', p, id) as Preset;
    expect((patch.data as ReturnType<typeof defaultPatch>).filter.cutoff).toBe(1234);
    expect(typeof capturePreset('patch', 'x', p, p.tracks[1].id)).toBe('string'); // keine Synth-Spur
    expect(typeof capturePreset('mixer', '  ', p, id)).toBe('string');
    expect(typeof capturePreset('mixer', 'x', p, 'gibtsnicht')).toBe('string');
  });
  it('Mixer-Preset anwenden: nur die Zielspur ändert sich; gesperrte Spur bleibt unverändert', () => {
    const p = proj();
    const preset = factoryPresets().find((x) => x.id === 'factory:mix-punch')!;
    const id = p.tracks[1].id;
    const r = applyPreset(p, preset, id);
    expect(r.project.tracks[1].mixer.comp.on).toBe(true);
    expect(r.project.tracks[0].mixer).toEqual(p.tracks[0].mixer);
    expect(r.project.engine).toBe('manual');
    const locked = { ...p, tracks: p.tracks.map((t, i) => (i === 1 ? { ...t, locked: true } : t)) };
    const r2 = applyPreset(locked, preset, id);
    expect(r2.project).toBe(locked);
    expect(r2.log).toMatch(/gesperrt/);
  });
  it('Patch-Preset: wird Synth-Spur, Pattern bleibt; Sample-Spur und Lock werden abgelehnt', () => {
    const p = proj();
    const preset = factoryPresets().find((x) => x.kind === 'patch')!;
    const id = p.tracks[1].id;
    const r = applyPreset(p, preset, id);
    expect(r.project.tracks[1].voice).toBe('synth');
    expect(r.project.tracks[1].steps).toEqual(p.tracks[1].steps);
    const sample = { ...p, tracks: p.tracks.map((t, i) => (i === 1 ? { ...t, kind: 'sample' as const } : t)) };
    expect(applyPreset(sample, preset, id).project).toBe(sample);
  });
  it('DNA-Preset setzt DNA (Fusion bleibt bei leerer Fusion); Projekt-Preset ersetzt validiert', () => {
    const p = proj();
    const dna = factoryPresets().find((x) => x.id === 'factory:dna-dark-trap')!;
    const r = applyPreset(p, dna, p.tracks[0].id);
    expect(r.project.dna.darkness).toBe(85);
    expect(r.project.fusion).toEqual(p.fusion);
    const other = generateProject({ genre: 'house', seed: 9, steps: 16 });
    const pr = capturePreset('project', 'Haus', other, other.tracks[0].id) as Preset;
    expect(applyPreset(p, pr, p.tracks[0].id).project.genre).toBe('house');
  });
  it('Export → Import round-trip; Import verwirft Müll und Dubletten; Werks-Presets werden nicht exportiert', () => {
    const p = proj();
    const a = capturePreset('mixer', 'A', p, p.tracks[0].id) as Preset;
    const b = capturePreset('dna', 'B', p, p.tracks[0].id) as Preset;
    const json = exportPresets([a, b, ...factoryPresets()]);
    const r = importPresets(json);
    if ('error' in r) throw new Error(r.error);
    expect(r.presets.map((x) => x.name)).toEqual(['A', 'B']);
    const dirty = JSON.stringify({ format: 'nb-presets', version: 1, presets: [a, a, { kind: 'x' }, 5, null] });
    const r2 = importPresets(dirty);
    if ('error' in r2) throw new Error(r2.error);
    expect(r2.presets.length).toBe(1);
    expect(r2.skipped).toBe(4);
    expect('error' in importPresets('kein json')).toBe(true);
    expect('error' in importPresets('{"format":"anders","presets":[]}')).toBe(true);
    expect('error' in importPresets('x'.repeat(9 * 1024 * 1024))).toBe(true);
  });
  it('Suche filtert nach Name und Art', () => {
    const f = factoryPresets();
    expect(searchPresets(f, 'trap').every((p) => /trap/i.test(p.name))).toBe(true);
    expect(searchPresets(f, '', 'dna').every((p) => p.kind === 'dna')).toBe(true);
    expect(searchPresets(f, 'zzzzzz')).toEqual([]);
  });
});
