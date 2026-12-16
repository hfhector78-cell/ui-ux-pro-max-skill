import { eventsForStep, stepDuration, type StepView, type TriggerEvent } from './sequencer';
import type { Project, Section, SectionKind } from './types';

export const STEPS_PER_BAR = 16;

export const SECTION_LABEL: Record<SectionKind, string> = {
  intro: 'Intro', verse: 'Verse', prehook: 'Pre-Hook', hook: 'Hook', chorus: 'Chorus', bridge: 'Bridge',
  breakdown: 'Breakdown', buildup: 'Build-up', drop: 'Drop', outro: 'Outro',
};

export const songSteps = (p: Pick<Project, 'arrangement'>): number => p.arrangement.reduce((n, s) => n + s.bars * STEPS_PER_BAR, 0);
export const hasSong = (p: Pick<Project, 'arrangement'>): boolean => p.arrangement.length > 0 && songSteps(p) > 0;

export interface Located { index: number; section: Section; /** Step relativ zum Abschnittsanfang */ local: number; start: number }

/** Song-Step → Abschnitt (null jenseits des Endes). */
export function locate(p: Pick<Project, 'arrangement'>, songStep: number): Located | null {
  let start = 0;
  for (let i = 0; i < p.arrangement.length; i++) {
    const s = p.arrangement[i];
    const len = s.bars * STEPS_PER_BAR;
    if (songStep < start + len) return { index: i, section: s, local: songStep - start, start };
    start += len;
  }
  return null;
}

export function sectionStarts(p: Pick<Project, 'arrangement'>): number[] {
  const out: number[] = [];
  let n = 0;
  for (const s of p.arrangement) { out.push(n); n += s.bars * STEPS_PER_BAR; }
  return out;
}

const viewCache = new WeakMap<Section, StepView>();
const viewOf = (s: Section): StepView => {
  let v = viewCache.get(s);
  if (!v) { v = { active: new Set(s.tracks), steps: s.patterns, vel: s.vel }; viewCache.set(s, v); }
  return v;
};

/** Trigger eines Song-Steps (reine Funktion, identisch in Echtzeit und Offline). Abschnitte starten ihre Patterns immer bei Step 0. */
export function eventsForSongStep(p: Project, songStep: number, gridTime: number): TriggerEvent[] {
  const loc = locate(p, songStep);
  if (!loc) return [];
  return eventsForStep(p, loc.local, gridTime, viewOf(loc.section), songStep);
}

/** Alle Trigger einer Wiedergabe (Song oder `bars` Takte Loop) – Quelle für Offline-Render und MIDI-Export. */
export function collectEvents(p: Project, o: { song: boolean; bars?: number; trackIds?: string[] }): { events: TriggerEvent[]; steps: number } {
  const steps = o.song ? songSteps(p) : (o.bars ?? 4) * STEPS_PER_BAR;
  const sd = stepDuration(p.bpm);
  const want = o.trackIds ? new Set(o.trackIds) : null;
  const events: TriggerEvent[] = [];
  for (let s = 0; s < steps; s++) {
    const evs = o.song ? eventsForSongStep(p, s, s * sd) : eventsForStep(p, s, s * sd);
    for (const e of evs) if (!want || want.has(e.trackId)) events.push(e);
  }
  return { events, steps };
}
