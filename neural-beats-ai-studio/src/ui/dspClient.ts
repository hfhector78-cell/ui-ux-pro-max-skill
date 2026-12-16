import { pitchShift, timeStretch, type Channels } from '../core/dsp';
import { detectBpm, detectKey, detectTransients, type BpmResult, type KeyResult } from '../core/sampleAnalysis';
import type { DspRequest } from './dsp.worker';

export interface Analysis { bpm: BpmResult | null; key: KeyResult | null; transients: number[] }

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (v: unknown) => void>();

function getWorker(): Worker | null {
  if (worker || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./dsp.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { pending.get(e.data.id)?.(e.data.result); pending.delete(e.data.id); };
    worker.onerror = () => { worker = null; };
  } catch { worker = null; }
  return worker;
}

type Distributive<T> = T extends unknown ? Omit<T, 'id'> : never;
function call<T>(req: Distributive<DspRequest>, fallback: () => T): Promise<T> {
  const w = getWorker();
  if (!w) return Promise.resolve(fallback());
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve as (v: unknown) => void);
    w.postMessage({ ...req, id });
  });
}

/** Rechenintensive DSP im Web Worker (Fallback: Hauptthread). Eingabe wird kopiert, Original bleibt unverändert. */
export const analyzeSample = (ch: Channels, sr: number): Promise<Analysis> =>
  call({ op: 'analyze', channels: ch.map((c) => c.slice()), sr }, () => ({ bpm: detectBpm(ch, sr), key: detectKey(ch, sr), transients: detectTransients(ch, sr) }));
export const stretchSample = (ch: Channels, factor: number): Promise<Channels> =>
  call({ op: 'stretch', channels: ch.map((c) => c.slice()), factor }, () => timeStretch(ch, factor));
export const pitchSample = (ch: Channels, semitones: number): Promise<Channels> =>
  call({ op: 'pitch', channels: ch.map((c) => c.slice()), semitones }, () => pitchShift(ch, semitones));
