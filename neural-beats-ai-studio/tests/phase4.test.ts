import { describe, expect, it } from 'vitest';
import { collectEvents, eventsForSongStep, hasSong, locate, songSteps } from '../src/core/arrangement';
import { laneValueAt } from '../src/core/automation';
import { makeBackup, readBackup } from '../src/core/backup';
import { applyActions, sanitizeActions } from '../src/core/actions';
import { buildArrangement, evolveSection, fillBar, rolesOf, tile, variation } from '../src/core/evolve';
import { generateProject } from '../src/core/generator';
import { mulberry32 } from '../src/core/rng';
import { adviseMix, applySuggestions, bandEnergy, integratedLufs, measure, type MixMeasurement } from '../src/core/mixAnalysis';
import { exportMidi, readSmf } from '../src/core/midiExport';
import { eventsForStep } from '../src/core/sequencer';
import { validateProject } from '../src/core/validate';
import { crc32, zipStore } from '../src/core/zip';
import type { AutomationLane, Project } from '../src/core/types';

const proj = (genre = 'trap', seed = 5): Project => generateProject({ genre, seed, steps: 16, mix: false }); // neutrale Regler: die Analyse-Regeln werden von einem Nullzustand aus geprüft
const withSong = (p: Project, tpl = 'standard'): Project => ({ ...p, arrangement: buildArrangement(p, tpl, p.seed) });
const sine = (f: number, amp: number, sr: number, sec: number) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / sr));

describe('Arrangement', () => {
  it('locate/songSteps stimmen mit den Abschnitten überein', () => {
    const p = withSong(proj());
    expect(hasSong(p)).toBe(true);
    expect(songSteps(p)).toBe(p.arrangement.reduce((n, s) => n + s.bars * 16, 0));
    const l = locate(p, 16 * p.arrangement[0].bars + 3)!;
    expect(l.index).toBe(1);
    expect(l.local).toBe(3);
    expect(locate(p, songSteps(p))).toBeNull();
  });
  it('alle Templates erzeugen gültige Abschnitte und überleben validateProject', () => {
    for (const tpl of ['standard', 'edm', 'short']) {
      const p = withSong(proj('house', 3), tpl);
      const v = validateProject(JSON.parse(JSON.stringify(p)));
      expect(v.ok).toBe(true);
      if (v.ok) expect(v.project.arrangement.length).toBe(p.arrangement.length);
      for (const s of p.arrangement) {
        expect(s.bars).toBeGreaterThanOrEqual(1);
        expect(s.bars).toBeLessThanOrEqual(8);
        for (const [id, steps] of Object.entries(s.patterns)) { expect(steps.length).toBe(s.bars * 16); expect(s.tracks).toContain(id); }
      }
    }
  });
  it('Abschnitte steuern, welche Spuren spielen; Intro hat keine Kick', () => {
    const p = withSong(proj());
    const intro = p.arrangement[0];
    const kickId = p.tracks.find((t) => t.voice === 'kick')!.id;
    expect(intro.tracks).not.toContain(kickId);
    const { events } = collectEvents({ ...p, arrangement: [intro] }, { song: true });
    expect(events.some((e) => e.trackId === kickId)).toBe(false);
    expect(events.length).toBeGreaterThan(0);
  });
  it('Song-Events sind deterministisch und entsprechen dem Loop, wenn der Abschnitt das Spurpattern nutzt', () => {
    const p = proj();
    const sec = { id: 's1', kind: 'verse' as const, name: 'V', bars: 2, tracks: p.tracks.map((t) => t.id), patterns: {}, vel: 1 };
    const song: Project = { ...p, arrangement: [sec] };
    for (let s = 0; s < 32; s++) expect(eventsForSongStep(song, s, 0)).toEqual(eventsForStep(p, s % 16, 0).map((e) => e));
    const a = collectEvents(song, { song: true }).events, b = collectEvents(song, { song: true }).events;
    expect(a).toEqual(b);
  });
  it('Abschnitts-Velocity skaliert und bleibt ≤ 1', () => {
    const p = proj();
    const tracks = p.tracks.map((t) => t.id);
    const mk = (vel: number): Project => ({ ...p, arrangement: [{ id: 's1', kind: 'hook', name: 'H', bars: 1, tracks, patterns: {}, vel }] });
    const hi = collectEvents(mk(1.3), { song: true }).events, lo = collectEvents(mk(0.5), { song: true }).events;
    expect(hi.every((e) => e.vel <= 1)).toBe(true);
    expect(lo.reduce((n, e) => n + e.vel, 0)).toBeLessThan(hi.reduce((n, e) => n + e.vel, 0));
  });
  it('validateProject klemmt/verwirft kaputte Arrangement- und Automationsdaten; alte Projekte laden', () => {
    const p = proj();
    const raw = JSON.parse(JSON.stringify(p));
    delete raw.arrangement; delete raw.automation;
    const old = validateProject(raw);
    expect(old.ok && old.project.arrangement).toEqual([]);
    raw.arrangement = [{ id: 'a b', kind: 'intro', bars: 4 }, { id: 'ok', kind: 'nope', bars: 4 }, { id: 'x1', kind: 'drop', bars: 99, tracks: ['kick', 'ghost'], vel: 9, patterns: { ghost: [{}], kick: [{ on: true }] } }];
    raw.automation = [{ id: 'l1', param: 'volume', trackId: 'ghost', points: [{ t: 0, v: 1 }] }, { id: 'l2', param: 'filter', trackId: 'kick', points: [{ t: 8, v: 5 }, { t: 0, v: 99999 }] }, { id: 'l3', param: 'bogus', points: [] }];
    const r = validateProject(raw);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.project.arrangement.map((s) => s.id)).toEqual(['x1']);
      const s = r.project.arrangement[0];
      expect(s.bars).toBe(8); expect(s.vel).toBe(1.3); expect(s.tracks).toEqual(['kick']);
      expect(Object.keys(s.patterns)).toEqual(['kick']);
      expect(s.patterns.kick.length).toBe(16);
      expect(r.project.automation.length).toBe(1);
      expect(r.project.automation[0].points).toEqual([{ t: 0, v: 20000 }, { t: 8, v: 20 }]);
    }
  });
});

