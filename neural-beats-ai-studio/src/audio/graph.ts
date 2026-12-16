import type { Fx, Mixer, Project, Track } from '../core/types';
import type { TriggerEvent } from '../core/sequencer';
import { laneValueAt } from '../core/automation';
import { driveCurve, playVoice } from './voices';

interface Seg { input: AudioNode; output: AudioNode }

interface Channel {
  input: GainNode;
  eq: Seg;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filter: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  dist: WaveShaperNode;
  limiter: DynamicsCompressorNode;
  chorus: Seg & { wet: GainNode; dry: GainNode };
  width: Seg & { gains: GainNode[] };
  pan: StereoPannerNode;
  fader: GainNode;
  /** Automations-Gain (Lautstärke-Lane), getrennt vom Fader, damit sync() ihn nicht überschreibt */
  auto: GainNode;
  duck: GainNode;
  analyser: AnalyserNode;
  sendRev: GainNode;
  sendDel: GainNode;
  sig: string;
  distKey: number;
}

export interface Levels { peak: number; rms: number }
export interface MasterStats { peakL: number; peakR: number; rmsL: number; rmsR: number; correlation: number }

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

/** Deterministischer Stereo-Hall (exponentiell abklingendes Rauschen) – kein echter Raumscan, aber reproduzierbar. */
function makeImpulse(ctx: BaseAudioContext, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * decay);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let s = 7919 + c * 104729;
    for (let i = 0; i < len; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      d[i] = ((s / 2147483648) - 1) * Math.pow(1 - i / len, 3.2);
    }
  }
  return b;
}

const DIV: Record<Fx['delay']['division'], number> = { '4n': 1, '8n': 0.5, '8nd': 0.75, '16n': 0.25 };
const db = (v: number) => Math.pow(10, v / 20);

/** Mixer-Graph: Kanalzug (Gain → EQ → Filter → Kompressor → Distortion → Limiter → Chorus → Width → Pan → Fader → Sidechain-Duck) → Master (+ Reverb-/Delay-Return) → Bus-Kompressor → Soft-Clip. */
export class AudioGraph {
  readonly master: GainNode;
  readonly analyser: AnalyserNode;
  private limiter: DynamicsCompressorNode;
  private masterAuto: GainNode;
  private ceiling: WaveShaperNode;
  private out: GainNode;
  private channels = new Map<string, Channel>();
  private mixers = new Map<string, Mixer>();
  private disposed = false;
  private reverbIn: GainNode; private convolver: ConvolverNode; private reverbRet: GainNode; private reverbDecay = 0;
  private delayIn: GainNode; private delay: DelayNode; private delayFb: GainNode; private delayRet: GainNode;
  private anL: AnalyserNode; private anR: AnalyserNode;
  private tdL = new Float32Array(2048); private tdR = new Float32Array(2048);

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8; this.limiter.knee.value = 6; this.limiter.ratio.value = 4;
    this.limiter.attack.value = 0.003; this.limiter.release.value = 0.1;
    this.ceiling = ctx.createWaveShaper();
    this.ceiling.curve = ceilingCurve() as Float32Array<ArrayBuffer>;
    this.out = ctx.createGain();
    this.out.gain.value = 0.7; // Kompressor-Auto-Makeup in Chrome hebt den Pegel an
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.masterAuto = ctx.createGain();
    this.master.connect(this.masterAuto);
    this.masterAuto.connect(this.limiter);
    this.limiter.connect(this.out);
    this.out.connect(this.ceiling);
    this.ceiling.connect(this.analyser);
    this.ceiling.connect(ctx.destination);
    const split = ctx.createChannelSplitter(2);
    this.anL = ctx.createAnalyser(); this.anR = ctx.createAnalyser();
    this.anL.fftSize = this.anR.fftSize = 2048;
    this.ceiling.connect(split);
    split.connect(this.anL, 0); split.connect(this.anR, 1);

