import { clamp } from './theory';

/**
 * Parametrischer Synthesizer-Patch (Sound Designer). Rein datenbasiert: Claude oder die lokale Regel-Engine erzeugen
 * PARAMETER, die der Web-Audio-Synth (audio/synth.ts) klingen lässt. Das ist KEINE neuronale Audioerzeugung.
 */
export const WAVES = ['sine', 'triangle', 'saw', 'square', 'fm', 'wavetable'] as const;
export type Wave = (typeof WAVES)[number];
export const TABLES = ['organ', 'bell', 'vowel', 'metal', 'glass', 'hollow'] as const;
export type TableName = (typeof TABLES)[number];
export const FILTERS = ['lp', 'hp', 'bp'] as const;
export const LFO_TARGETS = ['off', 'pitch', 'filter', 'amp'] as const;
export const NOISE_COLORS = ['white', 'dark', 'bright'] as const;

export interface SynthPatch {
  osc1: { wave: Wave; /** Oktaven −3..3 */ octave: number; /** Cent −100..100 */ detune: number };
  /** FM (nur wave 'fm'): Verhältnis Modulator/Träger, Index (Modulationstiefe), Abklingzeit des Index in s */
  fm: { ratio: number; index: number; decay: number };
  wavetable: { table: TableName };
  osc2: { on: boolean; wave: Exclude<Wave, 'fm' | 'wavetable'>; octave: number; detune: number; mix: number };
  sub: number;
  noise: { level: number; color: (typeof NOISE_COLORS)[number]; decay: number };
  amp: { a: number; d: number; s: number; r: number };
  filter: { type: (typeof FILTERS)[number]; cutoff: number; res: number; /** Hüllkurve in Oktaven (−4..6) */ env: number; envDecay: number };
  lfo: { target: (typeof LFO_TARGETS)[number]; rate: number; depth: number };
  pitchEnv: { /** Halbtöne −48..48 */ amount: number; decay: number };
  /** Portamento/Glide in s (nur melodisch relevant) */
  glide: number;
  /** MIDI-Grundton bei Drum-/One-Shot-Nutzung */
  pitch: number;
  /** Sättigung (tanh) und harte Verzerrung 0..1 */
  sat: number;
  dist: number;
  gain: number;
}

export const defaultPatch = (): SynthPatch => ({
  osc1: { wave: 'saw', octave: 0, detune: 0 },
  fm: { ratio: 2, index: 2, decay: 0.3 },
  wavetable: { table: 'organ' },
  osc2: { on: false, wave: 'saw', octave: 0, detune: 7, mix: 0.5 },
  sub: 0,
  noise: { level: 0, color: 'white', decay: 0.15 },
  amp: { a: 0.005, d: 0.3, s: 0.4, r: 0.2 },
  filter: { type: 'lp', cutoff: 4000, res: 1, env: 0, envDecay: 0.3 },
  lfo: { target: 'off', rate: 5, depth: 0 },
  pitchEnv: { amount: 0, decay: 0.05 },
  glide: 0,
  pitch: 48,
  sat: 0,
  dist: 0,
  gain: 0.8,
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fb: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb);
const pickOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.find((x) => x === v) ?? fb);