describe('Automation', () => {
  const lane = (param: AutomationLane['param'], pts: [number, number][]): AutomationLane => ({ id: 'l', param, trackId: 'kick', points: pts.map(([t, v]) => ({ t, v })) });
  it('interpoliert linear (Lautstärke) und exponentiell (Filter), konstant außerhalb', () => {
    const v = lane('volume', [[0, 0], [10, 1]]);
    expect(laneValueAt(v, -5)).toBe(0); expect(laneValueAt(v, 5)).toBeCloseTo(0.5); expect(laneValueAt(v, 99)).toBe(1);
    const f = lane('filter', [[0, 100], [10, 10000]]);
    expect(laneValueAt(f, 5)).toBeCloseTo(1000, 3); // geometrische Mitte
  });
});

describe('Smart Beat Evolution', () => {
  it('Variation bewahrt Downbeat-Kick und Backbeat-Snare und ist seed-deterministisch', () => {
    const p = proj('trap', 11);
    const kick = p.tracks.find((t) => t.voice === 'kick')!, snare = p.tracks.find((t) => t.voice === 'snare')!;
    const kv = variation(kick, tile(kick.steps, 64), mulberry32(1), 1, 0, 'minor');
    for (let i = 0; i < 64; i += 16) expect(kv[i].on).toBe(kick.steps[0].on);
    const sv = variation(snare, tile(snare.steps, 64), mulberry32(1), 1, 0, 'minor');
    for (let i = 0; i < 64; i++) if (snare.steps[i % 16].on) expect(sv[i].on).toBe(true);
    expect(variation(kick, tile(kick.steps, 64), mulberry32(1), 1, 0, 'minor')).toEqual(kv);
    expect(variation(kick, tile(kick.steps, 64), mulberry32(2), 1, 0, 'minor')).not.toEqual(kv);
  });
  it('Melodie-Variation bleibt in der Tonart und ändert erste Note je Takt nicht', () => {
    const p = proj('trap', 4);
    const mel = p.tracks.find((t) => t.kind === 'melody')!;
    const out = variation(mel, tile(mel.steps, 64), mulberry32(9), 1, p.key.root, p.key.scale);
    const base = tile(mel.steps, 64);
    for (let i = 0; i < 64; i += 16) expect(out[i].note).toBe(base[i].note);
    let changed = 0;
    out.forEach((s, i) => { if (s.on && s.note !== base[i].note) changed++; });
    expect(changed).toBeGreaterThan(0);
  });
  it('Fill verändert nur den letzten Takt und baut Snare-Wirbel auf', () => {
    const p = proj('trap', 7);
    const sn = p.tracks.find((t) => t.voice === 'snare')!;
    const base = tile(sn.steps, 32);
    const f = fillBar(sn, base, 16, mulberry32(1), 0.9);
    expect(f.slice(0, 16)).toEqual(base.slice(0, 16));
    expect(f.slice(16).filter((s) => s.on).length).toBeGreaterThan(base.slice(16).filter((s) => s.on).length);
    const kick = p.tracks.find((t) => t.voice === 'kick')!;
    const kf = fillBar(kick, tile(kick.steps, 16), 0, mulberry32(1), 0.5);
    expect(kf[14].on || kf[15].on).toBe(false);
  });
  it('Build-up: Snare wird Takt für Takt dichter', () => {
    const p = proj('house', 2);
    const arr = buildArrangement(p, 'edm', 2);
    const bu = arr.find((s) => s.kind === 'buildup')!;
    const sn = p.tracks.find((t) => t.voice === 'snare' || t.voice === 'clap')!;
    const pat = bu.patterns[sn.id];
    const dens = [0, 1, 2, 3].map((b) => pat.slice(b * 16, b * 16 + 16).filter((s) => s.on).length);
    expect(dens[3]).toBeGreaterThan(dens[0]);
    expect(dens[1]).toBeGreaterThanOrEqual(dens[0]);
  });
  it('gesperrte Spuren bekommen keine Varianten (Evolution & Arrangement)', () => {
    const p0 = proj('trap', 3);
    const hat = p0.tracks.find((t) => t.voice === 'hatC')!;
    const p = { ...p0, tracks: p0.tracks.map((t) => (t.id === hat.id ? { ...t, locked: true } : t)) };
    const arr = buildArrangement(p, 'standard', 1);
    for (const s of arr) expect(s.patterns[hat.id]).toBeUndefined();
    const r = evolveSection({ ...p, arrangement: arr }, arr[1].id, 5, 0.8)!;
    expect(r.skipped).toContain(hat.name);
    expect(r.section.patterns[hat.id]).toBeUndefined();
    expect(Object.keys(r.section.patterns).length).toBeGreaterThan(0);
    // gesperrte Spur spielt trotzdem ihr Original
    const { events } = collectEvents({ ...p, arrangement: arr }, { song: true, trackIds: [hat.id] });
    expect(events.length).toBeGreaterThan(0);
  });
  it('Rollen werden korrekt erkannt', () => {
    const r = rolesOf(proj().tracks);
    expect(r.kick.length).toBe(1);
    expect(r.bass.length).toBeGreaterThan(0);
    expect(r.hats.length).toBeGreaterThan(0);
  });
  it('KI-Aktionen arrange/evolve: validiert, undo-fähig (reine Funktion), Locks respektiert', () => {
    const p = proj('trap', 8);
    const s = sanitizeActions([{ type: 'arrange', template: 'edm' }, { type: 'arrange', template: 'böse' }, { type: 'evolve', sectionId: 's2', amount: 9 }, { type: 'evolve', amount: 0.3 }]);
    expect(s.actions.length).toBe(4);
    const a = applyActions(p, s.actions.slice(0, 1));
    expect(a.project.arrangement.length).toBeGreaterThan(3);
    const b = applyActions(a.project, [{ type: 'evolve', sectionId: a.project.arrangement[1].id, amount: 0.7 }]);
    expect(b.project.arrangement[1].patterns).not.toEqual(a.project.arrangement[1].patterns);
    expect(p.arrangement).toEqual([]); // Eingabe unverändert
  });
});

