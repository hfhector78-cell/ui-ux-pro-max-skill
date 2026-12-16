/// <reference lib="webworker" />
import { pitchShift, timeStretch } from '../core/dsp';
import { detectBpm, detectKey, detectTransients } from '../core/sampleAnalysis';

export type DspRequest =
  | { id: number; op: 'analyze'; channels: Float32Array[]; sr: number }
  | { id: number; op: 'stretch'; channels: Float32Array[]; factor: number }
  | { id: number; op: 'pitch'; channels: Float32Array[]; semitones: number };

self.onmessage = (e: MessageEvent<DspRequest>) => {
  const m = e.data;
  if (m.op === 'analyze') {
    // Nur die ersten 60 s analysieren (Laufzeit)
    const ch = m.channels.map((c) => c.subarray(0, Math.min(c.length, m.sr * 60)));
    self.postMessage({ id: m.id, result: { bpm: detectBpm(ch, m.sr), key: detectKey(ch, m.sr), transients: detectTransients(ch, m.sr) } });
  } else {
    const out = m.op === 'stretch' ? timeStretch(m.channels, m.factor) : pitchShift(m.channels, m.semitones);
    self.postMessage({ id: m.id, result: out }, out.map((c) => c.buffer));
  }
};
