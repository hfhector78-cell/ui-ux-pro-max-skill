import { eventsForStep, stepDuration } from '../core/sequencer';
import type { Project } from '../core/types';
import { AudioGraph } from './graph';

/** Rendert `bars` Takte schneller als Echtzeit (Offline) – inkl. Ausklang für Release/Delay-Tails. */
export async function renderProject(project: Project, bars: number, sampleRate = 44100, tail = 1.5): Promise<AudioBuffer> {
  const steps = bars * 16;
  const sd = stepDuration(project.bpm);
  const length = Math.ceil((steps * sd + tail) * sampleRate);
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const g = new AudioGraph(ctx);
  g.sync(project.tracks, project.masterVolume);
  const byId = new Map(project.tracks.map((t) => [t.id, t]));
  for (let s = 0; s < steps; s++) {
    for (const ev of eventsForStep(project, s, s * sd)) {
      const t = byId.get(ev.trackId);
      if (t) g.trigger(t, ev);
    }
  }
  return ctx.startRendering();
}
