import { hashString, mulberry32, type Rng } from './rng';
import { SCALES, clamp } from './theory';
import { defaultStep, type Project, type Section, type SectionKind, type Step, type Track } from './types';

/**
 * Smart Beat Evolution: musikalisch begründete, deterministische Varianten (kein freies Würfeln).
 * Regeln: Betonungen (Downbeats, Backbeat) bleiben, Variation passiert auf schwachen Zählzeiten;
 * Fills nur im letzten Takt eines Abschnitts; Melodien bewegen sich nur in Nachbartönen der Skala.
 * Gesperrte Spuren werden nie verändert.
 */

const cloneSteps = (s: Step[]): Step[] => s.map((x) => ({ ...x, extra: [...x.extra] }));
export const tile = (steps: Step[], n: number): Step[] => Array.from({ length: n }, (_, i) => ({ ...steps[i % steps.length], extra: [...steps[i % steps.length].extra] }));
const hit = (vel: number, over: Partial<Step> = {}): Step => ({ ...defaultStep(), on: true, vel, ...over });

/** Variation eines Patterns. amount 0..1. Behält starke Positionen, ändert schwache. */
export function variation(t: Track, steps: Step[], rng: Rng, amount: number, rootPc: number, scale: keyof typeof SCALES): Step[] {
  const out = cloneSteps(steps);
  const n = out.length;
  if (t.kind === 'drum') {
    for (let i = 0; i < n; i++) {
      const pos = i % 16;
      const strong = pos % 4 === 0;
      const s = out[i];
      switch (t.voice) {
        case 'kick':
          // Synkopen-Kicks auf schwachen 16teln dazu, Backbeat-Positionen (4, 12) bleiben frei
          if (!s.on && !strong && pos !== 4 && pos !== 12 && [3, 7, 10, 11, 14].includes(pos) && rng() < 0.28 * amount) out[i] = hit(0.7 + rng() * 0.15);
          else if (s.on && !strong && rng() < 0.18 * amount) out[i] = { ...s, on: false };
          break;
        case 'snare': case 'clap':
          // Backbeat bleibt; Ghost-Notes leise vor/nach Backbeat
          if (!s.on && [7, 9, 13, 15].includes(pos) && rng() < 0.2 * amount) out[i] = hit(0.28 + rng() * 0.12, { prob: 0.8 });
          break;
        case 'hatC': case 'hatO':
          if (s.on && !strong && rng() < 0.3 * amount) out[i] = { ...s, ratchet: rng() < 0.5 ? 2 : 3, vel: clamp(s.vel * 0.9, 0.2, 1) };
          else if (!s.on && !strong && rng() < 0.22 * amount) out[i] = hit(0.35 + rng() * 0.2);
          else if (s.on && !strong && rng() < 0.12 * amount) out[i] = { ...s, on: false };
          break;
        default:
          if (!s.on && !strong && rng() < 0.2 * amount) out[i] = hit(0.4 + rng() * 0.3);
          else if (s.on && rng() < 0.12 * amount) out[i] = { ...s, on: false };
      }
    }
  } else if (t.kind === 'bass' || t.kind === 'melody') {
    const sc: readonly number[] = SCALES[scale];
    const inScale = (m: number) => sc.includes((((m - rootPc) % 12) + 12) % 12);
    for (let i = 0; i < n; i++) {
      const s = out[i];
      if (!s.on) continue;
      const barStart = i % 16 === 0;
      if (barStart) continue; // erste Note jedes Takts bleibt (Harmonie/Wurzel)
      if (rng() < 0.35 * amount) {
        // Nachbarton der Skala (±1 Stufe) bzw. bei Bass Oktavsprung
        if (t.kind === 'bass' && rng() < 0.4) out[i] = { ...s, note: s.note + (s.note > 44 ? -12 : 12) };
        else {
          let m = s.note;
          const dir = rng() < 0.5 ? -1 : 1;
          for (let k = 0; k < 4; k++) { m += dir; if (inScale(m)) break; }
          if (inScale(m)) out[i] = { ...s, note: clamp(m, 24, 96) };
        }
      }
    }
  }
  return out;
}

