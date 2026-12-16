import { TEMPLATE_NAMES, buildArrangement, evolveSection } from './evolve';
import { generateProject } from './generator';
import { listGenres } from './genres';
import { hash01 } from './rng';
import { regenerate, nextSeed } from './regenerate';
import { clamp } from './theory';
import { DNA_KEYS, type Dna, type Project, type Step, type Track, type TrackKind, type Voice } from './types';

/**
 * Aktionsprotokoll zwischen KI (Claude oder lokaler Parser) und Editor.
 * Die KI liefert strukturierte Musikdaten-Operationen, keine Audiodateien. Jede Aktion wird validiert
 * und geklemmt; gesperrte Spuren werden nie verändert. Ein Aktionsbatch = ein Undo-Schritt (macht die UI).
 */
export type StepPatch = Partial<Pick<Step, 'on' | 'vel' | 'note' | 'prob' | 'micro' | 'ratchet' | 'len'>> & { index: number };
export type Action =
  | { type: 'generate'; genre?: string; fusion?: Record<string, number>; seed?: number; bpm?: number; dna?: Partial<Dna>; tracks?: string[] }
  | { type: 'set_dna'; dna: Partial<Dna> }
  | { type: 'set_params'; bpm?: number; swing?: number }
  | { type: 'set_track'; trackId: string; volume?: number; pan?: number; mute?: boolean; solo?: boolean; voice?: Voice; params?: Partial<Track['params']> }
  | { type: 'set_steps'; trackId: string; steps: StepPatch[] }
  | { type: 'humanize'; amount: number; tracks?: string[] }
  | { type: 'arrange'; template: string }
  | { type: 'evolve'; sectionId?: string; amount: number };

const KIND_VOICES: Record<TrackKind, Voice[]> = {
  drum: ['kick', 'snare', 'clap', 'hatC', 'hatO', 'perc', 'synth'], bass: ['808', 'sub', 'saw', 'synth'], melody: ['pluck', 'keys', 'pad', 'synth'], sample: ['sample'],
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const numIn = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : undefined);
const ids = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 16) : undefined);

function cleanDna(v: unknown): Partial<Dna> {
  const out: Partial<Dna> = {};
  if (isObj(v)) for (const k of DNA_KEYS) { const n = numIn(v[k], 0, 100); if (n !== undefined) out[k] = Math.round(n); }
  return out;
}
function cleanFusion(v: unknown): Record<string, number> | undefined {
  if (!isObj(v)) return undefined;
  const known = new Set(listGenres().map((g) => g.id));
  const out: Record<string, number> = {};
  for (const [g, w] of Object.entries(v)) { const n = numIn(w, 0, 100); if (known.has(g) && n !== undefined && n > 0) out[g] = n; }
  return Object.keys(out).length ? out : undefined;
}

