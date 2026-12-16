import { registerGenre, type GenreProfile } from './genres';
import { setArchetypeHook, type DesignResult, type SynthPatch } from './synthPatch';

/**
 * Erweiterbare Plugin-Architektur (Phase 5): Ein Plugin ist ein reines Datenpaket + optionale Funktionen und wird zur
 * Laufzeit registriert. Unterstützt: Genres (`registerGenre`), Sound-Archetypen (Text → Patch) und generative Audio-Anbieter.
 * Bewusst KEIN Laden von Fremdcode aus dem Netz: Plugins werden vom Entwickler beim Build/Start eingebunden (`registerPlugin`).
 */

/** Anbieter, der aus einem Text Audio erzeugt (parametrisch ODER – später – ein echtes neuronales Modell). */
export interface AudioGenerator {
  id: string;
  name: string;
  /** Ehrliche Einordnung: 'neural' nur für echte Modelle; der eingebaute Synth ist 'parametric'. */
  kind: 'parametric' | 'neural';
  available(): Promise<boolean>;
  generate(prompt: string, opts: { seconds: number; sampleRate: number }): Promise<{ channels: Float32Array[]; sampleRate: number }>;
}

export interface SoundArchetype {
  id: string;
  /** Schlüsselwörter (klein geschrieben); erster Treffer gewinnt vor den Standard-Regeln */
  keywords: string[];
  design(text: string): DesignResult;
}

export interface Plugin {
  id: string;
  name: string;
  version: string;
  genres?: GenreProfile[];
  archetypes?: SoundArchetype[];
  generators?: AudioGenerator[];
}

const plugins = new Map<string, Plugin>();
const generators = new Map<string, AudioGenerator>();
const archetypes: SoundArchetype[] = [];
const ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export function registerPlugin(p: Plugin): void {
  if (!ID.test(p.id)) throw new Error(`Ungültige Plugin-ID: ${p.id}`);
  if (plugins.has(p.id)) throw new Error(`Plugin bereits registriert: ${p.id}`);
  for (const g of p.genres ?? []) if (!ID.test(g.id)) throw new Error(`Ungültige Genre-ID im Plugin ${p.id}: ${g.id}`);
  plugins.set(p.id, p);
  for (const g of p.genres ?? []) registerGenre(g);
  for (const a of p.archetypes ?? []) archetypes.push(a);
  for (const g of p.generators ?? []) generators.set(g.id, g);
}
export const listPlugins = (): Plugin[] => [...plugins.values()];
export const listGenerators = (): AudioGenerator[] => [...generators.values()];
export const findArchetype = (text: string): SoundArchetype | undefined => {
  const q = text.toLowerCase();
  return archetypes.find((a) => a.keywords.some((k) => q.includes(k)));
};
setArchetypeHook((t) => findArchetype(t)?.design(t));

/** Nur für Tests. */
export function resetPluginsForTest(): void { plugins.clear(); generators.clear(); archetypes.length = 0; }

/** Eingebauter Anbieter: rendert einen Patch offline – parametrische Synthese, ausdrücklich nicht neuronal. */
export const parametricGenerator = (render: (patch: SynthPatch, seconds: number, sampleRate: number) => Promise<Float32Array[]>, design: (t: string) => DesignResult): AudioGenerator => ({
  id: 'parametric-synth', name: 'Parametrischer Synth (regelbasiert)', kind: 'parametric',
  available: async () => true,
  generate: async (prompt, o) => ({ channels: await render(design(prompt).patch, o.seconds, o.sampleRate), sampleRate: o.sampleRate }),
});
