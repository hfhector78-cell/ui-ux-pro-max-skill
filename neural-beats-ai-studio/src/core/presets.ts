import { cleanPatch, designFromText, type SynthPatch } from './synthPatch';
import { cleanMixer, validateProject } from './validate';
import { DNA_KEYS, defaultDna, defaultMixer, type Dna, type Mixer, type Project } from './types';

/** Preset-Verwaltung: Presets sind reine, validierte Daten; Anwenden respektiert Track-Locks. */
export const PRESET_KINDS = ['patch', 'mixer', 'dna', 'project'] as const;
export type PresetKind = (typeof PRESET_KINDS)[number];
export const KIND_LABEL: Record<PresetKind, string> = { patch: 'Klang (Synth-Patch)', mixer: 'Mixer-Kanal', dna: 'Beat DNA + Fusion', project: 'Ganzes Projekt' };

export interface DnaPresetData { dna: Dna; fusion: Record<string, number> }
export type PresetData = SynthPatch | Mixer | DnaPresetData | Project;

export interface Preset {
  id: string;
  kind: PresetKind;
  name: string;
  created: number;
  /** Mitgelieferte Presets sind schreibgeschützt. */
  factory: boolean;
  data: PresetData;
}

const ID_RE = /^[\w:-]{1,64}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanName = (n: unknown): string => String(n ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 48);

function cleanDnaData(raw: unknown): DnaPresetData {
  const r = isObj(raw) ? raw : {};
  const dna = defaultDna();
  const src = isObj(r.dna) ? r.dna : {};
  for (const k of DNA_KEYS) { const v = Number(src[k]); dna[k] = Number.isFinite(v) ? Math.round(Math.min(100, Math.max(0, v))) : 50; }
  const fusion: Record<string, number> = {};
  if (isObj(r.fusion)) for (const [g, w] of Object.entries(r.fusion).slice(0, 32)) { const v = Number(w); if (/^[a-z0-9_-]{1,24}$/.test(g) && Number.isFinite(v) && v > 0) fusion[g] = Math.min(100, v); }
  return { dna, fusion };
}

/** Validiert/klemmt ein unbekanntes Preset-Objekt (Import, IndexedDB). `null` = unbrauchbar. Importierte Presets sind nie `factory`. */
export function cleanPreset(raw: unknown): Preset | null {
  if (!isObj(raw) || !PRESET_KINDS.includes(raw.kind as PresetKind)) return null;
  const kind = raw.kind as PresetKind;
  const name = cleanName(raw.name);
  const id = typeof raw.id === 'string' && ID_RE.test(raw.id) && !raw.id.startsWith('factory:') ? raw.id : '';
  if (!name || !id) return null;
  let data: PresetData;
  if (kind === 'patch') data = cleanPatch(raw.data);
  else if (kind === 'mixer') data = cleanMixer(raw.data);
  else if (kind === 'dna') {
    data = cleanDnaData(raw.data);
    if (Object.keys((data as DnaPresetData).fusion).length === 0) (data as DnaPresetData).fusion = {};
  } else {
    const v = validateProject(raw.data);
    if (!v.ok) return null;
    data = v.project;
  }
  const created = Number(raw.created);
  return { id, kind, name, created: Number.isFinite(created) ? created : 0, factory: false, data };
}