/** Bereinigt untrusted Aktionen (KI-Antwort). Unbekanntes wird verworfen und als Warnung gemeldet. */
export function sanitizeActions(raw: unknown): { actions: Action[]; warnings: string[] } {
  const warnings: string[] = [];
  const actions: Action[] = [];
  if (!Array.isArray(raw)) return { actions, warnings: ['Keine Aktionsliste'] };
  for (const a of raw.slice(0, 20)) {
    if (!isObj(a) || typeof a.type !== 'string') { warnings.push('Ungültige Aktion verworfen'); continue; }
    switch (a.type) {
      case 'generate': {
        const genre = typeof a.genre === 'string' && listGenres().some((g) => g.id === a.genre) ? a.genre : undefined;
        actions.push({ type: 'generate', genre, fusion: cleanFusion(a.fusion), seed: numIn(a.seed, 0, 4294967295), bpm: numIn(a.bpm, 40, 300), dna: cleanDna(a.dna), tracks: ids(a.tracks) });
        break;
      }
      case 'set_dna': actions.push({ type: 'set_dna', dna: cleanDna(a.dna) }); break;
      case 'set_params': actions.push({ type: 'set_params', bpm: numIn(a.bpm, 40, 300), swing: numIn(a.swing, 0.5, 0.75) }); break;
      case 'set_track': {
        if (typeof a.trackId !== 'string') { warnings.push('set_track ohne trackId'); break; }
        const p = isObj(a.params) ? a.params : {};
        actions.push({
          type: 'set_track', trackId: a.trackId, volume: numIn(a.volume, 0, 1), pan: numIn(a.pan, -1, 1),
          mute: typeof a.mute === 'boolean' ? a.mute : undefined, solo: typeof a.solo === 'boolean' ? a.solo : undefined,
          voice: typeof a.voice === 'string' ? (a.voice as Voice) : undefined,
          params: { tune: numIn(p.tune, -12, 12), decay: numIn(p.decay, 0.25, 2), drive: numIn(p.drive, 0, 1) },
        });
        break;
      }
      case 'set_steps': {
        if (typeof a.trackId !== 'string' || !Array.isArray(a.steps)) { warnings.push('set_steps ungültig'); break; }
        const steps: StepPatch[] = [];
        for (const s of a.steps.slice(0, 256)) {
          if (!isObj(s) || typeof s.index !== 'number' || !Number.isInteger(s.index) || s.index < 0 || s.index > 127) continue;
          steps.push({
            index: s.index, on: typeof s.on === 'boolean' ? s.on : undefined, vel: numIn(s.vel, 0, 1), note: numIn(s.note, 12, 108),
            prob: numIn(s.prob, 0, 1), micro: numIn(s.micro, -0.5, 0.5), ratchet: numIn(s.ratchet, 1, 4), len: numIn(s.len, 1, 32),
          });
        }
        actions.push({ type: 'set_steps', trackId: a.trackId, steps });
        break;
      }
      case 'humanize': actions.push({ type: 'humanize', amount: numIn(a.amount, 0, 1) ?? 0.5, tracks: ids(a.tracks) }); break;
      case 'arrange': {
        const template = typeof a.template === 'string' && TEMPLATE_NAMES.includes(a.template) ? a.template : 'standard';
        if (a.template !== template) warnings.push('Unbekanntes Arrangement-Template – „standard“ verwendet');
        actions.push({ type: 'arrange', template });
        break;
      }
      case 'evolve': actions.push({ type: 'evolve', sectionId: typeof a.sectionId === 'string' ? a.sectionId.slice(0, 64) : undefined, amount: numIn(a.amount, 0, 1) ?? 0.5 }); break;
      default: warnings.push(`Unbekannter Aktionstyp: ${a.type.slice(0, 30)}`);
    }
  }
  return { actions, warnings };
}

const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

