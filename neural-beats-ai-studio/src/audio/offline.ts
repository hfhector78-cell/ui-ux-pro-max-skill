import { collectEvents } from '../core/arrangement';
import { stepDuration } from '../core/sequencer';
import type { Project } from '../core/types';
import { AudioGraph } from './graph';

export interface RenderOptions {
  /** true = Arrangement (Song), false = `bars` Takte Loop */
  song?: boolean;
  bars?: number;
  sampleRate?: number;
  /** Ausklang in s (Release/Delay/Reverb) */
  tail?: number;
  /** nur diese Spuren (Stems/Drum-Export): alle anderen werden stumm geschaltet – Sidechain-Ducking und Sends bleiben dadurch erhalten */
  only?: string[];
}

/** Rendert schneller als Echtzeit (OfflineAudioContext). Gleiche Ereignisquelle und gleicher Graph wie die Wiedergabe. */
export async function renderProject(project: Project, o: RenderOptions | number = {}, legacySr = 44100, legacyTail = 1.5): Promise<AudioBuffer> {
  const opt: RenderOptions = typeof o === 'number' ? { bars: o, sampleRate: legacySr, tail: legacyTail } : o;
  const sampleRate = opt.sampleRate ?? 44100;
  const tail = opt.tail ?? 1.5;
  let p = project;
  if (opt.only) {
    const keep = new Set(opt.only);
    p = { ...project, tracks: project.tracks.map((t) => ({ ...t, solo: false, mute: keep.has(t.id) ? t.mute : true })) };
  }
  const { events, steps } = collectEvents(p, { song: !!opt.song, bars: opt.bars });
  const sd = stepDuration(p.bpm);
  const ctx = new OfflineAudioContext(2, Math.ceil((steps * sd + tail) * sampleRate), sampleRate);
  const g = new AudioGraph(ctx);
  g.sync(p);
  if (opt.song) for (let s = 0; s < steps; s++) g.scheduleAutomation(p, s, s * sd);
  const byId = new Map(p.tracks.map((t) => [t.id, t]));
  for (const ev of events) {
    const t = byId.get(ev.trackId);
    if (t) g.trigger(t, ev);
  }
  return ctx.startRendering();
}

/** Nahtloser Loop: der Ausklang wird auf den Anfang gemischt und abgeschnitten (Länge = exakt `bars` Takte). */
export async function renderLoop(project: Project, bars: number, sampleRate = 44100, only?: string[]): Promise<Float32Array[]> {
  const buf = await renderProject(project, { bars, sampleRate, tail: 2, only });
  const len = Math.round(bars * 16 * stepDuration(project.bpm) * sampleRate);
  return foldTail(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), len);
}

export function foldTail(ch: Float32Array[], len: number): Float32Array[] {
  return ch.map((src) => {
    const out = new Float32Array(len);
    for (let i = 0; i < src.length; i++) out[i % len] += src[i];
    return out;
  });
}
