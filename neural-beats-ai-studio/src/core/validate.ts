import { SCALES, clamp, type ScaleName } from './theory';
import { DNA_KEYS, defaultDna, defaultStep, type Project, type Step, type Track, type TrackKind, type Voice } from './types';

/**
 * Validiert und bereinigt unbekannte Daten (Autosave, Import, später KI-Ausgaben).
 * Werte werden geklemmt, Unbekanntes verworfen. Gibt Fehler als Liste zurück statt zu werfen.
 */
export type ValidationResult = { ok: true; project: Project; warnings: string[] } | { ok: false; errors: string[] };

const KIND_VOICES: Record<TrackKind, Voice[]> = {
  drum: ['kick', 'snare', 'clap', 'hatC', 'hatO', 'perc'],
  bass: ['808', 'sub', 'saw'],
  melody: ['pluck', 'keys', 'pad'],
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fb: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb;

function cleanStep(raw: unknown): Step {
  const d = defaultStep();
  if (!isObj(raw)) return d;
  return {
    on: raw.on === true,
    vel: num(raw.vel, d.vel, 0, 1),
    note: Math.round(num(raw.note, d.note, 0, 127)),
    prob: num(raw.prob, 1, 0, 1),
    micro: num(raw.micro, 0, -0.5, 0.5),
    ratchet: Math.round(num(raw.ratchet, 1, 1, 4)),
    len: Math.round(num(raw.len, 1, 1, 32)),
  };
}

export function validateProject(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Projekt ist kein Objekt'] };
  if (raw.version !== 1) errors.push(`Unbekannte Projektversion: ${String(raw.version)}`);
  if (!Array.isArray(raw.tracks) || raw.tracks.length === 0) errors.push('Keine Spuren vorhanden');
  if (errors.length) return { ok: false, errors };

  const key = isObj(raw.key) ? raw.key : {};
  const scale: ScaleName = typeof key.scale === 'string' && key.scale in SCALES ? (key.scale as ScaleName) : 'minor';
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const t of (raw.tracks as unknown[]).slice(0, 32)) {
    if (!isObj(t) || typeof t.id !== 'string' || seen.has(t.id)) { warnings.push('Ungültige Spur verworfen'); continue; }
    const kind = t.kind as TrackKind;
    if (!(kind in KIND_VOICES) || !KIND_VOICES[kind].includes(t.voice as Voice)) { warnings.push(`Spur ${t.id}: unbekannte Stimme`); continue; }
    const stepsRaw = Array.isArray(t.steps) ? t.steps : [];
    if (stepsRaw.length < 1) { warnings.push(`Spur ${t.id}: keine Steps`); continue; }
    const params = isObj(t.params) ? t.params : {};
    seen.add(t.id);
    tracks.push({
      id: t.id,
      locked: t.locked === true,
      name: typeof t.name === 'string' ? t.name.slice(0, 40) : t.id,
      kind,
      voice: t.voice as Voice,
      color: typeof t.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : '#00e5ff',
      steps: stepsRaw.slice(0, 128).map(cleanStep),
      volume: num(t.volume, 0.8, 0, 1),
      pan: num(t.pan, 0, -1, 1),
      mute: t.mute === true,
      solo: t.solo === true,
      params: { tune: num(params.tune, 0, -12, 12), decay: num(params.decay, 1, 0.25, 2), drive: num(params.drive, 0, 0, 1) },
    });
  }
  if (tracks.length === 0) return { ok: false, errors: ['Keine gültigen Spuren'] };

  const dna = defaultDna();
  if (isObj(raw.dna)) for (const k of DNA_KEYS) dna[k] = Math.round(num(raw.dna[k], 50, 0, 100));
  const fusion: Record<string, number> = {};
  if (isObj(raw.fusion)) for (const [g, w] of Object.entries(raw.fusion).slice(0, 32)) if (/^[a-z0-9_-]{1,24}$/.test(g)) fusion[g] = num(w, 0, 0, 100);
  const genre = typeof raw.genre === 'string' ? raw.genre : 'trap';
  if (Object.keys(fusion).length === 0) fusion[genre] = 100;
  const progression = Array.isArray(raw.progression)
    ? raw.progression.slice(0, 16).map((d) => Math.round(num(d, 0, -7, 14)))
    : [0, 0, 0, 0];

  return {
    ok: true,
    warnings,
    project: {
      version: 1,
      name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : 'Unbenannt',
      bpm: num(raw.bpm, 120, 40, 300),
      swing: num(raw.swing, 0.5, 0.5, 0.75),
      genre,
      dna,
      fusion,
      progression: progression.length ? progression : [0],
      seed: Math.floor(num(raw.seed, 1, 0, 4294967295)),
      key: { root: Math.round(num(key.root, 0, 0, 11)), scale },
      masterVolume: num(raw.masterVolume, 0.8, 0, 1),
      engine: raw.engine === 'manual' || raw.engine === 'ai' ? raw.engine : 'local',
      tracks,
    },
  };
}
