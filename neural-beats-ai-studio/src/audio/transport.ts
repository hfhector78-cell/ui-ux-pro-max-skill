import { eventsForSongStep, hasSong, songSteps } from '../core/arrangement';
import { eventsForStep, stepDuration } from '../core/sequencer';
import type { Project, Track } from '../core/types';
import type { SynthPatch } from '../core/synthPatch';
import { AudioGraph } from './graph';
import { playPatch } from './synth';

const LOOKAHEAD = 0.12; // s
const TICK_MS = 25;

/** Echtzeit-Transport: Lookahead-Scheduler auf der Audio-Uhr (sample-genaue Startzeiten, kein setTimeout-Jitter im Klang). */
export class Transport {
  private ctx: AudioContext | null = null;
  graph: AudioGraph | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private history: { step: number; time: number }[] = [];
  private syncedFor: Project | null = null;
  playing = false;
  /** Song-Modus: spielt das Arrangement (statt Loop) */
  songMode = false;
  loopSong = true;
  /** Song-Ende erreicht (nur ohne Loop) */
  finished = false;

  constructor(private getProject: () => Project) {}

  private ensure(): AudioGraph {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' });
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.graph) {
      this.graph = new AudioGraph(this.ctx);
      this.graph.sync(this.getProject());
      this.syncedFor = null;
    }
    return this.graph;
  }

  get analyser(): AnalyserNode | null { return this.graph?.analyser ?? null; }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 0; }

  start(o: { song?: boolean; loop?: boolean; from?: number } = {}): void {
    if (this.playing) return;
    this.songMode = !!o.song && hasSong(this.getProject());
    this.loopSong = o.loop ?? true;
    this.finished = false;
    const g = this.ensure();
    this.playing = true;
    this.step = this.songMode ? Math.max(0, Math.floor(o.from ?? 0)) : 0;
    this.history = [];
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
    this.history = [];
  }

  private tick(): void {
    const g = this.graph;
    if (!g || !this.playing) return;
    const project = this.getProject();
    if (this.syncedFor !== project) {
      g.sync(project);
      this.syncedFor = project;
    }
    const byId = new Map(project.tracks.map((t) => [t.id, t]));
    const horizon = g.ctx.currentTime + LOOKAHEAD;
    const total = this.songMode ? songSteps(project) : Infinity;
    while (this.nextTime < horizon) {
      if (this.songMode && this.step >= total) {
        if (this.loopSong && total > 0) this.step = 0;
        else { this.finished = true; return; }
      }
      if (this.songMode) g.scheduleAutomation(project, this.step, this.nextTime);
      for (const ev of this.songMode ? eventsForSongStep(project, this.step, this.nextTime) : eventsForStep(project, this.step, this.nextTime)) {
        const t = byId.get(ev.trackId);
        if (t) g.trigger(t, ev);
      }
      this.history.push({ step: this.step, time: this.nextTime });
      if (this.history.length > 64) this.history.shift();
      this.step++;
      this.nextTime += stepDuration(project.bpm);
    }
  }

  private entryAt(t: number): { step: number; time: number } | null {
    for (let i = this.history.length - 1; i >= 0; i--) if (this.history[i].time <= t) return this.history[i];
    return null;
  }

  /** Aktuell hörbarer globaler Step (für Playhead), -1 wenn gestoppt. */
  currentStep(): number {
    if (!this.playing || !this.ctx) return -1;
    return this.entryAt(this.ctx.currentTime)?.step ?? -1;
  }

  /** Gebrochene globale Step-Position des gerade HÖRBAREN Taktes (inkl. Ausgabelatenz) – für die Echtzeitaufnahme. null = nicht spielend. */
  position(): number | null {
    if (!this.playing || !this.ctx) return null;
    const lat = (this.ctx.baseLatency || 0) + ((this.ctx as AudioContext & { outputLatency?: number }).outputLatency || 0);
    const t = this.ctx.currentTime - lat;
    const e = this.entryAt(t);
    if (!e) return null;
    return e.step + (t - e.time) / stepDuration(this.getProject().bpm);
  }

  /** Einzelnen Sound anspielen (Spur-Vorhören / Pads / MIDI). Läuft durch den Kanalzug der Spur. */
  audition(track: Track, note?: number, vel = 0.9): void {
    const g = this.ensure();
    const project = this.getProject();
    if (!this.playing) { g.sync(project); this.syncedFor = project; }
    g.trigger(track, { trackId: track.id, time: g.ctx.currentTime + 0.002, vel, note: note ?? 36, dur: 0.4 });
  }

  /** Sound-Designer-Vorschau: spielt einen Patch direkt über den Master (ohne Spur). */
  auditionPatch(patch: SynthPatch, note: number, vel = 0.9, drum = false, dur = 0.6): void {
    const g = this.ensure();
    playPatch(g.ctx, g.master, patch, g.ctx.currentTime + 0.002, vel, note, dur, { key: 'preview', drum });
  }

  /** Sample-Vorschau über den Master. Gibt eine Stop-Funktion zurück. */
  preview(buffer: AudioBuffer, o?: { start?: number; end?: number; loop?: boolean }): () => void {
    const g = this.ensure();
    return g.playBuffer(buffer, o);
  }
}