describe('MIDI-Export', () => {
  it('Round-Trip: Tempo, Spuren, Notenanzahl und Drum-Kanal stimmen', () => {
    const p = proj('trap', 5);
    const bytes = exportMidi(p, { song: false, bars: 2 });
    const m = readSmf(bytes);
    expect(m.ppq).toBe(480);
    expect(m.bpm).toBe(Math.round(p.bpm));
    expect(m.tracks.length).toBe(p.tracks.length + 1);
    const { events } = collectEvents(p, { song: false, bars: 2 });
    for (const [i, t] of p.tracks.entries()) {
      const trk = m.tracks[i + 1];
      expect(trk.name).toBe(t.name);
      expect(trk.notes.length).toBe(events.filter((e) => e.trackId === t.id).length);
      if (t.kind === 'drum') expect(trk.notes.every((n) => n.channel === 9)).toBe(true);
    }
    const kick = m.tracks[1 + p.tracks.findIndex((t) => t.voice === 'kick')];
    expect(kick.notes.every((n) => n.note === 36)).toBe(true);
    expect(kick.notes[0].tick % 120 === 0 || Math.abs((kick.notes[0].tick % 120) - 0) < 60).toBe(true);
  });
  it('Song-Export und Drum-Only-Export', () => {
    const p = withSong(proj('house', 2), 'short');
    const all = readSmf(exportMidi(p, { song: true }));
    const maxTick = Math.max(...all.tracks.flatMap((t) => t.notes.map((n) => n.tick)));
    expect(maxTick).toBeLessThan(songSteps(p) * 120 + 120);
    expect(maxTick).toBeGreaterThan((songSteps(p) - 16) * 120);
    const drums = p.tracks.filter((t) => t.kind === 'drum').map((t) => t.id);
    const d = readSmf(exportMidi(p, { song: true, trackIds: drums }));
    expect(d.tracks.length).toBe(drums.length + 1);
  });
  it('Chord-Extras werden als gleichzeitige Noten geschrieben', () => {
    const p = proj('trap', 6);
    const mel = p.tracks.find((t) => t.kind === 'melody')!;
    const q: Project = { ...p, tracks: p.tracks.map((t) => (t.id === mel.id ? { ...t, steps: t.steps.map((s) => (s.on ? { ...s, extra: [4, 7] } : s)) } : t)) };
    const base = collectEvents(p, { song: false, bars: 1 }).events.filter((e) => e.trackId === mel.id).length;
    const m = readSmf(exportMidi(q, { song: false, bars: 1 }));
    expect(m.tracks[1 + p.tracks.indexOf(mel)].notes.length).toBe(base * 3);
  });
});