/** Drum-Fill für den letzten Takt (16 Steps ab `from`): Snare-/Clap-Wirbel, Hat-Ratchets, Kick-Pause. intensity 0..1. */
export function fillBar(t: Track, steps: Step[], from: number, rng: Rng, intensity: number): Step[] {
  const out = cloneSteps(steps);
  if (t.kind !== 'drum') return out;
  const set = (i: number, s: Step) => { if (from + i < out.length) out[from + i] = s; };
  switch (t.voice) {
    case 'snare': case 'clap': {
      const start = intensity > 0.6 ? 8 : 12;
      for (let i = start; i < 16; i++) {
        if (i % (intensity > 0.6 ? 1 : 2) === 0 || i >= 14) set(i, hit(clamp(0.45 + ((i - start) / (16 - start)) * 0.5, 0.3, 1), { ratchet: i >= 14 && intensity > 0.4 ? 2 : 1 }));
      }
      break;
    }
    case 'hatC': case 'hatO':
      for (let i = 10; i < 16; i++) set(i, hit(clamp(0.4 + (i - 10) * 0.08, 0.3, 0.95), { ratchet: i >= 13 ? 3 : 2 }));
      if (t.voice === 'hatO') for (let i = 10; i < 16; i++) set(i, { ...defaultStep() });
      break;
    case 'kick':
      // Pause kurz vor dem nächsten Abschnitt: Spannung durch Weglassen
      for (let i = 13; i < 16; i++) set(i, { ...defaultStep() });
      break;
    case 'perc':
      for (let i = 8; i < 16; i += 2) if (rng() < 0.4 + 0.5 * intensity) set(i, hit(0.5 + rng() * 0.3));
      break;
  }
  return out;
}

/** Build-up-Pattern: Snare-Wirbel, der Takt für Takt dichter wird (Achtel → Sechzehntel → Ratchets), Hats ab Mitte ratcheted. */
function buildBars(t: Track, base: Step[], bars: number): Step[] {
  const out = tile(base, bars * 16);
  if (t.kind !== 'drum') return out;
  for (let b = 0; b < bars; b++) {
    const k = bars === 1 ? 1 : b / (bars - 1); // 0..1
    const from = b * 16;
    if (t.voice === 'snare' || t.voice === 'clap') {
      const every = k < 0.34 ? 4 : k < 0.67 ? 2 : 1;
      for (let i = 0; i < 16; i++) out[from + i] = i % every === 0 ? hit(clamp(0.4 + k * 0.5 + (i / 16) * 0.1, 0.3, 1)) : { ...defaultStep() };
      if (k > 0.8) out[from + 15] = hit(1, { ratchet: 3 });
    }
    if (t.voice === 'hatC') for (let i = 0; i < 16; i++) if (out[from + i].on && k > 0.4) out[from + i] = { ...out[from + i], ratchet: k > 0.75 ? 3 : 2 };
    if (t.voice === 'kick' && k > 0.67) for (let i = 0; i < 16; i += 2) out[from + i] = hit(0.8);
  }
  return out;
}

export interface Roles { kick: Track[]; backbeat: Track[]; hats: Track[]; perc: Track[]; bass: Track[]; lead: Track[]; pad: Track[]; sample: Track[] }
export function rolesOf(tracks: Track[]): Roles {
  const r: Roles = { kick: [], backbeat: [], hats: [], perc: [], bass: [], lead: [], pad: [], sample: [] };
  for (const t of tracks) {
    if (t.kind === 'bass') r.bass.push(t);
    else if (t.kind === 'sample') r.sample.push(t);
    else if (t.kind === 'melody') (t.voice === 'pad' ? r.pad : r.lead).push(t);
    else if (t.voice === 'kick') r.kick.push(t);
    else if (t.voice === 'snare' || t.voice === 'clap') r.backbeat.push(t);
    else if (t.voice === 'hatC' || t.voice === 'hatO') r.hats.push(t);
    else r.perc.push(t);
  }
  return r;
}

