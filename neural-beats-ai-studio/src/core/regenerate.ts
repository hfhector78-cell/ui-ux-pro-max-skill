import { generateProject } from './generator';
import type { Dna, Project } from './types';

export const nextSeed = (seed: number): number => (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;

export interface RegenerateOptions {
  /** Nur diese Spuren neu erzeugen (Standard: alle). Gesperrte Spuren werden immer übersprungen. */
  tracks?: string[];
  seed?: number;
  fusion?: Record<string, number>;
  genre?: string;
  dna?: Partial<Dna>;
}

/**
 * Intelligente Regeneration: erzeugt neu und übernimmt NUR ungesperrte Zielspuren.
 * Sind Spuren gesperrt oder wird nur eine Teilmenge erzeugt, bleiben Tonart, Tempo, Swing und
 * Akkordfolge erhalten, damit neue Spuren zu den bestehenden passen. Der Bass folgt der tatsächlich
 * verbleibenden Kick.
 */
export function regenerate(project: Project, opts: RegenerateOptions = {}): { project: Project; changed: string[]; skipped: string[] } {
  const wanted = new Set(opts.tracks ?? project.tracks.map((t) => t.id));
  const skipped = project.tracks.filter((t) => wanted.has(t.id) && t.locked).map((t) => t.id);
  const targets = new Set(project.tracks.filter((t) => wanted.has(t.id) && !t.locked).map((t) => t.id));
  const dna = { ...project.dna, ...opts.dna };
  const seed = opts.seed ?? nextSeed(project.seed);
  const partial = targets.size < project.tracks.length;
  const fusion = opts.fusion ?? (opts.genre ? { [opts.genre]: 100 } : project.fusion);
  const kick = project.tracks.find((t) => t.id === 'kick');
  const steps = project.tracks[0].steps.length;

  const gen = generateProject({
    fusion, dna, seed, steps,
    keep: partial ? { key: project.key, bpm: project.bpm, swing: project.swing, progression: project.progression } : undefined,
    kickOverride: kick && !targets.has('kick') ? kick.steps : undefined,
  });
  const tracks = project.tracks.map((t) => {
    if (!targets.has(t.id)) return t;
    const g = gen.tracks.find((x) => x.id === t.id);
    return g ? { ...g, mute: t.mute, solo: t.solo, locked: false } : t;
  });
  const full = !partial;
  return {
    changed: [...targets],
    skipped,
    project: {
      ...project,
      name: full ? gen.name : project.name,
      seed, dna, fusion: gen.fusion, genre: gen.genre, engine: 'local', tracks,
      ...(full ? { bpm: gen.bpm, swing: gen.swing, key: gen.key, progression: gen.progression } : {}),
    },
  };
}

/** n Varianten (verschiedene Seeds) unter Beachtung von Locks und DNA – zum Vergleichen. */
export function makeVariants(project: Project, n: number, baseSeed = project.seed): Project[] {
  const out: Project[] = [];
  let s = baseSeed;
  for (let i = 0; i < n; i++) { s = nextSeed(s); out.push(regenerate(project, { seed: s }).project); }
  return out;
}