const uid = (): string => `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Erzeugt ein Preset aus dem aktuellen Projektzustand. String = Fehlermeldung. */
export function capturePreset(kind: PresetKind, name: string, project: Project, trackId: string): Preset | string {
  const n = cleanName(name);
  if (!n) return 'Bitte einen Namen eingeben.';
  const track = project.tracks.find((t) => t.id === trackId);
  let data: PresetData;
  if (kind === 'patch') {
    if (!track?.patch || track.voice !== 'synth') return 'Die aktive Spur ist keine Synth-Spur – Patches gibt es nur für Spuren aus dem Sound Designer.';
    data = cleanPatch(track.patch);
  } else if (kind === 'mixer') {
    if (!track) return 'Keine aktive Spur.';
    data = cleanMixer(track.mixer);
  } else if (kind === 'dna') {
    data = cleanDnaData({ dna: project.dna, fusion: project.fusion });
  } else {
    const v = validateProject(JSON.parse(JSON.stringify(project)));
    if (!v.ok) return 'Projekt ist ungültig und kann nicht als Preset gespeichert werden.';
    data = v.project;
  }
  return { id: uid(), kind, name: n, created: Date.now(), factory: false, data };
}

export interface ApplyResult { project: Project; log: string }

/** Wendet ein Preset an. Gesperrte Spuren werden nicht verändert; das Ergebnis meldet, was passiert ist. */
export function applyPreset(project: Project, preset: Preset, trackId: string): ApplyResult {
  const track = project.tracks.find((t) => t.id === trackId);
  if (preset.kind === 'dna') {
    const d = preset.data as DnaPresetData;
    const fusion = Object.keys(d.fusion).length ? { ...d.fusion } : project.fusion;
    return { project: { ...project, dna: { ...d.dna }, fusion }, log: `Beat DNA „${preset.name}“ gesetzt – „Neu erzeugen“ im Tab „DNA & Fusion“ wendet sie auf unverriegelte Spuren an` };
  }
  if (preset.kind === 'project') {
    const v = validateProject(preset.data);
    return v.ok ? { project: v.project, log: `Projekt „${preset.name}“ geladen (Undo möglich)` } : { project, log: 'Projekt-Preset ist ungültig – nichts geändert' };
  }
  if (!track) return { project, log: 'Keine aktive Spur – nichts geändert' };
  if (track.locked) return { project, log: `Spur „${track.name}“ ist gesperrt – nicht verändert` };
  if (preset.kind === 'mixer') {
    return { project: { ...project, engine: 'manual', tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, mixer: cleanMixer(preset.data) } : t)) }, log: `Mixer-Preset „${preset.name}“ auf „${track.name}“ angewendet` };
  }
  if (track.kind === 'sample') return { project, log: 'Klang-Presets passen nicht auf Sample-Spuren – nichts geändert' };
  return { project: { ...project, engine: 'manual', tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, voice: 'synth' as const, patch: cleanPatch(preset.data) } : t)) }, log: `Klang „${preset.name}“ auf „${track.name}“ angewendet (Pattern unverändert)` };
}

// ---------- Import/Export ----------
const FORMAT = 'nb-presets';
export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;
export const MAX_PRESETS = 500;

export function exportPresets(list: Preset[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, presets: list.filter((p) => !p.factory) }, null, 2);
}

export function importPresets(json: string): { presets: Preset[]; skipped: number } | { error: string } {
  if (json.length > MAX_IMPORT_BYTES) return { error: 'Datei zu groß.' };
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return { error: 'Keine gültige JSON-Datei.' }; }
  if (!isObj(raw) || raw.format !== FORMAT || !Array.isArray(raw.presets)) return { error: 'Keine Preset-Datei (format „nb-presets“ erwartet).' };
  const presets: Preset[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const r of raw.presets.slice(0, MAX_PRESETS)) {
    const p = cleanPreset(r);
    if (!p || seen.has(p.id)) { skipped++; continue; }
    seen.add(p.id);
    presets.push(p);
  }
  skipped += Math.max(0, raw.presets.length - MAX_PRESETS);
  return { presets, skipped };
}

export function searchPresets(list: Preset[], query: string, kind?: PresetKind): Preset[] {
  const q = query.trim().toLowerCase();
  return list.filter((p) => (!kind || p.kind === kind) && (!q || p.name.toLowerCase().includes(q)));
}

// ---------- Werks-Presets ----------
const PATCH_EXAMPLES = ['Tiefe verzerrte 808', 'Warme analoge Bassline', 'Harte Techno-Kick', 'Metallische Snare', 'Atmosphärischer Synthesizer', 'Düsterer Bell-Sound', 'Cinematic Pad', 'Kurze aggressive Percussion'];

type MixerInput = Partial<Omit<Mixer, 'eq' | 'comp' | 'filter'>> & { eq?: Partial<Mixer['eq']>; comp?: Partial<Mixer['comp']>; filter?: Partial<Mixer['filter']> };
const mixer = (m: MixerInput): Mixer => {
  const d = defaultMixer();
  return cleanMixer({ ...d, ...m, eq: { ...d.eq, ...m.eq }, comp: { ...d.comp, ...m.comp }, filter: { ...d.filter, ...m.filter } });
};
const dna = (o: Partial<Dna>): Dna => ({ ...defaultDna(), ...o });

export function factoryPresets(): Preset[] {
  const mk = (id: string, kind: PresetKind, name: string, data: PresetData): Preset => ({ id: `factory:${id}`, kind, name, created: 0, factory: true, data });
  return [
    ...PATCH_EXAMPLES.map((e, i) => { const r = designFromText(e); return mk(`patch-${i}`, 'patch', r.name || e, r.patch); }),
    mk('mix-punch', 'mixer', 'Punchy Drums', mixer({ comp: { on: true, threshold: -20, ratio: 4 }, eq: { low: 2, high: 2 }, limiter: true })),
    mk('mix-sub', 'mixer', 'Tight Sub-Bass', mixer({ filter: { type: 'lp', freq: 4000 }, eq: { low: 3, mid: -2 }, width: 0, sidechain: 0.6, comp: { on: true, threshold: -22, ratio: 3 } })),
    mk('mix-wide-pad', 'mixer', 'Weites Pad', mixer({ chorus: 0.4, width: 1.5, sendReverb: 0.45, filter: { type: 'hp', freq: 180 }, eq: { high: 1 } })),
    mk('mix-lofi', 'mixer', 'Lo-Fi Wärme', mixer({ filter: { type: 'lp', freq: 5500 }, dist: 0.2, eq: { high: -4, low: 1 }, chorus: 0.2 })),
    mk('mix-dub', 'mixer', 'Dub-Echo', mixer({ sendDelay: 0.5, sendReverb: 0.25, filter: { type: 'hp', freq: 250 } })),
    mk('dna-dark-trap', 'dna', 'Dunkler Trap', { dna: dna({ darkness: 85, aggression: 70, bass: 85, energy: 65, minimal: 60, atmosphere: 60 }), fusion: {} }),
    mk('dna-chill', 'dna', 'Chill & Emotional', { dna: dna({ energy: 25, aggression: 10, emotion: 85, melodic: 80, atmosphere: 75, groove: 65, natural: 70 }), fusion: {} }),
    mk('dna-banger', 'dna', 'Club-Banger', { dna: dna({ energy: 95, aggression: 75, bass: 80, groove: 80, complexity: 55, minimal: 25 }), fusion: {} }),
    mk('dna-minimal', 'dna', 'Minimal & Hypnotisch', { dna: dna({ minimal: 90, complexity: 15, energy: 55, groove: 70, experimental: 40, melodic: 30 }), fusion: {} }),
    mk('dna-experimental', 'dna', 'Experimentell', { dna: dna({ experimental: 90, complexity: 85, natural: 30, atmosphere: 70, minimal: 10 }), fusion: {} }),
  ];
}