interface Spec { kind: SectionKind; bars: number; vel: number; /** welche Rollen spielen */ roles: (keyof Roles)[]; /** Variationsstärke 0..1 */ varAmt: number; fill: number; build?: boolean }

const TEMPLATES: Record<string, Spec[]> = {
  standard: [
    { kind: 'intro', bars: 4, vel: 0.75, roles: ['pad', 'lead', 'hats'], varAmt: 0, fill: 0 },
    { kind: 'verse', bars: 8, vel: 0.9, roles: ['kick', 'backbeat', 'hats', 'bass', 'perc'], varAmt: 0.25, fill: 0.4 },
    { kind: 'prehook', bars: 4, vel: 0.95, roles: ['kick', 'backbeat', 'hats', 'bass', 'pad'], varAmt: 0.4, fill: 0.7 },
    { kind: 'hook', bars: 8, vel: 1.05, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.35, fill: 0.5 },
    { kind: 'verse', bars: 8, vel: 0.9, roles: ['kick', 'backbeat', 'hats', 'bass', 'perc', 'lead'], varAmt: 0.45, fill: 0.5 },
    { kind: 'hook', bars: 8, vel: 1.1, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.5, fill: 0.6 },
    { kind: 'bridge', bars: 4, vel: 0.8, roles: ['pad', 'lead', 'bass', 'kick'], varAmt: 0.3, fill: 0.3 },
    { kind: 'hook', bars: 8, vel: 1.1, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.6, fill: 0.7 },
    { kind: 'outro', bars: 4, vel: 0.7, roles: ['pad', 'lead', 'hats', 'bass'], varAmt: 0, fill: 0 },
  ],
  edm: [
    { kind: 'intro', bars: 8, vel: 0.8, roles: ['kick', 'hats', 'perc'], varAmt: 0.1, fill: 0.3 },
    { kind: 'buildup', bars: 4, vel: 0.95, roles: ['kick', 'backbeat', 'hats', 'pad', 'lead'], varAmt: 0.2, fill: 1, build: true },
    { kind: 'drop', bars: 8, vel: 1.15, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.3, fill: 0.6 },
    { kind: 'breakdown', bars: 8, vel: 0.7, roles: ['pad', 'lead'], varAmt: 0.2, fill: 0 },
    { kind: 'buildup', bars: 4, vel: 0.95, roles: ['kick', 'backbeat', 'hats', 'pad', 'lead'], varAmt: 0.2, fill: 1, build: true },
    { kind: 'drop', bars: 8, vel: 1.2, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.5, fill: 0.8 },
    { kind: 'outro', bars: 4, vel: 0.7, roles: ['kick', 'hats', 'perc'], varAmt: 0, fill: 0 },
  ],
  short: [
    { kind: 'intro', bars: 2, vel: 0.75, roles: ['pad', 'lead', 'hats'], varAmt: 0, fill: 0 },
    { kind: 'verse', bars: 4, vel: 0.9, roles: ['kick', 'backbeat', 'hats', 'bass', 'perc'], varAmt: 0.3, fill: 0.5 },
    { kind: 'hook', bars: 4, vel: 1.05, roles: ['kick', 'backbeat', 'hats', 'perc', 'bass', 'lead', 'pad', 'sample'], varAmt: 0.4, fill: 0.6 },
    { kind: 'outro', bars: 2, vel: 0.7, roles: ['pad', 'lead', 'hats'], varAmt: 0, fill: 0 },
  ],
};
export const TEMPLATE_NAMES = Object.keys(TEMPLATES);