    // Reverb-Bus
    this.reverbIn = ctx.createGain();
    this.convolver = ctx.createConvolver();
    const hc = ctx.createBiquadFilter(); hc.type = 'lowpass'; hc.frequency.value = 7000;
    this.reverbRet = ctx.createGain();
    this.reverbIn.connect(this.convolver); this.convolver.connect(hc); hc.connect(this.reverbRet); this.reverbRet.connect(this.master);
    // Delay-Bus (Feedback mit Tiefpass)
    this.delayIn = ctx.createGain();
    this.delay = ctx.createDelay(2);
    this.delayFb = ctx.createGain();
    const fbLp = ctx.createBiquadFilter(); fbLp.type = 'lowpass'; fbLp.frequency.value = 4500;
    this.delayRet = ctx.createGain();
    this.delayIn.connect(this.delay); this.delay.connect(fbLp); fbLp.connect(this.delayFb); this.delayFb.connect(this.delay);
    this.delay.connect(this.delayRet); this.delayRet.connect(this.master);
  }

  private makeChannel(): Channel {
    const c = this.ctx;
    const input = c.createGain();
    const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120;
    const mid = c.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.9;
    const high = c.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6000;
    low.connect(mid); mid.connect(high);
    const filter = c.createBiquadFilter(); filter.Q.value = 0.7;
    const comp = c.createDynamicsCompressor(); comp.knee.value = 6; comp.attack.value = 0.005; comp.release.value = 0.15;
    const dist = c.createWaveShaper(); dist.oversample = '2x';
    const limiter = c.createDynamicsCompressor(); limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.05;
    // Chorus: trocken + moduliertes Delay
    const cIn = c.createGain(), cOut = c.createGain(), dry = c.createGain(), wet = c.createGain();
    const cd = c.createDelay(0.05); cd.delayTime.value = 0.02;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.8; const depth = c.createGain(); depth.gain.value = 0.003;
    lfo.connect(depth); depth.connect(cd.delayTime); lfo.start();
    cIn.connect(dry); dry.connect(cOut); cIn.connect(cd); cd.connect(wet); wet.connect(cOut);
    // Stereobreite: L' = L(1+w)/2 + R(1−w)/2, R' = R(1+w)/2 + L(1−w)/2
    const wIn = c.createGain(); wIn.channelCount = 2; wIn.channelCountMode = 'explicit'; wIn.channelInterpretation = 'speakers';
    const sp = c.createChannelSplitter(2), mg = c.createChannelMerger(2);
    const gains = [c.createGain(), c.createGain(), c.createGain(), c.createGain()]; // LL, RL, RR, LR
    wIn.connect(sp);
    sp.connect(gains[0], 0); sp.connect(gains[1], 1); sp.connect(gains[2], 1); sp.connect(gains[3], 0);
    gains[0].connect(mg, 0, 0); gains[1].connect(mg, 0, 0); gains[2].connect(mg, 0, 1); gains[3].connect(mg, 0, 1);
    const pan = c.createStereoPanner();
    const fader = c.createGain();
    const auto = c.createGain();
    const duck = c.createGain();
    const analyser = c.createAnalyser(); analyser.fftSize = 1024;
    const sendRev = c.createGain(), sendDel = c.createGain();
    pan.connect(auto); auto.connect(fader); fader.connect(duck); duck.connect(this.master); duck.connect(analyser);
    duck.connect(sendRev); sendRev.connect(this.reverbIn);
    duck.connect(sendDel); sendDel.connect(this.delayIn);
    return {
      input, eq: { input: low, output: high }, eqLow: low, eqMid: mid, eqHigh: high, filter, comp, dist, limiter,
      chorus: { input: cIn, output: cOut, wet, dry }, width: { input: wIn, output: mg, gains },
      pan, fader, auto, duck, analyser, sendRev, sendDel, sig: '', distKey: -1,
    };
  }

  /** Verdrahtet nur die aktiven Stufen (inaktive Stufen = echter Bypass ohne Latenz). */
  private wire(ch: Channel, m: Mixer): void {
    const active = [ch.eq as Seg];
    if (m.filter.type !== 'off') active.push({ input: ch.filter, output: ch.filter });
    if (m.comp.on) active.push({ input: ch.comp, output: ch.comp });
    if (m.dist > 0.001) active.push({ input: ch.dist, output: ch.dist });
    if (m.limiter) active.push({ input: ch.limiter, output: ch.limiter });
    if (m.chorus > 0.001) active.push(ch.chorus);
    if (Math.abs(m.width - 1) > 0.001) active.push(ch.width);
    const sig = active.map((s) => (s === ch.eq ? 'e' : s === ch.chorus ? 'c' : s === ch.width ? 'w' : s.input === ch.filter ? 'f' : s.input === ch.comp ? 'p' : s.input === ch.dist ? 'd' : 'l')).join('');
    if (sig === ch.sig) return;
    ch.sig = sig;
    [ch.input, ch.eq.output, ch.filter, ch.comp, ch.dist, ch.limiter, ch.chorus.output, ch.width.output].forEach((n) => n.disconnect());
    let prev: AudioNode = ch.input;
    for (const s of active) { prev.connect(s.input); prev = s.output; }
    prev.connect(ch.pan);
  }

  private fresh = true;

  sync(p: Pick<Project, 'tracks' | 'masterVolume' | 'fx' | 'bpm'>): void {
    const now = this.ctx.currentTime;
    const first = this.fresh;
    this.fresh = false;
    /** Neue Kanäle/Busse springen sofort auf ihren Wert (sonst „leckt“ z. B. eine stummgeschaltete Spur während der Einschwingzeit); sonst weich. */
    const put = (prm: AudioParam, v: number, isNew: boolean) => { if (isNew) prm.value = v; else prm.setTargetAtTime(v, now, 0.01); };
    const tracks: Track[] = p.tracks;
    const anySolo = tracks.some((t) => t.solo);
    put(this.master.gain, p.masterVolume * 0.6, first);
    for (const t of tracks) {
      let ch = this.channels.get(t.id);
      const isNew = !ch;
      if (!ch) { ch = this.makeChannel(); this.channels.set(t.id, ch); }
      const m = t.mixer;
      this.mixers.set(t.id, m);
      this.wire(ch, m);
      put(ch.input.gain, db(m.gain), isNew);
      put(ch.eqLow.gain, m.eq.low, isNew);
      put(ch.eqMid.gain, m.eq.mid, isNew);
      put(ch.eqHigh.gain, m.eq.high, isNew);
      ch.filter.type = m.filter.type === 'hp' ? 'highpass' : 'lowpass';
      put(ch.filter.frequency, m.filter.freq, isNew);
      put(ch.comp.threshold, m.comp.threshold, isNew);
      put(ch.comp.ratio, m.comp.ratio, isNew);
      const dk = Math.round(m.dist * 20);
      if (dk !== ch.distKey) { ch.dist.curve = driveCurve(m.dist) as Float32Array<ArrayBuffer>; ch.distKey = dk; }
      put(ch.chorus.wet.gain, m.chorus * 0.6, isNew);
      put(ch.chorus.dry.gain, 1 - m.chorus * 0.3, isNew);
      const w = m.width;
      [(1 + w) / 2, (1 - w) / 2, (1 + w) / 2, (1 - w) / 2].forEach((v, i) => put(ch.width.gains[i].gain, v, isNew));
      put(ch.pan.pan, t.pan, isNew);
      put(ch.fader.gain, (anySolo ? t.solo : !t.mute) ? t.volume : 0, isNew);
      put(ch.sendRev.gain, m.sendReverb, isNew);
      put(ch.sendDel.gain, m.sendDelay, isNew);
    }
    // FX-Returns
    const fx = p.fx;
    if (Math.abs(fx.reverb.decay - this.reverbDecay) > 0.01) { this.convolver.buffer = makeImpulse(this.ctx, fx.reverb.decay); this.reverbDecay = fx.reverb.decay; }
    put(this.reverbRet.gain, fx.reverb.level, first);
    put(this.delay.delayTime, Math.min(1.9, (60 / p.bpm) * DIV[fx.delay.division]), first);
    put(this.delayFb.gain, fx.delay.feedback, first);
    put(this.delayRet.gain, fx.delay.level, first);
  }

  trigger(track: Track, ev: TriggerEvent): void {
    const ch = this.channels.get(track.id);
    if (!ch || this.disposed) return;
    const t = Math.max(ev.time, this.ctx.currentTime);
    playVoice(this.ctx, ch.input, track, t, ev.vel, ev.note, ev.dur);
    // Sidechain: jede Kick duckt Kanäle mit sidechain > 0 (Einsatz sofort, Release ~0.18 s)
    if (track.voice === 'kick') {
      for (const [id, m] of this.mixers) {
        if (id === track.id || m.sidechain <= 0) continue;
        const d = this.channels.get(id)!.duck.gain;
        d.setValueAtTime(1 - m.sidechain * 0.9, t);
        d.linearRampToValueAtTime(1, t + 0.18);
      }
    }
  }

  /**
   * Plant alle Automations-Lanes für den Song-Step `songStep` (Rampe bis zum nächsten Step, 1/16-Auflösung).
   * Lautstärke/Master wirken als Faktor (auf eigenen Gain-Knoten), Filter setzt die Cutoff (nur wenn der Filter der Spur aktiv ist).
   */
  scheduleAutomation(p: Pick<Project, 'automation' | 'bpm'>, songStep: number, time: number): void {
    if (this.disposed || p.automation.length === 0) return;
    const t0 = Math.max(time, this.ctx.currentTime);
    const t1 = t0 + 60 / p.bpm / 4;
    for (const lane of p.automation) {
      const v0 = laneValueAt(lane, songStep), v1 = laneValueAt(lane, songStep + 1);
      const prm = lane.param === 'master' ? this.masterAuto.gain : lane.param === 'volume' ? this.channels.get(lane.trackId)?.auto.gain : this.channels.get(lane.trackId)?.filter.frequency;
      if (!prm) continue;
      prm.setValueAtTime(v0, t0);
      if (v1 !== v0) {
        if (lane.param === 'filter') prm.exponentialRampToValueAtTime(Math.max(20, v1), t1);
        else prm.linearRampToValueAtTime(v1, t1);
      }
    }
  }

  /** Pegel (Spitze/RMS, linear) eines Kanals über die letzten ~23 ms. */
  levels(trackId: string): Levels {
    const ch = this.channels.get(trackId);
    if (!ch) return { peak: 0, rms: 0 };
    const buf = new Float32Array(ch.analyser.fftSize);
    ch.analyser.getFloatTimeDomainData(buf);
    return levelsOf(buf);
  }

  /** Master-Messwerte inkl. Stereo-Korrelation (−1 gegenphasig … +1 mono). */
  masterStats(): MasterStats {
    this.anL.getFloatTimeDomainData(this.tdL as Float32Array<ArrayBuffer>);
    this.anR.getFloatTimeDomainData(this.tdR as Float32Array<ArrayBuffer>);
    const l = levelsOf(this.tdL), r = levelsOf(this.tdR);
    let lr = 0, ll = 0, rr = 0;
    for (let i = 0; i < this.tdL.length; i++) { lr += this.tdL[i] * this.tdR[i]; ll += this.tdL[i] ** 2; rr += this.tdR[i] ** 2; }
    return { peakL: l.peak, peakR: r.peak, rmsL: l.rms, rmsR: r.rms, correlation: ll > 1e-9 && rr > 1e-9 ? lr / Math.sqrt(ll * rr) : 0 };
  }

  /** Frequenzspektrum in dBFS (fftSize/2 Bins). */
  spectrum(out: Float32Array): void { this.analyser.getFloatFrequencyData(out as Float32Array<ArrayBuffer>); }

  /** Direktes Vorhören eines Puffers über den Master (Sample Studio). */
  playBuffer(buffer: AudioBuffer, o: { start?: number; end?: number; loop?: boolean } = {}): () => void {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const start = o.start ?? 0, end = o.end ?? buffer.duration;
    if (o.loop) { src.loop = true; src.loopStart = start; src.loopEnd = end; }
    const g = this.ctx.createGain();
    g.gain.value = 0.9;
    src.connect(g); g.connect(this.master);
    src.start(0, start, o.loop ? undefined : Math.max(0.01, end - start));
    return () => { try { src.stop(); } catch { /* bereits gestoppt */ } g.disconnect(); };
  }

  /** Blendet kurz aus und trennt alles ab (Stop ohne Klicks; noch geplante Noten verstummen). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0, now, 0.01);
    setTimeout(() => { this.ceiling.disconnect(); this.master.disconnect(); }, 120);
  }
}

function levelsOf(buf: Float32Array): Levels {
  let peak = 0, sum = 0;
  for (let i = 0; i < buf.length; i++) { const v = buf[i]; peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  return { peak, rms: Math.sqrt(sum / buf.length) };
}
