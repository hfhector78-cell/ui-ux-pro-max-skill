import { useCallback, useEffect, useState } from 'react';
import { encodeWav } from '../audio/wav';
import { fromChannels, sampleBuffers, toChannels, type SampleMeta } from '../audio/samples';
import { allSamples, deleteSample, putSample } from '../core/storage';
import type { Channels } from '../core/dsp';
import { analyzeSample } from './dspClient';

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_SECONDS = 300;
const uid = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

async function decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes);
}

/** Sample-Bibliothek (IndexedDB) + Laufzeitpuffer. Es werden nur vom Nutzer importierte oder im Studio erzeugte Sounds verwaltet. */
export function useSampleLibrary() {
  const [list, setList] = useState<SampleMeta[]>([]);

  const reload = useCallback(async (): Promise<void> => {
    {
      const rows = await allSamples();
      const metas: SampleMeta[] = [];
      for (const r of rows) {
        try {
          const buffer = await decode(r.wav.slice().buffer as ArrayBuffer);
          sampleBuffers.set(r.meta.id, { buffer, meta: r.meta });
          metas.push(r.meta);
        } catch { /* beschädigtes Sample überspringen */ }
      }
      setList(metas.sort((a, b) => b.createdAt - a.createdAt));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const store = useCallback(async (meta: SampleMeta, ch: Channels): Promise<SampleMeta> => {
    const buffer = fromChannels(ch, meta.sampleRate);
    const m = { ...meta, duration: buffer.duration, channels: ch.length };
    sampleBuffers.set(m.id, { buffer, meta: m });
    await putSample({ meta: m, wav: encodeWav({ numberOfChannels: ch.length, sampleRate: m.sampleRate, length: ch[0].length, getChannelData: (i) => ch[i] }) });
    setList((l) => [m, ...l.filter((x) => x.id !== m.id)]);
    return m;
  }, []);

  /** Neues Sample aus PCM-Daten (Import, Chop, Bounce, Kopie) inkl. Analyse im Worker. */
  const addChannels = useCallback(async (name: string, ch: Channels, sampleRate: number, analyze = true): Promise<SampleMeta> => {
    const base: SampleMeta = { id: uid(), name, fav: false, duration: ch[0].length / sampleRate, sampleRate, channels: ch.length, createdAt: Date.now(), loopStart: 0, loopEnd: ch[0].length / sampleRate };
    let meta = base;
    if (analyze && base.duration >= 0.2) {
      const a = await analyzeSample(ch, sampleRate);
      meta = { ...base, bpm: a.bpm ? +a.bpm.bpm.toFixed(1) : undefined, bpmConfidence: a.bpm?.confidence, key: a.key ?? undefined };
    }
    return store(meta, ch);
  }, [store]);

  const importFile = useCallback(async (file: File): Promise<SampleMeta> => {
    if (!/\.(wav|mp3)$/i.test(file.name) && !/audio\/(wav|x-wav|mpeg|mp3)/.test(file.type)) throw new Error('Nur WAV- und MP3-Dateien');
    if (file.size > MAX_BYTES) throw new Error('Datei zu groß (max. 30 MB)');
    const buf = await decode(await file.arrayBuffer());
    if (buf.duration > MAX_SECONDS) throw new Error('Sample zu lang (max. 5 Minuten)');
    return addChannels(file.name.replace(/\.[^.]+$/, '').slice(0, 60), toChannels(buf), buf.sampleRate);
  }, [addChannels]);

  const replaceAudio = useCallback(async (id: string, ch: Channels): Promise<void> => {
    const cur = sampleBuffers.get(id)?.meta;
    if (!cur) return;
    const duration = ch[0].length / cur.sampleRate;
    await store({ ...cur, loopStart: 0, loopEnd: duration, bpm: undefined, key: undefined, bpmConfidence: undefined }, ch);
  }, [store]);

  const patchMeta = useCallback(async (id: string, patch: Partial<SampleMeta>): Promise<void> => {
    const cur = sampleBuffers.get(id);
    if (!cur) return;
    await store({ ...cur.meta, ...patch }, toChannels(cur.buffer));
  }, [store]);

  const remove = useCallback(async (id: string) => {
    sampleBuffers.delete(id);
    await deleteSample(id);
    setList((l) => l.filter((x) => x.id !== id));
  }, []);

  return { list, reload, importFile, addChannels, replaceAudio, patchMeta, remove };
}
export type SampleLibrary = ReturnType<typeof useSampleLibrary>;
