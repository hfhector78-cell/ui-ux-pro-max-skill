import { hash01 } from './rng';
import type { Project } from './types';

export interface TriggerEvent {
  trackId: string;
  time: number;
  vel: number;
  note: number;
  /** Dauer in Sekunden */
  dur: number;
}

export const stepDuration = (bpm: number): number => 60 / bpm / 4;

/** Verzögerung ungerader 16tel: swing 0.5 = straight, 0.667 = Triolen, 0.75 = hart. */
export const swingOffset = (globalStep: number, bpm: number, swing: number): number =>
  globalStep % 2 === 1 ? (swing - 0.5) * 2 * stepDuration(bpm) : 0;

/**
 * Reine Funktion: alle Trigger eines globalen Steps.
 * Jede Spur wrappt mit ihrer eigenen Länge (=> Polyrhythmen/Polymeter).
 * Probability ist deterministisch aus (seed, globalStep, spur) – Echtzeit und Offline-Render klingen identisch.
 */
export function eventsForStep(project: Project, globalStep: number, gridTime: number): TriggerEvent[] {
  const out: TriggerEvent[] = [];
  const sd = stepDuration(project.bpm);
  const base = gridTime + swingOffset(globalStep, project.bpm, project.swing);
  project.tracks.forEach((t, ti) => {
    const n = t.steps.length;
    if (n === 0) return;
    const step = t.steps[globalStep % n];
    if (!step.on) return;
    if (step.prob < 1 && hash01(project.seed, globalStep, ti) >= step.prob) return;
    const start = base + step.micro * sd;
    const r = Math.max(1, Math.min(4, Math.round(step.ratchet)));
    // Akkord: Grundnote + Zusatzintervalle (nur melodische Spuren)
    const notes = t.kind === 'melody' || t.kind === 'bass' ? [step.note, ...step.extra.map((i) => step.note + i)] : [step.note];
    const chordGain = 1 / Math.sqrt(notes.length);
    for (let k = 0; k < r; k++) {
      for (const note of notes) {
        out.push({
          trackId: t.id,
          time: start + (k * sd) / r,
          vel: step.vel * Math.pow(0.88, k) * chordGain,
          note,
          dur: (Math.max(1, step.len) * sd) / r,
        });
      }
    }
  });
  return out;
}
