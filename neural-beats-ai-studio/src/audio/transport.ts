import { eventsForStep, stepDuration } from '../core/sequencer';
import type { Project, Track } from '../core/types';
import { AudioGraph } from './graph';

const LOOKAHEAD = 0.12; // s
const TICK_MS = 25;

/** Echtzeit-Transport: Lookahead-Scheduler auf der Audio-Uhr (sample-genaue Startzeiten, kein setTimeout-Jitter im Klang). */
export class Transport {
  private ctx: AudioContext | null = null;
  graph: AudioGraph | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private queue: { step: number; time: number }[] = [];
  private syncedFor: Project | null = null;
  playing = false;

  constructor(private getProject: () => Project) {}

  private ensure(): AudioGraph {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' });
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.graph) {
      this.graph = new AudioGraph(this.ctx);
      this.syncedFor = null;
    }
    return this.graph;
  }

  get analyser(): AnalyserNode | null { return this.graph?.analyser ?? null; }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 0; }

  start(): void {
    if (this.playing) return;
    const g = this.ensure();
    this.playing = true;
    this.step = 0;
    this.queue = [];
    this.nextTime = g.ctx.currentTime + 0.06;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.graph?.dispose();
    this.graph = null;
    this.queue = [];
  }

  private tick(): void {
    const g = this.graph;
    if (!g || !this.playing) return;
    const project = this.getProject();
    if (this.syncedFor !== project) {
      g.sync(project.tracks, project.masterVolume);
      this.syncedFor = project;
    }
    const byId = new Map(project.tracks.map((t) => [t.id, t]));
    const horizon = g.ctx.currentTime + LOOKAHEAD;
    while (this.nextTime < horizon) {
      for (const ev of eventsForStep(project, this.step, this.nextTime)) {
        const t = byId.get(ev.trackId);
        if (t) g.trigger(t, ev);
      }
      this.queue.push({ step: this.step, time: this.nextTime });
      this.step++;
      this.nextTime += stepDuration(project.bpm);
    }
  }

  /** Aktuell hörbarer globaler Step (für Playhead), -1 wenn gestoppt. */
  currentStep(): number {
    if (!this.playing || !this.ctx) return -1;
    const now = this.ctx.currentTime;
    let cur = -1;
    while (this.queue.length > 0 && this.queue[0].time <= now) cur = this.queue.shift()!.step;
    return cur;
  }

  /** Einzelnen Sound anspielen (Spur-Vorhören / Pads). */
  audition(track: Track, note?: number): void {
    const g = this.ensure();
    const project = this.getProject();
    if (!this.playing) { g.sync(project.tracks, project.masterVolume); this.syncedFor = project; }
    g.trigger(track, { trackId: track.id, time: g.ctx.currentTime + 0.005, vel: 0.9, note: note ?? 36, dur: 0.4 });
  }
}
