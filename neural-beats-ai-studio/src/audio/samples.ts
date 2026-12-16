/** Laufzeit-Speicher der Sample-Bibliothek (AudioBuffer sind kontextunabhängig → Echtzeit und Offline-Render nutzen dieselben Puffer). */
export interface SampleMeta {
  id: string;
  name: string;
  fav: boolean;
  duration: number;
  sampleRate: number;
  channels: number;
  createdAt: number;
  bpm?: number;
  bpmConfidence?: number;
  key?: { root: number; mode: 'major' | 'minor'; correlation: number; confidence: number };
  /** Loop-Punkte in Sekunden */
  loopStart: number;
  loopEnd: number;
}
export interface LoadedSample { buffer: AudioBuffer; meta: SampleMeta }

export const sampleBuffers = new Map<string, LoadedSample>();

export const toChannels = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c).slice());

export function fromChannels(ch: Float32Array[], sampleRate: number): AudioBuffer {
  const b = new AudioBuffer({ length: Math.max(1, ch[0].length), numberOfChannels: ch.length, sampleRate });
  ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return b;
}