describe('ZIP', () => {
  it('CRC-32 Referenzwert', () => { expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926); });
  it('Struktur: Einträge, Namen, Größen, CRC nachlesbar', () => {
    const files = [{ name: 'a.wav', data: Uint8Array.from([1, 2, 3, 4]) }, { name: 'dir/b ü.mid', data: new TextEncoder().encode('hallo') }];
    const z = zipStore(files);
    const dv = new DataView(z.buffer);
    expect(dv.getUint32(z.length - 22, true)).toBe(0x06054b50);
    expect(dv.getUint16(z.length - 22 + 10, true)).toBe(2);
    const cdOff = dv.getUint32(z.length - 22 + 16, true);
    expect(dv.getUint32(cdOff, true)).toBe(0x02014b50);
    expect(dv.getUint32(cdOff + 16, true)).toBe(crc32(files[0].data));
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
  });
});

describe('Mix-Analyse', () => {
  const sr = 44100;
  it('Lautheit: 1-kHz-Sinus beidseitig −20 dBFS ≈ −20 LUFS; Gating ignoriert Stille', () => {
    const s = sine(1000, 0.1, sr, 6);
    expect(integratedLufs([s, s], sr)!).toBeCloseTo(-20, 0);
    const quiet = new Float32Array(sr * 6);
    expect(integratedLufs([quiet, quiet], sr)).toBeNull();
    const mixed = new Float32Array(sr * 12); mixed.set(s, 0);
    expect(integratedLufs([mixed, mixed], sr)!).toBeCloseTo(-20, 0); // relatives Gate verwirft die Stille
  });
  it('Lautheit: nur ein Kanal ist 3 dB leiser als beide', () => {
    const s = sine(1000, 0.1, sr, 6);
    const both = integratedLufs([s, s], sr)!, one = integratedLufs([s, new Float32Array(s.length)], sr)!;
    expect(both - one).toBeCloseTo(3.01, 1);
  });
  it('Bandenergie: Sinus landet im richtigen Band mit korrektem Pegel', () => {
    const b = bandEnergy([sine(1000, 0.5, sr, 2)], sr);
    expect(b.mid).toBeCloseTo(10 * Math.log10(0.125), 0);
    expect(b.mid).toBeGreaterThan(b.bass + 40);
    const lo = bandEnergy([sine(80, 0.5, sr, 2)], sr);
    expect(lo.bass).toBeGreaterThan(lo.mid + 40);
  });
  it('measure: Peak, RMS, Clipping, Korrelation', () => {
    const s = sine(440, 1, sr, 1);
    const m = measure([s, s], sr);
    expect(m.peakDb).toBeCloseTo(0, 1); expect(m.rmsDb).toBeCloseTo(-3.01, 1); expect(m.clipped).toBeGreaterThan(0); expect(m.correlation).toBeCloseTo(1, 3);
    const inv = Float32Array.from(s, (v) => -v);
    expect(measure([s, inv], sr).correlation).toBeCloseTo(-1, 3);
  });
  const base = (p: Project, over: Partial<MixMeasurement['mix']> = {}, tr: Record<string, Partial<MixMeasurement['mix']>> = {}): MixMeasurement => {
    const bands = { sub: -40, bass: -40, lowmid: -40, mid: -40, highmid: -40, high: -40 };
    const st = { peakDb: -6, rmsDb: -20, crestDb: 14, lufs: -14, clipped: 0, correlation: 0.8, bands };
    return { mix: { ...st, ...over }, tracks: Object.fromEntries(p.tracks.map((t) => [t.id, { ...st, ...(tr[t.id] ?? {}) }])) };
  };
  it('Regeln: Clipping → Master runter; zu leise → Master rauf; jeder Vorschlag nennt Messwerte', () => {
    const p = proj();
    const clip = adviseMix(p, base(p, { peakDb: 0.3, clipped: 12 }));
    const s = clip.find((x) => x.id === 'master-peak')!;
    expect(s.patch.kind === 'master' && s.patch.masterVolume < p.masterVolume).toBe(true);
    expect(s.reason).toMatch(/dBFS/);
    const quiet = adviseMix({ ...p, masterVolume: 0.5 }, base(p, { lufs: -22 }));
    const q = quiet.find((x) => x.id === 'master-loudness')!;
    expect(q.patch.kind === 'master' && q.patch.masterVolume > 0.5).toBe(true);
    expect(adviseMix(p, base(p)).find((x) => x.id.startsWith('master'))).toBeUndefined();
  });
  it('Regeln: Kick/Bass-Konflikt → Sidechain; Matsch → Hochpass; Pegel-Ausreißer → Fader', () => {
    const p = proj('trap', 3);
    const kick = p.tracks.find((t) => t.voice === 'kick')!, bass = p.tracks.find((t) => t.kind === 'bass')!, mel = p.tracks.find((t) => t.kind === 'melody')!;
    const lowB = { sub: -20, bass: -20, lowmid: -50, mid: -50, highmid: -50, high: -50 };
    const m = base(p, {}, { [kick.id]: { bands: lowB, rmsDb: -18 }, [bass.id]: { bands: { ...lowB, bass: -24 } }, [mel.id]: { bands: { ...lowB, bass: -22 }, rmsDb: -8 } });
    const adv = adviseMix(p, m);
    const sc = adv.find((x) => x.id === 'kick-bass')!;
    expect(sc.patch.kind === 'mixer' && sc.patch.mixer.sidechain).toBe(0.5);
    expect(adv.find((x) => x.id === `hp-${mel.id}`)).toBeDefined();
    expect(adv.find((x) => x.id === `hp-${kick.id}`)).toBeUndefined();
    const lv = adv.find((x) => x.id === `lvl-${mel.id}`)!;
    expect(lv.patch.kind === 'volume' && lv.patch.volume < mel.volume).toBe(true);
  });
  it('applySuggestions: auswählbar, Locks respektiert, Eingabe unverändert', () => {
    const p0 = proj('trap', 3);
    const bass = p0.tracks.find((t) => t.kind === 'bass')!;
    const p = { ...p0, tracks: p0.tracks.map((t) => (t.id === bass.id ? { ...t, locked: true } : t)) };
    const list = [
      { id: 'a', area: 'master' as const, title: '', reason: '', patch: { kind: 'master' as const, masterVolume: 0.5 } },
      { id: 'b', area: 'frequency' as const, title: '', reason: '', patch: { kind: 'mixer' as const, trackId: bass.id, mixer: { sidechain: 0.5 } } },
    ];
    const q = applySuggestions(p, list);
    expect(q.masterVolume).toBe(0.5);
    expect(q.tracks.find((t) => t.id === bass.id)!.mixer.sidechain).toBe(0);
    expect(p.masterVolume).not.toBe(0.5);
    expect(applySuggestions(p, [list[0]]).masterVolume).toBe(0.5);
    expect(applySuggestions(p, []).masterVolume).toBe(p.masterVolume);
  });
});

describe('Backup', () => {
  it('Round-Trip mit Samples; ungültige IDs werden verworfen', () => {
    const p0 = proj();
    const p: Project = { ...p0, tracks: [...p0.tracks, { ...p0.tracks[0], id: 'smp1', kind: 'sample', voice: 'sample', sampleId: 'abc-1' }] };
    const wav = Uint8Array.from({ length: 70000 }, (_, i) => i % 251);
    const meta = { id: 'abc-1', name: 'x', duration: 1 } as never;
    const txt = makeBackup(p, [{ meta, wav }, { meta: { id: 'unused' } as never, wav }]);
    const r = readBackup(txt);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.samples.length).toBe(1); expect(r.samples[0].wav).toEqual(wav); expect(r.project.tracks.length).toBe(p.tracks.length); }
    const bad = JSON.parse(txt); bad.samples[0].meta.id = '../x';
    const r2 = readBackup(JSON.stringify(bad));
    expect(r2.ok && r2.samples.length).toBe(0);
    expect(readBackup('{kaputt').ok).toBe(false);
    expect(readBackup(JSON.stringify(p)).ok).toBe(true); // reines Projekt-JSON
  });
});