/** Validiert/klemmt einen untrusted Patch (Claude-Antwort, Projektdatei). Schützt vor extremen Audioparametern. */
export function cleanPatch(raw: unknown): SynthPatch {
  const d = defaultPatch();
  if (!isObj(raw)) return d;
  const o1 = isObj(raw.osc1) ? raw.osc1 : {}, fm = isObj(raw.fm) ? raw.fm : {}, wt = isObj(raw.wavetable) ? raw.wavetable : {};
  const o2 = isObj(raw.osc2) ? raw.osc2 : {}, nz = isObj(raw.noise) ? raw.noise : {}, am = isObj(raw.amp) ? raw.amp : {};
  const fl = isObj(raw.filter) ? raw.filter : {}, lf = isObj(raw.lfo) ? raw.lfo : {}, pe = isObj(raw.pitchEnv) ? raw.pitchEnv : {};
  return {
    osc1: { wave: pickOf(o1.wave, WAVES, d.osc1.wave), octave: Math.round(num(o1.octave, 0, -3, 3)), detune: num(o1.detune, 0, -100, 100) },
    fm: { ratio: num(fm.ratio, d.fm.ratio, 0.25, 16), index: num(fm.index, d.fm.index, 0, 12), decay: num(fm.decay, d.fm.decay, 0.01, 3) },
    wavetable: { table: pickOf(wt.table, TABLES, d.wavetable.table) },
    osc2: {
      on: o2.on === true, wave: pickOf(o2.wave, ['sine', 'triangle', 'saw', 'square'] as const, 'saw'),
      octave: Math.round(num(o2.octave, 0, -3, 3)), detune: num(o2.detune, d.osc2.detune, -100, 100), mix: num(o2.mix, 0.5, 0, 1),
    },
    sub: num(raw.sub, 0, 0, 1),
    noise: { level: num(nz.level, 0, 0, 1), color: pickOf(nz.color, NOISE_COLORS, 'white'), decay: num(nz.decay, d.noise.decay, 0.01, 3) },
    amp: { a: num(am.a, d.amp.a, 0.001, 4), d: num(am.d, d.amp.d, 0.01, 4), s: num(am.s, d.amp.s, 0, 1), r: num(am.r, d.amp.r, 0.01, 6) },
    filter: {
      type: pickOf(fl.type, FILTERS, 'lp'), cutoff: num(fl.cutoff, d.filter.cutoff, 40, 18000), res: num(fl.res, 1, 0.3, 18),
      env: num(fl.env, 0, -4, 6), envDecay: num(fl.envDecay, d.filter.envDecay, 0.02, 4),
    },
    lfo: { target: pickOf(lf.target, LFO_TARGETS, 'off'), rate: num(lf.rate, 5, 0.05, 30), depth: num(lf.depth, 0, 0, 1) },
    pitchEnv: { amount: num(pe.amount, 0, -48, 48), decay: num(pe.decay, d.pitchEnv.decay, 0.005, 2) },
    glide: num(raw.glide, 0, 0, 1),
    pitch: Math.round(num(raw.pitch, d.pitch, 12, 96)),
    sat: num(raw.sat, 0, 0, 1),
    dist: num(raw.dist, 0, 0, 1),
    gain: num(raw.gain, d.gain, 0.05, 1),
  };
}

