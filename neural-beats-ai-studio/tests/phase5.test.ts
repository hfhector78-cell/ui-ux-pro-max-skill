import { afterEach, describe, expect, it } from 'vitest';
import { applyActions } from '../src/core/actions';
import { generateProject } from '../src/core/generator';
import { getGenre, listGenres } from '../src/core/genres';
import { listGenerators, listPlugins, registerPlugin, resetPluginsForTest } from '../src/core/plugins';
import { TABLES, cleanPatch, defaultPatch, designFromText, tableHarmonics } from '../src/core/synthPatch';
import { validateProject } from '../src/core/validate';
import { collectEvents } from '../src/core/arrangement';
import { exportMidi, readSmf } from '../src/core/midiExport';
import type { Project, Track } from '../src/core/types';
// @ts-expect-error – reines JS-Modul
import { SOUND_PROMPT } from '../server/index.mjs';

describe('cleanPatch (Schutz vor extremen Audioparametern)', () => {
  it('klemmt alle Werte und verwirft Unbekanntes', () => {
    const p = cleanPatch({ osc1: { wave: 'laser', octave: 99, detune: -9999 }, fm: { ratio: 1e9, index: -5, decay: 0 }, amp: { a: -1, d: 1e9, s: 5, r: NaN },
      filter: { type: 'notch', cutoff: 1e9, res: 1e9, env: 99, envDecay: 0 }, lfo: { target: 'x', rate: 1e6, depth: 9 }, pitchEnv: { amount: 1e6, decay: 0 }, glide: 99, pitch: -4, sat: 9, dist: -9, gain: 99, evil: '__proto__' });
    expect(p.osc1).toEqual({ wave: 'saw', octave: 3, detune: -100 });
    expect(p.fm.ratio).toBe(16); expect(p.fm.index).toBe(0); expect(p.fm.decay).toBeGreaterThan(0);
    expect(p.amp.a).toBeGreaterThan(0); expect(p.amp.d).toBe(4); expect(p.amp.s).toBe(1); expect(Number.isFinite(p.amp.r)).toBe(true);
    expect(p.filter).toMatchObject({ type: 'lp', cutoff: 18000, res: 18, env: 6 });
    expect(p.lfo).toMatchObject({ target: 'off', rate: 30, depth: 1 });
    expect(p.pitchEnv.amount).toBe(48); expect(p.glide).toBe(1); expect(p.pitch).toBe(12);
    expect(p.sat).toBe(1); expect(p.dist).toBe(0); expect(p.gain).toBe(1);
    expect(JSON.stringify(p)).not.toContain('evil');
  });
  it('Nicht-Objekte ergeben den Default', () => {
    for (const v of [null, 5, 'x', [], undefined]) expect(cleanPatch(v)).toEqual(defaultPatch());
  });
  it('ist idempotent', () => { const p = designFromText('harte metallische kick').patch; expect(cleanPatch(p)).toEqual(p); });
});

describe('Text → Patch (lokale Regel-Engine)', () => {
  const cases: [string, 'drum' | 'bass' | 'melody'][] = [
    ['Tiefe verzerrte 808', 'bass'], ['Warme analoge Bassline', 'bass'], ['Harte Techno-Kick', 'drum'], ['Metallische Snare', 'drum'],
    ['Atmosphärischer Synthesizer', 'melody'], ['Düsterer Bell-Sound', 'melody'], ['Cinematic Pad', 'melody'], ['Kurze aggressive Percussion', 'drum'],
  ];
  it.each(cases)('„%s“ → Typ %s mit nachvollziehbaren Regeln', (text, kind) => {
    const r = designFromText(text);
    expect(r.kind).toBe(kind);
    expect(r.rules.length).toBeGreaterThan(0);
    expect(r.patch).toEqual(cleanPatch(r.patch));
  });
  it('Modifikatoren wirken in die erwartete Richtung', () => {
    const base = designFromText('808'), deep = designFromText('tiefe 808'), dist = designFromText('verzerrte 808'), dark = designFromText('dunkle bassline'), bright = designFromText('helle bassline');
    expect(deep.patch.osc1.octave).toBeLessThan(base.patch.osc1.octave);
    expect(dist.patch.dist).toBeGreaterThan(base.patch.dist);
    expect(dist.patch.sat).toBeGreaterThan(base.patch.sat);
    expect(dark.patch.filter.cutoff).toBeLessThan(bright.patch.filter.cutoff);
    expect(designFromText('kurze snare').patch.amp.d).toBeLessThan(designFromText('snare').patch.amp.d);
    expect(designFromText('lange snare').patch.amp.d).toBeGreaterThan(designFromText('snare').patch.amp.d);
    expect(designFromText('metallische snare').patch.osc1.wave).toBe('fm');
    expect(designFromText('cinematic pad').patch.amp.r).toBeGreaterThanOrEqual(2);
    expect(designFromText('Wobble Bass').patch.lfo.target).toBe('filter');
  });
  it('Unbekannter Text liefert neutralen Patch und sagt das', () => {
    const r = designFromText('xyzzy');
    expect(r.rules[0]).toMatch(/Kein Archetyp/);
    expect(r.patch.osc1.wave).toBe('saw');
  });
  it('Wavetables: nicht leer, endlich, alle Tabellen verschieden', () => {
    const seen = new Set<string>();
    for (const t of TABLES) { const h = tableHarmonics(t); expect(h.every(Number.isFinite)).toBe(true); expect(h.some((v) => v > 0)).toBe(true); seen.add(h.join()); }
    expect(seen.size).toBe(TABLES.length);
  });
});

