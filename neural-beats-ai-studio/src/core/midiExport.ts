import { collectEvents } from './arrangement';
import type { Project, Voice } from './types';

const PPQ = 480;
/** General-MIDI-Drumbelegung (Kanal 10). */
export const GM_DRUM: Partial<Record<Voice, number>> = { kick: 36, snare: 38, clap: 39, hatC: 42, hatO: 46, perc: 37 };

const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number): number[] => [(n >> 8) & 255, n & 255];
const text = (s: string): number[] => Array.from(new TextEncoder().encode(s.slice(0, 60)));
const chunk = (id: string, body: number[]): number[] => [...Array.from(id, (c) => c.charCodeAt(0)), ...u32(body.length), ...body];

export interface MidiExportOptions { song: boolean; bars?: number; /** nur diese Spuren (z. B. Drum-Pattern-Export) */ trackIds?: string[] }

/**
 * Standard MIDI File (Typ 1). Nutzt dieselbe Ereignisquelle wie der Audio-Render (inkl. Swing, Microtiming,
 * Ratchets, Akkorde, deterministischer Probability) – die Datei entspricht also dem, was zu hören ist.
 */
export function exportMidi(p: Project, o: MidiExportOptions): Uint8Array {
  const { events } = collectEvents(p, o);
  const secToTick = (s: number) => Math.max(0, Math.round((s * p.bpm / 60) * PPQ));
  const tempo = Math.round(60_000_000 / p.bpm);
  const tracks: number[][] = [];
  tracks.push([
    0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255,
    0, 0xff, 0x58, 4, 4, 2, 24, 8,
    0, 0xff, 0x03, ...[text(p.name).length, ...text(p.name)],
    0, 0xff, 0x2f, 0,
  ]);
  let melodic = 0;
  for (const t of p.tracks) {
    if (o.trackIds && !o.trackIds.includes(t.id)) continue;
    const mine = events.filter((e) => e.trackId === t.id);
    const drum = t.kind === 'drum';
    const ch = drum ? 9 : melodic++ % 9; // Kanal 10 = Drums, Rest Kanal 1–9
    type Ev = { tick: number; on: boolean; note: number; vel: number };
    const evs: Ev[] = [];
    const notes: { on: number; dur: number; note: number; vel: number }[] = mine.map((e) => ({
      on: secToTick(e.time),
      dur: drum ? 60 : Math.max(30, secToTick(e.dur) || 30),
      note: Math.max(0, Math.min(127, Math.round(drum ? (GM_DRUM[t.voice] ?? 36) : e.note))),
      vel: Math.max(1, Math.min(127, Math.round(e.vel * 127))),
    }));
    // Gleiche Tonhöhe darf sich nicht überlappen (Ratchets): Note-Off spätestens beim nächsten Note-On derselben Note
    const byNote = new Map<number, typeof notes>();
    for (const n of notes) byNote.set(n.note, [...(byNote.get(n.note) ?? []), n]);
    for (const list of byNote.values()) {
      list.sort((x, y) => x.on - y.on);
      list.forEach((n, i) => { const nx = list[i + 1]; if (nx) n.dur = Math.max(1, Math.min(n.dur, nx.on - n.on)); });
    }
    for (const n of notes) { evs.push({ tick: n.on, on: true, note: n.note, vel: n.vel }); evs.push({ tick: n.on + n.dur, on: false, note: n.note, vel: 0 }); }
    // Note-Off vor Note-On auf demselben Tick
    evs.sort((a, b) => a.tick - b.tick || Number(a.on) - Number(b.on));
    const body: number[] = [0, 0xff, 0x03, text(t.name).length, ...text(t.name)];
    let last = 0;
    for (const e of evs) {
      body.push(...vlq(e.tick - last), (e.on ? 0x90 : 0x80) | ch, e.note, e.vel);
      last = e.tick;
    }
    body.push(0, 0xff, 0x2f, 0);
    tracks.push(body);
  }
  const bytes = [...chunk('MThd', [...u16(1), ...u16(tracks.length), ...u16(PPQ)]), ...tracks.flatMap((t) => chunk('MTrk', t))];
  return Uint8Array.from(bytes);
}

export interface ParsedMidi { ppq: number; bpm: number; tracks: { name: string; notes: { tick: number; note: number; vel: number; channel: number; dur: number }[] }[] }

/** Minimaler SMF-Leser (Typ 0/1) – für Round-Trip-Tests und späteren Import. */
export function readSmf(d: Uint8Array): ParsedMidi {
  let i = 0;
  const str = (n: number) => String.fromCharCode(...d.slice(i, (i += n)));
  const r32 = () => ((d[i++] << 24) | (d[i++] << 16) | (d[i++] << 8) | d[i++]) >>> 0;
  const r16 = () => (d[i++] << 8) | d[i++];
  if (str(4) !== 'MThd') throw new Error('Kein MIDI');
  r32(); r16();
  const n = r16(); const ppq = r16();
  let bpm = 120;
  const tracks: ParsedMidi['tracks'] = [];
  for (let k = 0; k < n; k++) {
    if (str(4) !== 'MTrk') throw new Error('Kein MTrk');
    const len = r32(); const end = i + len;
    let tick = 0, run = 0; let name = '';
    const open = new Map<string, { tick: number; vel: number }>();
    const notes: ParsedMidi['tracks'][number]['notes'] = [];
    while (i < end) {
      let v = 0, b: number;
      do { b = d[i++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80);
      tick += v;
      let st = d[i];
      if (st === 0xff) {
        i++; const type = d[i++]; let l = 0; do { b = d[i++]; l = (l << 7) | (b & 0x7f); } while (b & 0x80);
        if (type === 0x03) name = new TextDecoder().decode(d.slice(i, i + l));
        if (type === 0x51) bpm = Math.round(60_000_000 / ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]));
        i += l; continue;
      }
      if (st & 0x80) { run = st; i++; } else st = run;
      const hi = run & 0xf0, ch = run & 0x0f;
      const a = d[i++]; const c = hi === 0xc0 || hi === 0xd0 ? 0 : d[i++];
      if (hi === 0x90 && c > 0) open.set(`${ch}:${a}`, { tick, vel: c });
      else if (hi === 0x80 || (hi === 0x90 && c === 0)) {
        const o = open.get(`${ch}:${a}`);
        if (o) { notes.push({ tick: o.tick, note: a, vel: o.vel, channel: ch, dur: tick - o.tick }); open.delete(`${ch}:${a}`); }
      }
    }
    tracks.push({ name, notes: notes.sort((x, y) => x.tick - y.tick) });
  }
  return { ppq, bpm, tracks };
}