/** Harmonische Amplituden (1 = Grundton) je Wavetable – nur Tabellen aus Eigenerzeugung, keine Fremddaten. */
export function tableHarmonics(name: TableName, n = 32): number[] {
  const h = new Array<number>(n).fill(0);
  for (let k = 1; k <= n; k++) {
    h[k - 1] = ((): number => {
      switch (name) {
        case 'organ': return [1, 0.6, 0.45, 0, 0.3, 0, 0.2, 0, 0.12][k - 1] ?? 0;
        case 'bell': return [1, 0, 0.5, 0, 0, 0.35, 0, 0.45, 0, 0, 0.2, 0, 0.15][k - 1] ?? 0;
        case 'vowel': return (1 / k) * (Math.exp(-((k - 3) ** 2) / 2) * 2 + Math.exp(-((k - 9) ** 2) / 3) * 1.2 + 0.1);
        case 'metal': return k % 2 === 1 ? 1 / Math.sqrt(k) : (k % 3 === 0 ? 0.6 / Math.sqrt(k) : 0.1);
        case 'glass': return k <= 6 ? 1 / (k * k) + (k === 5 ? 0.3 : 0) : 0.02 / k;
        case 'hollow': return k % 2 === 1 ? 1 / k : 0;
      }
    })();
  }
  return h;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text → Patch (lokal, regelbasiert)

export interface DesignResult { patch: SynthPatch; name: string; kind: 'drum' | 'bass' | 'melody'; rules: string[] }

const has = (q: string, ...w: string[]) => w.some((x) => q.includes(x));

/**
 * Wandelt eine Beschreibung in Synth-Parameter um: Archetyp (808, Kick, Snare, Bass, Pad, Bell, Percussion, Lead …) +
 * Modifikatoren (tief, hart, warm, dunkel, metallisch, kurz, cinematic …). Kein Sprachmodell – unbekannte Wörter
 * werden ignoriert und die angewendeten Regeln aufgelistet.
 */
export type ArchetypeHook = (text: string) => DesignResult | undefined;
let archetypeHook: ArchetypeHook | undefined;
/** Wird von der Plugin-Registry gesetzt (vermeidet zirkuläre Importe). */
export const setArchetypeHook = (h: ArchetypeHook | undefined): void => { archetypeHook = h; };

export function designFromText(text: string): DesignResult {
  const ext = archetypeHook?.(text);
  if (ext) return { ...ext, patch: cleanPatch(ext.patch) };
  const q = text.toLowerCase();
  const rules: string[] = [];
  const p = defaultPatch();
  let kind: DesignResult['kind'] = 'melody';
  let name = 'Synth';
  const rule = (s: string) => rules.push(s);

  // ---- Archetypen
  if (has(q, '808', 'sub bass', 'subbass')) {
    kind = 'bass'; name = '808';
    Object.assign(p, { pitch: 36, glide: 0.04, sat: 0.35, gain: 1 });
    p.osc1 = { wave: 'sine', octave: 0, detune: 0 }; p.amp = { a: 0.003, d: 1.1, s: 0.0, r: 0.25 };
    p.pitchEnv = { amount: 7, decay: 0.07 }; p.filter = { type: 'lp', cutoff: 900, res: 0.8, env: 0, envDecay: 0.3 };
    rule('Archetyp 808: Sinus, langer Decay, kurzer Pitch-Sweep, leichte Sättigung');
  } else if (has(q, 'kick', 'bassdrum', 'bass drum')) {
    kind = 'drum'; name = 'Kick';
    p.pitch = 36; p.osc1 = { wave: 'sine', octave: 0, detune: 0 }; p.amp = { a: 0.001, d: 0.32, s: 0, r: 0.05 };
    p.pitchEnv = { amount: 30, decay: 0.045 }; p.noise = { level: 0.12, color: 'bright', decay: 0.012 }; p.filter = { type: 'lp', cutoff: 5000, res: 0.8, env: 0, envDecay: 0.2 };
    rule('Archetyp Kick: Sinus mit schnellem Pitch-Fall + kurzer Klick (Rauschen)');
  } else if (has(q, 'snare')) {
    kind = 'drum'; name = 'Snare';
    p.pitch = 52; p.osc1 = { wave: 'triangle', octave: 0, detune: 0 }; p.amp = { a: 0.001, d: 0.2, s: 0, r: 0.06 };
    p.pitchEnv = { amount: 6, decay: 0.04 }; p.noise = { level: 0.85, color: 'bright', decay: 0.17 }; p.filter = { type: 'hp', cutoff: 400, res: 0.8, env: 0, envDecay: 0.1 };
    rule('Archetyp Snare: Dreieck-Körper + hochpass-gefiltertes Rauschen');
  } else if (has(q, 'hi-hat', 'hihat', 'hat')) {
    kind = 'drum'; name = 'Hat';
    p.pitch = 90; p.osc1 = { wave: 'square', octave: 1, detune: 0 }; p.osc2 = { on: true, wave: 'square', octave: 1, detune: 37, mix: 0.7 };
    p.amp = { a: 0.001, d: 0.06, s: 0, r: 0.03 }; p.noise = { level: 0.8, color: 'bright', decay: 0.05 }; p.filter = { type: 'hp', cutoff: 7000, res: 1, env: 0, envDecay: 0.1 };
    rule('Archetyp Hi-Hat: verstimmte Rechtecke + helles Rauschen, kurz');
  } else if (has(q, 'percussion', 'perc', 'tom', 'conga', 'rimshot')) {
    kind = 'drum'; name = 'Percussion';
    p.pitch = 62; p.osc1 = { wave: 'sine', octave: 0, detune: 0 }; p.amp = { a: 0.001, d: 0.12, s: 0, r: 0.04 };
    p.pitchEnv = { amount: 10, decay: 0.03 }; p.noise = { level: 0.3, color: 'white', decay: 0.04 }; p.filter = { type: 'bp', cutoff: 1800, res: 2, env: 0, envDecay: 0.1 };
    rule('Archetyp Percussion: kurzer Sinus-Hit mit Rausch-Anteil, Bandpass');
  } else if (has(q, 'bell', 'glocke', 'glockenspiel', 'chime')) {
    kind = 'melody'; name = 'Bell';
    p.osc1 = { wave: 'fm', octave: 1, detune: 0 }; p.fm = { ratio: 3.5, index: 3, decay: 0.8 }; p.amp = { a: 0.002, d: 1.6, s: 0, r: 0.8 };
    p.filter = { type: 'lp', cutoff: 9000, res: 0.8, env: 0, envDecay: 0.3 }; p.pitch = 72;
    rule('Archetyp Bell: FM mit nicht-ganzzahligem Verhältnis (3,5), langer Decay');
  } else if (has(q, 'pad', 'atmosph', 'ambient', 'cinematic', 'drone', 'flächen')) {
    kind = 'melody'; name = has(q, 'cinematic') ? 'Cinematic Pad' : 'Pad';
    p.osc1 = { wave: 'saw', octave: 0, detune: -8 }; p.osc2 = { on: true, wave: 'saw', octave: 0, detune: 8, mix: 0.9 };
    p.amp = { a: 0.9, d: 1, s: 0.8, r: 1.6 }; p.filter = { type: 'lp', cutoff: 1800, res: 1.2, env: 0, envDecay: 0.5 };
    p.lfo = { target: 'filter', rate: 0.25, depth: 0.35 }; p.sub = 0.2;
    rule('Archetyp Pad: zwei verstimmte Sägezähne, langsamer Einsatz, Filter-LFO');
  } else if (has(q, 'bass', 'bassline')) {
    kind = 'bass'; name = 'Bass';
    p.osc1 = { wave: 'saw', octave: -1, detune: 0 }; p.sub = 0.6; p.amp = { a: 0.004, d: 0.28, s: 0.5, r: 0.12 };
    p.filter = { type: 'lp', cutoff: 700, res: 3, env: 2, envDecay: 0.2 }; p.pitch = 36; p.glide = 0.03;
    rule('Archetyp Bass: Säge + Sub, Tiefpass mit Filterhüllkurve');
  } else if (has(q, 'pluck', 'zupf')) {
    kind = 'melody'; name = 'Pluck';
    p.osc1 = { wave: 'saw', octave: 0, detune: 0 }; p.osc2 = { on: true, wave: 'square', octave: 0, detune: 6, mix: 0.4 };
    p.amp = { a: 0.002, d: 0.22, s: 0, r: 0.1 }; p.filter = { type: 'lp', cutoff: 1500, res: 2, env: 3, envDecay: 0.15 };
    rule('Archetyp Pluck: kurze Hüllkurve, Filter-Sweep');
  } else if (has(q, 'organ', 'orgel', 'vowel', 'vokal', 'glas', 'glass')) {
    kind = 'melody'; name = 'Wavetable';
    p.osc1 = { wave: 'wavetable', octave: 0, detune: 0 }; p.wavetable = { table: has(q, 'vokal', 'vowel') ? 'vowel' : has(q, 'glas', 'glass') ? 'glass' : 'organ' };
    p.amp = { a: 0.02, d: 0.4, s: 0.7, r: 0.3 };
    rule(`Archetyp Wavetable (${p.wavetable.table})`);
  } else if (has(q, 'lead', 'synth', 'arp')) {
    kind = 'melody'; name = 'Lead';
    p.osc1 = { wave: 'saw', octave: 0, detune: -5 }; p.osc2 = { on: true, wave: 'square', octave: 0, detune: 5, mix: 0.5 };
    p.amp = { a: 0.01, d: 0.3, s: 0.6, r: 0.2 }; p.filter = { type: 'lp', cutoff: 3500, res: 2, env: 1.5, envDecay: 0.25 }; p.glide = 0.05;
    rule('Archetyp Lead: zwei Oszillatoren, Portamento');
  } else {
    rule('Kein Archetyp erkannt – neutraler Synth-Patch (Säge, Tiefpass)');
  }

  // ---- Modifikatoren
  const mod = (cond: boolean, s: string, fn: () => void) => { if (cond) { fn(); rule(s); } };
  mod(has(q, 'tief', 'deep', 'sub'), 'tief: eine Oktave runter, Cutoff gesenkt, Sub verstärkt', () => { p.osc1.octave = clamp(p.osc1.octave - 1, -3, 3); p.filter.cutoff *= 0.7; p.sub = clamp(p.sub + 0.3, 0, 1); if (kind === 'drum') p.pitch -= 7; });
  mod(has(q, 'hoch', 'high', 'hell', 'bright'), 'hell: Cutoff angehoben', () => { p.filter.cutoff = clamp(p.filter.cutoff * 1.8, 40, 18000); });
  mod(has(q, 'dunkel', 'düster', 'duester', 'dark', 'dunkler'), 'dunkel: Cutoff stark gesenkt, weniger Resonanz', () => { p.filter.cutoff *= 0.45; p.filter.res = Math.min(p.filter.res, 1.2); });
  mod(has(q, 'warm', 'analog'), 'warm: Tiefpass weicher, leichte Sättigung, minimale Verstimmung', () => { p.filter.cutoff = Math.min(p.filter.cutoff, 2500); p.sat = clamp(p.sat + 0.25, 0, 1); p.osc1.detune = p.osc1.detune || 4; });
  mod(has(q, 'verzerrt', 'distort', 'dirty', 'schmutzig', 'overdrive', 'crunch'), 'verzerrt: Sättigung + harte Verzerrung', () => { p.sat = clamp(p.sat + 0.4, 0, 1); p.dist = clamp(p.dist + 0.35, 0, 1); });
  mod(has(q, 'hart', 'hard', 'aggressiv', 'aggressive', 'punch', 'knall'), 'hart: schneller Einsatz, mehr Sättigung, stärkerer Pitch-Sweep', () => { p.amp.a = 0.001; p.sat = clamp(p.sat + 0.3, 0, 1); p.pitchEnv.amount = p.pitchEnv.amount * 1.3 + 2; p.filter.res = Math.min(18, p.filter.res + 1); });
  mod(has(q, 'weich', 'soft', 'sanft', 'smooth'), 'weich: langsamerer Einsatz, Cutoff gesenkt', () => { p.amp.a = Math.max(p.amp.a, 0.04); p.filter.cutoff *= 0.6; p.dist = 0; });
  mod(has(q, 'metall', 'metal', 'inharmon', 'klirr'), 'metallisch: FM mit inharmonischem Verhältnis, hoher Index', () => {
    if (p.osc1.wave !== 'wavetable') p.osc1.wave = 'fm';
    p.fm = { ratio: 2.76, index: 5.5, decay: Math.max(0.25, p.amp.d * 0.6) }; p.noise.level = clamp(p.noise.level + 0.1, 0, 1);
    p.filter.type = p.filter.type === 'hp' ? 'hp' : 'lp'; p.filter.cutoff = Math.max(p.filter.cutoff, 6000);
  });
  mod(has(q, 'kurz', 'short', 'tight', 'knackig'), 'kurz: Decay/Release verkürzt', () => { p.amp.d *= 0.4; p.amp.r *= 0.5; p.noise.decay *= 0.5; });
  mod(has(q, 'lang', 'long', 'ausklingend', 'sustain'), 'lang: Decay/Release verlängert', () => { p.amp.d *= 2; p.amp.r *= 2; if (p.amp.s === 0 && kind !== 'drum') p.amp.s = 0.3; });
  mod(has(q, 'cinematic', 'filmisch', 'episch', 'epic'), 'cinematic: langer Release, Filter-LFO, Sub', () => { p.amp.r = Math.max(p.amp.r, 2.2); p.amp.a = Math.max(p.amp.a, 0.5); p.lfo = { target: 'filter', rate: 0.15, depth: 0.4 }; p.sub = clamp(p.sub + 0.25, 0, 1); });
  mod(has(q, 'wobble', 'dubstep'), 'Wobble: Filter-LFO schnell und tief', () => { p.lfo = { target: 'filter', rate: 3, depth: 0.9 }; p.filter.res = Math.max(p.filter.res, 5); });
  mod(has(q, 'vibrato'), 'Vibrato: Pitch-LFO', () => { p.lfo = { target: 'pitch', rate: 5.5, depth: 0.25 }; });
  mod(has(q, 'rauschen', 'noise', 'luftig', 'breath'), 'Rauschanteil erhöht', () => { p.noise.level = clamp(p.noise.level + 0.35, 0, 1); });
  mod(has(q, 'breit', 'wide', 'fett', 'fat', 'supersaw'), 'breit/fett: zweiter Oszillator verstimmt', () => { p.osc2 = { on: true, wave: p.osc1.wave === 'sine' ? 'triangle' : p.osc2.wave, octave: 0, detune: 14, mix: 0.8 }; });
  mod(has(q, 'glide', 'portamento', 'slide'), 'Glide/Portamento aktiv', () => { p.glide = Math.max(p.glide, 0.12); });

  return { patch: cleanPatch(p), name, kind, rules };
}