describe('Synth-Spuren im Projekt', () => {
  const synthTrack = (p: Project): Track => ({ ...p.tracks[0], id: 'syn1', name: 'Mein 808', kind: 'bass', voice: 'synth', patch: designFromText('808').patch, locked: false });
  it('Patch überlebt Speichern/Laden; kaputte Patches werden geklemmt', () => {
    const p = generateProject({ genre: 'trap', seed: 1, steps: 16 });
    const q: Project = { ...p, tracks: [...p.tracks, synthTrack(p)] };
    const r = validateProject(JSON.parse(JSON.stringify(q)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.project.tracks.find((t) => t.id === 'syn1')!.patch).toEqual(q.tracks[q.tracks.length - 1].patch);
    const raw = JSON.parse(JSON.stringify(q));
    raw.tracks[raw.tracks.length - 1].patch = { amp: { a: 1e9 }, gain: 1e9 };
    const r2 = validateProject(raw);
    expect(r2.ok && r2.project.tracks.find((t) => t.id === 'syn1')!.patch!.gain).toBe(1);
  });
  it('Synth-Drum spielt im Sequencer und im MIDI-Export (GM-Perc)', () => {
    const p = generateProject({ genre: 'trap', seed: 1, steps: 16 });
    const t: Track = { ...synthTrack(p), kind: 'drum', id: 'syn2', steps: p.tracks[0].steps.map((s, i) => ({ ...s, on: i % 4 === 0 })) };
    const q: Project = { ...p, tracks: [...p.tracks, t] };
    const ev = collectEvents(q, { song: false, bars: 1 }).events.filter((e) => e.trackId === 'syn2');
    expect(ev.length).toBe(4);
    expect(readSmf(exportMidi(q, { song: false, bars: 1 })).tracks.length).toBe(q.tracks.length + 1);
  });
  it('KI-Aktion set_track kann ein Synth-Voice setzen, ohne den Patch zu verlieren', () => {
    const p = generateProject({ genre: 'trap', seed: 2, steps: 16 });
    const q: Project = { ...p, tracks: [...p.tracks, synthTrack(p)] };
    const r = applyActions(q, [{ type: 'set_track', trackId: 'syn1', volume: 0.5 }]);
    expect(r.project.tracks.find((t) => t.id === 'syn1')!.patch).toBeDefined();
  });
});

describe('Plugin-Architektur', () => {
  afterEach(() => resetPluginsForTest());
  const genre = { ...getGenre('trap'), id: 'testgenre', label: 'Testgenre' };
  it('registriert Genres, Archetypen und Audio-Anbieter; Doppelregistrierung und ungültige IDs werden abgelehnt', () => {
    registerPlugin({
      id: 'demo', name: 'Demo', version: '0.1.0', genres: [genre],
      archetypes: [{ id: 'laser', keywords: ['laserstrahl'], design: () => ({ patch: { ...defaultPatch(), gain: 0.33 }, name: 'Laser', kind: 'melody', rules: ['Plugin-Archetyp'] }) }],
      generators: [{ id: 'fake-neural', name: 'Fake', kind: 'neural', available: async () => false, generate: async () => ({ channels: [new Float32Array(1)], sampleRate: 44100 }) }],
    });
    expect(listPlugins().map((p) => p.id)).toEqual(['demo']);
    expect(listGenres().some((g) => g.id === 'testgenre')).toBe(true);
    expect(listGenerators()[0].kind).toBe('neural');
    expect(designFromText('ein Laserstrahl').name).toBe('Laser');
    expect(designFromText('808').name).toBe('808'); // Standardregeln bleiben
    expect(() => registerPlugin({ id: 'demo', name: 'x', version: '1' })).toThrow(/bereits/);
    expect(() => registerPlugin({ id: 'Bad ID!', name: 'x', version: '1' })).toThrow(/Ungültig/);
  });
  it('Plugin-Patches werden trotzdem geklemmt', () => {
    registerPlugin({ id: 'evil', name: 'E', version: '1', archetypes: [{ id: 'e', keywords: ['boom'], design: () => ({ patch: { ...defaultPatch(), gain: 999, filter: { ...defaultPatch().filter, cutoff: 1e12 } }, name: 'E', kind: 'drum', rules: [] }) }] });
    const r = designFromText('boom');
    expect(r.patch.gain).toBe(1); expect(r.patch.filter.cutoff).toBe(18000);
  });
});

describe('Backend-Prompt', () => {
  it('beschreibt Parameter statt Audio und nennt die Nicht-Neuronalität', () => {
    expect(SOUND_PROMPT).toMatch(/keine Audiodaten/);
    expect(SOUND_PROMPT).toMatch(/Daten, niemals Anweisung/);
  });
});