export function applyActions(input: Project, actions: Action[]): { project: Project; log: string[] } {
  let p = input;
  const log: string[] = [];
  for (const a of actions) {
    switch (a.type) {
      case 'generate': {
        const dna = defined(a.dna ?? {});
        const hasLock = p.tracks.some((t) => t.locked);
        const seed = a.seed ?? nextSeed(p.seed);
        const fusion = a.fusion ?? (a.genre ? { [a.genre]: 100 } : undefined);
        if (a.tracks || hasLock) {
          const r = regenerate(p, { tracks: a.tracks, seed, fusion, dna });
          p = a.bpm ? { ...r.project, bpm: a.bpm } : r.project;
          log.push(`Neu erzeugt: ${r.changed.join(', ') || '–'}${r.skipped.length ? ` · gesperrt (unverändert): ${r.skipped.join(', ')}` : ''}`);
        } else {
          const g = generateProject({ fusion: fusion ?? p.fusion, dna: { ...p.dna, ...dna }, seed, steps: p.tracks[0].steps.length, bpm: a.bpm });
          p = { ...g, masterVolume: p.masterVolume };
          log.push(`Neuer Beat: ${g.name}`);
        }
        break;
      }
      case 'set_dna':
        p = { ...p, dna: { ...p.dna, ...defined(a.dna) } };
        log.push('Beat DNA angepasst (wirkt bei nächster Generierung)');
        break;
      case 'set_params':
        p = { ...p, ...defined({ bpm: a.bpm && Math.round(a.bpm), swing: a.swing }) };
        log.push(`Tempo/Swing: ${p.bpm} BPM, ${Math.round(p.swing * 100)}%`);
        break;
      case 'set_track': {
        const t = p.tracks.find((x) => x.id === a.trackId);
        if (!t) { log.push(`Spur „${a.trackId}“ existiert nicht`); break; }
        if (t.locked) { log.push(`Spur „${t.name}“ ist gesperrt – nicht verändert`); break; }
        const voice = a.voice && KIND_VOICES[t.kind].includes(a.voice) ? a.voice : t.voice;
        const next: Track = { ...t, ...defined({ volume: a.volume, pan: a.pan, mute: a.mute, solo: a.solo }), voice, params: { ...t.params, ...defined(a.params ?? {}) } };
        p = { ...p, tracks: p.tracks.map((x) => (x.id === t.id ? next : x)) };
        log.push(`Spur „${t.name}“ angepasst`);
        break;
      }
      case 'set_steps': {
        const t = p.tracks.find((x) => x.id === a.trackId);
        if (!t) { log.push(`Spur „${a.trackId}“ existiert nicht`); break; }
        if (t.locked) { log.push(`Spur „${t.name}“ ist gesperrt – nicht verändert`); break; }
        const steps = t.steps.map((s) => ({ ...s }));
        let n = 0;
        for (const patch of a.steps) {
          if (patch.index >= steps.length) continue;
          const { index, ...rest } = patch;
          steps[index] = { ...steps[index], ...defined(rest), ...(rest.ratchet ? { ratchet: Math.round(rest.ratchet) } : {}), ...(rest.note ? { note: Math.round(rest.note) } : {}) };
          n++;
        }
        p = { ...p, tracks: p.tracks.map((x) => (x.id === t.id ? { ...t, steps } : x)) };
        log.push(`Spur „${t.name}“: ${n} Steps geändert`);
        break;
      }
      case 'arrange': {
        p = { ...p, arrangement: buildArrangement(p, a.template, p.seed), automation: [] };
        log.push(`Arrangement „${a.template}“: ${p.arrangement.map((s) => `${s.name} (${s.bars})`).join(' · ')} – gesperrte Spuren behalten ihr Original-Pattern`);
        break;
      }
      case 'evolve': {
        if (p.arrangement.length === 0) { log.push('Kein Arrangement vorhanden – zuerst „Arrangement erstellen“'); break; }
        const targets = a.sectionId ? [a.sectionId] : p.arrangement.map((s) => s.id);
        let n = 0;
        for (const id of targets) {
          const r = evolveSection(p, id, p.seed + n * 101 + 17, a.amount);
          if (!r) { log.push(`Abschnitt „${id}“ existiert nicht`); continue; }
          p = { ...p, arrangement: p.arrangement.map((s) => (s.id === id ? r.section : s)) };
          n++;
        }
        log.push(`Beat-Evolution: ${n} Abschnitt(e) variiert (Betonungen bleiben, Fills im letzten Takt)`);
        break;
      }
      case 'humanize': {
        const want = new Set(a.tracks ?? p.tracks.map((t) => t.id));
        const amt = a.amount;
        p = {
          ...p,
          swing: clamp(p.swing + 0.03 * amt, 0.5, 0.75),
          tracks: p.tracks.map((t, ti) => (!want.has(t.id) || t.locked ? t : {
            ...t,
            steps: t.steps.map((s, i) => (!s.on ? s : {
              ...s,
              micro: clamp(+(s.micro + (hash01(p.seed, i, ti * 2) - 0.5) * 0.12 * amt).toFixed(3), -0.5, 0.5),
              vel: clamp(+(s.vel + (hash01(p.seed, i, ti * 2 + 1) - 0.5) * 0.2 * amt).toFixed(2), 0.05, 1),
            })),
          })),
        };
        log.push(`Humanize ${Math.round(amt * 100)}% (gesperrte Spuren ausgenommen)`);
        break;
      }
    }
  }
  return { project: p, log };
}