/** Baut aus dem aktuellen Loop ein komplettes Arrangement. Gesperrte Spuren behalten ihre Original-Patterns in allen Abschnitten (spielen aber nach Abschnittsrolle). */
export function buildArrangement(p: Project, template = 'standard', seed = p.seed): Section[] {
  const spec = TEMPLATES[template] ?? TEMPLATES.standard;
  const roles = rolesOf(p.tracks);
  const sections: Section[] = [];
  const count: Record<string, number> = {};
  spec.forEach((sp, si) => {
    count[sp.kind] = (count[sp.kind] ?? 0) + 1;
    const rng = mulberry32((seed ^ hashString(`${sp.kind}${si}`)) >>> 0);
    const active = new Set<string>();
    for (const r of sp.roles) for (const t of roles[r]) active.add(t.id);
    // Instrumentenwechsel: bei mehreren Lead-Spuren spielt pro Abschnitt eine andere (Hooks: alle)
    if (roles.lead.length > 1 && sp.kind !== 'hook' && sp.kind !== 'drop' && sp.kind !== 'chorus') {
      const keep = roles.lead[(si) % roles.lead.length];
      for (const t of roles.lead) if (t.id !== keep.id) active.delete(t.id);
    }
    const bars = sp.bars;
    const patterns: Record<string, Step[]> = {};
    for (const t of p.tracks) {
      if (!active.has(t.id) || t.locked) continue;
      const full = tile(t.steps, bars * 16);
      let steps = full;
      if (sp.build) steps = buildBars(t, full, bars);
      else if (sp.varAmt > 0) steps = variation(t, full, rng, sp.varAmt, p.key.root, p.key.scale);
      if (sp.fill > 0 && !sp.build && t.kind === 'drum') steps = fillBar(t, steps, (bars - 1) * 16, rng, sp.fill);
      patterns[t.id] = steps;
    }
    const n = count[sp.kind];
    sections.push({
      id: `s${si + 1}`, kind: sp.kind, name: `${SECTION_NAME[sp.kind]}${spec.filter((x) => x.kind === sp.kind).length > 1 ? ` ${n}` : ''}`,
      bars, tracks: p.tracks.filter((t) => active.has(t.id)).map((t) => t.id), patterns, vel: sp.vel,
    });
  });
  return sections;
}
const SECTION_NAME: Record<SectionKind, string> = {
  intro: 'Intro', verse: 'Verse', prehook: 'Pre-Hook', hook: 'Hook', chorus: 'Chorus', bridge: 'Bridge', breakdown: 'Breakdown', buildup: 'Build-up', drop: 'Drop', outro: 'Outro',
};

/** Neue Variante nur für einen Abschnitt (ohne gesperrte Spuren). `drop`-Alternative: stärkere Variation + Fill. */
export function evolveSection(p: Project, sectionId: string, seed: number, amount = 0.5): { section: Section; changed: string[]; skipped: string[] } | null {
  const sec = p.arrangement.find((s) => s.id === sectionId);
  if (!sec) return null;
  const rng = mulberry32((seed ^ hashString(sectionId)) >>> 0);
  const patterns = { ...sec.patterns };
  const changed: string[] = [], skipped: string[] = [];
  for (const t of p.tracks) {
    if (!sec.tracks.includes(t.id)) continue;
    if (t.locked) { skipped.push(t.name); continue; }
    const cur = patterns[t.id] ?? tile(t.steps, sec.bars * 16);
    let next = variation(t, cur, rng, amount, p.key.root, p.key.scale);
    if (t.kind === 'drum' && sec.kind !== 'intro' && sec.kind !== 'outro' && sec.kind !== 'breakdown') next = fillBar(t, next, (sec.bars - 1) * 16, rng, 0.3 + amount * 0.6);
    patterns[t.id] = next;
    changed.push(t.name);
  }
  return { section: { ...sec, patterns }, changed, skipped };
}
