import type { Track } from '../core/types';
import type { TriggerEvent } from '../core/sequencer';
import { playVoice } from './voices';

/** Linear bis 0.8, darüber sanfte tanh-Sättigung → Ausgang überschreitet nie ±0.98. */
function ceilingCurve(): Float32Array {
  const c = new Float32Array(2048);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  }
  return c;
}

interface Channel { gain: GainNode; pan: StereoPannerNode }

/** Mixer-Graph: Spur → Gain → Pan → Master → Limiter → Ausgang. Funktioniert für Echtzeit- und Offline-Kontext. */
export class AudioGraph {
  readonly master: GainNode;
  readonly analyser: AnalyserNode;
  private limiter: DynamicsCompressorNode;
  private ceiling: WaveShaperNode;
  private out: GainNode;
  private channels = new Map<string, Channel>();
  private disposed = false;

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    // Bus-Kompressor (Glue) + Soft-Clip-Ceiling. Kein echter Look-ahead-Limiter (siehe ARCHITECTURE.md).
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 4;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.1;
    this.ceiling = ctx.createWaveShaper();
    this.ceiling.curve = ceilingCurve() as Float32Array<ArrayBuffer>;
    this.out = ctx.createGain();
    this.out.gain.value = 0.7; // Kompressor-Auto-Makeup in Chrome hebt den Pegel an
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.master.connect(this.limiter);
    this.limiter.connect(this.out);
    this.out.connect(this.ceiling);
    this.ceiling.connect(this.analyser);
    this.ceiling.connect(ctx.destination);
  }

  sync(tracks: Track[], masterVolume: number): void {
    const now = this.ctx.currentTime;
    const anySolo = tracks.some((t) => t.solo);
    this.master.gain.setTargetAtTime(masterVolume * 0.6, now, 0.01);
    for (const t of tracks) {
      let ch = this.channels.get(t.id);
      if (!ch) {
        const gain = this.ctx.createGain();
        const pan = this.ctx.createStereoPanner();
        gain.connect(pan);
        pan.connect(this.master);
        ch = { gain, pan };
        this.channels.set(t.id, ch);
      }
      const audible = anySolo ? t.solo : !t.mute;
      ch.gain.gain.setTargetAtTime(audible ? t.volume : 0, now, 0.01);
      ch.pan.pan.setTargetAtTime(t.pan, now, 0.01);
    }
  }

  trigger(track: Track, ev: TriggerEvent): void {
    const ch = this.channels.get(track.id);
    if (!ch || this.disposed) return;
    playVoice(this.ctx, ch.gain, track, Math.max(ev.time, this.ctx.currentTime), ev.vel, ev.note, ev.dur);
  }

  /** Blendet kurz aus und trennt alles ab (Stop ohne Klicks; noch geplante Noten verstummen). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0, now, 0.01);
    setTimeout(() => {
      this.ceiling.disconnect();
      this.master.disconnect();
    }, 120);
  }
}
