import { SCALES, clamp, type ScaleName } from './theory';
import type { Mixer, Pad } from './types';
import { defaultPads } from './generator';
import { cleanPatch } from './synthPatch';
import { AUTOMATION_PARAMS, SECTION_KINDS, type AutomationLane, type Section } from './types';
import { DNA_KEYS, defaultDna, defaultFx, defaultMixer, defaultStep, type Project, type Step, type Track, type TrackKind, type Voice } from './types';

/**
 * Validiert und bereinigt unbekannte Daten (Autosave, Import, später KI-Ausgaben).
 * Werte werden geklemmt, Unbekanntes verworfen. Gibt Fehler als Liste zurück statt zu werfen.
 */
export type ValidationResult = { ok: true; project: Project; warnings: string[] } | { ok: false; errors: string[] };

const KIND_VOICES: Record<TrackKind, Voice[]> = {
  drum: ['kick', 'snare', 'clap', 'hatC', 'hatO', 'perc', 'synth'],
  bass: ['808', 'sub', 'saw', 'synth'],
  melody: ['pluck', 'keys', 'pad', 'synth'],
  sample: ['sample'],
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fb: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb;

export function cleanMixer(raw: unknown): Mixer {
  const d = defaultMixer();
  if (!isObj(raw)) return d;
  const eq = isObj(raw.eq) ? raw.eq : {};
  const comp = isObj(raw.comp) ? raw.comp : {};
  const filter = isObj(raw.filter) ? raw.filter : {};
  return {
    gain: num(raw.gain, 0, -24, 24),
    eq: { low: num(eq.low, 0, -18, 18), mid: num(eq.mid, 0, -18, 18), high: num(eq.high, 0, -18, 18) },
    comp: { on: comp.on === true, threshold: num(comp.threshold, -18, -60, 0), ratio: num(comp.ratio, 3, 1, 20) },
    filter: { type: filter.type === 'lp' || filter.type === 'hp' ? filter.type : 'off', freq: num(filter.freq, 8000, 20, 20000) },
    dist: num(raw.dist, 0, 0, 1), limiter: raw.limiter === true, chorus: num(raw.chorus, 0, 0, 1), width: num(raw.width, 1, 0, 2),
    sendReverb: num(raw.sendReverb, 0, 0, 1), sendDelay: num(raw.sendDelay, 0, 0, 1), sidechain: num(raw.sidechain, 0, 0, 1),
  };
}

const ID_RE = /^[\w-]{1,64}$/;
function cleanSections(raw: unknown, trackIds: Set<string>): Section[] {
  if (!Array.isArray(raw)) return [];
  const out: Section[] = [];
  const seen = new Set<string>();
  for (const s of raw.slice(0, 64)) {
    if (!isObj(s) || typeof s.id !== 'string' || !ID_RE.test(s.id) || seen.has(s.id)) continue;
    const kind = SECTION_KINDS.find((k) => k === s.kind);
    if (!kind) continue;
    seen.add(s.id);
    const patterns: Record<string, Step[]> = {};
    if (isObj(s.patterns)) {
      for (const [tid, arr] of Object.entries(s.patterns).slice(0, 32)) {
        if (!trackIds.has(tid) || !Array.isArray(arr) || arr.length < 1) continue;
        const n = Math.min(128, Math.ceil(arr.length / 16) * 16);
        const steps = arr.slice(0, 128).map(cleanStep);
        while (steps.length < n) steps.push(defaultStep());
        patterns[tid] = steps;
      }
    }
    out.push({
      id: s.id, kind, name: typeof s.name === 'string' ? s.name.slice(0, 40) : kind,
      bars: Math.round(num(s.bars, 4, 1, 8)),
      tracks: Array.isArray(s.tracks) ? s.tracks.filter((x): x is string => typeof x === 'string' && trackIds.has(x)).slice(0, 32) : [],
      patterns, vel: num(s.vel, 1, 0.3, 1.3),
    });
  }
  return out;
}
function cleanLanes(raw: unknown, trackIds: Set<string>): AutomationLane[] {
  if (!Array.isArray(raw)) return [];
  const out: AutomationLane[] = [];
  for (const l of raw.slice(0, 32)) {
    if (!isObj(l) || typeof l.id !== 'string' || !ID_RE.test(l.id)) continue;
    const param = AUTOMATION_PARAMS.find((x) => x === l.param);
    if (!param) continue;
    const trackId = typeof l.trackId === 'string' ? l.trackId : '';
    if (param !== 'master' && !trackIds.has(trackId)) continue;
    const pts = Array.isArray(l.points) ? l.points.slice(0, 256).filter(isObj).map((p) => ({
      t: num(p.t, 0, 0, 100000),
      v: param === 'filter' ? num(p.v, 8000, 20, 20000) : num(p.v, 1, 0, 1.5),
    })).sort((a, b) => a.t - b.t) : [];
    if (pts.length) out.push({ id: l.id, param, trackId: param === 'master' ? '' : trackId, points: pts });
  }
  return out;
}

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
    extra: Array.isArray(raw.extra) ? raw.extra.slice(0, 5).map((x) => Math.round(num(x, 0, 1, 24))).filter((x) => x > 0) : [],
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
      mixer: cleanMixer(t.mixer),
      ...(typeof t.sampleId === 'string' && /^[\w-]{1,64}$/.test(t.sampleId) ? { sampleId: t.sampleId } : {}),
      ...(Array.isArray(t.slices) ? { slices: t.slices.slice(0, 64).map((x) => num(x, 0, 0, 3600)).sort((a, b) => a - b) } : {}),
      ...(t.loop === true ? { loop: true } : {}),
      ...(t.voice === 'synth' ? { patch: cleanPatch(t.patch) } : {}),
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

  const fxr = isObj(raw.fx) ? raw.fx : {};
  const rv = isObj(fxr.reverb) ? fxr.reverb : {};
  const dl = isObj(fxr.delay) ? fxr.delay : {};
  const dfx = defaultFx();
  const fx = {
    reverb: { decay: num(rv.decay, dfx.reverb.decay, 0.3, 6), level: num(rv.level, dfx.reverb.level, 0, 1) },
    delay: {
      division: (['4n', '8n', '8nd', '16n'] as const).find((x) => x === dl.division) ?? dfx.delay.division,
      feedback: num(dl.feedback, dfx.delay.feedback, 0, 0.9), level: num(dl.level, dfx.delay.level, 0, 1),
    },
  };
  const trackIds = new Set(tracks.map((t) => t.id));
  const padsRaw = Array.isArray(raw.pads) ? raw.pads : [];
  const pads: Pad[] = padsRaw.length === 0 ? defaultPads(tracks, Math.round(num(key.root, 0, 0, 11))) : Array.from({ length: 16 }, (_, i) => {
    const r = padsRaw[i];
    const tid = isObj(r) && typeof r.trackId === 'string' && trackIds.has(r.trackId) ? r.trackId : null;
    return { trackId: tid, note: Math.round(num(isObj(r) ? r.note : 36, 36, 0, 127)) };
  });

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
      fx,
      pads,
      arrangement: cleanSections(raw.arrangement, trackIds),
      automation: cleanLanes(raw.automation, trackIds),
      seed: Math.floor(num(raw.seed, 1, 0, 4294967295)),
      key: { root: Math.round(num(key.root, 0, 0, 11)), scale },
      masterVolume: num(raw.masterVolume, 0.8, 0, 1),
      engine: raw.engine === 'manual' || raw.engine === 'ai' ? raw.engine : 'local',
      tracks,
    },
  };
}
