import { analyzeProject } from './analyze';
import { listGenres } from './genres';
import { clamp } from './theory';
import type { Action } from './actions';
import { DNA_KEYS, type Dna, type Project } from './types';

export interface ProducerResult { reply: string; actions: Action[] }

const DRUMS = ['kick', 'snare', 'clap', 'hatC', 'hatO', 'perc'];
const GENRE_WORDS: Record<string, string[]> = {
  trap: ['trap'], drill: ['drill'], boombap: ['boom bap', 'boombap', 'boom-bap'], phonk: ['phonk'], lofi: ['lo-fi', 'lofi', 'lo fi'],
  house: ['house'], techno: ['techno'], dnb: ['drum and bass', 'drum & bass', 'dnb', "drum'n'bass"], reggaeton: ['reggaeton'], afrobeat: ['afrobeat'], oriental: ['oriental', 'orient'],
};

/** Verschiebt DNA-Regler relativ zum Ist-Wert. */
const bump = (p: Project, delta: Partial<Dna>): Partial<Dna> =>
  Object.fromEntries(DNA_KEYS.filter((k) => delta[k] !== undefined).map((k) => [k, clamp(p.dna[k] + (delta[k] ?? 0), 0, 100)]));

/**
 * Lokaler, regelbasierter „Producer“ (Offline-Modus): versteht eine feste Menge deutscher/englischer Schlüsselwörter.
 * Kein Sprachmodell – unbekannte Befehle werden ehrlich als nicht verstanden gemeldet.
 */
export function localProducer(text: string, p: Project): ProducerResult {
  const q = text.toLowerCase();
  const has = (...w: string[]) => w.some((x) => q.includes(x));
  const actions: Action[] = [];
  const notes: string[] = [];

  if (has('analysiere', 'analyse', 'analyze', 'verbesserungs', 'feedback')) {
    const f = analyzeProject(p);
    return { reply: 'Analyse der Notendaten (lokal, regelbasiert):\n' + f.map((x) => `${x.level === 'warn' ? '⚠' : '•'} ${x.text}`).join('\n'), actions: [] };
  }

  const scope: string[] | undefined = has('nur drums', 'ausschließlich die drums', 'ausschliesslich die drums', 'only drums', 'nur die drums', 'verändere die drums') ? DRUMS
    : has('nur bass', 'nur den bass', 'only bass') ? ['bass']
    : has('nur melodie', 'nur die melodie', 'only melody') ? ['melody'] : undefined;

  const bpm = /(\d{2,3})\s*bpm/.exec(q);
  const bpmVal = bpm ? clamp(+bpm[1], 40, 300) : undefined;

  // Genres (mit optionalen Prozentangaben => Fusion)
  const found: { id: string; w?: number }[] = [];
  for (const g of listGenres()) {
    const word = GENRE_WORDS[g.id]?.find((w) => q.includes(w));
    if (!word) continue;
    const i = q.indexOf(word);
    const before = /(\d{1,3})\s*%\s*$/.exec(q.slice(Math.max(0, i - 8), i));
    const after = /^\s*(\d{1,3})\s*%/.exec(q.slice(i + word.length));
    found.push({ id: g.id, w: before ? +before[1] : after ? +after[1] : undefined });
  }
  const create = has('erstelle', 'erzeuge', 'mach einen', 'mache einen', 'generiere', 'create', 'neuen beat', 'neuer beat') || (found.length > 0 && !has('aggress', 'härter', 'haerter', 'komplex'));

  if (has('arrangement', 'komplette song', 'ganzen song', 'songstruktur', 'song daraus', 'full song', 'arrange')) {
    const template = has('edm', 'drop', 'build') ? 'edm' : has('kurz', 'short') ? 'short' : 'standard';
    return { reply: `Ich baue aus dem Loop ein Arrangement („${template}“) mit Abschnitten, Variationen und Fills. Gesperrte Spuren behalten ihr Original-Pattern.`, actions: [{ type: 'arrange', template }] };
  }
  if (has('weiterentwickel', 'evolve', 'evolution', 'abwechslungsreicher', 'mehr abwechslung') && p.arrangement.length > 0) {
    return { reply: 'Ich entwickle alle Abschnitte weiter: Betonungen bleiben, schwache Zählzeiten variieren, Fills im letzten Takt.', actions: [{ type: 'evolve', amount: 0.55 }] };
  }

  const dna: Partial<Dna> = {};
  const add = (d: Partial<Dna>) => { for (const k of DNA_KEYS) if (d[k] !== undefined) dna[k] = clamp((dna[k] ?? p.dna[k]) + (d[k] ?? 0), 0, 100); };
  if (has('düster', 'duester', 'dunkel', 'dark')) { add({ darkness: 35 }); notes.push('dunkler'); }
  if (has('hell', 'fröhlich', 'happy', 'bright')) { add({ darkness: -35, emotion: -10 }); notes.push('heller'); }
  if (has('emotional', 'traurig', 'melanchol')) { add({ emotion: 35, melodic: 20 }); notes.push('emotionaler'); }
  if (has('aggressiv', 'härter', 'haerter', 'hart ', 'drop')) { add({ aggression: 30, energy: 20 }); notes.push('härter'); }
  if (has('komplex', 'abwechslung', 'variation', 'vielfältig')) { add({ complexity: 25, experimental: 10 }); notes.push('komplexer'); }
  if (has('minimal', 'einfacher', 'reduziert')) { add({ minimal: 35 }); notes.push('minimalistischer'); }
  if (has('atmosph', 'weit', 'cinematic')) { add({ atmosphere: 35 }); notes.push('atmosphärischer'); }
  if (has('melodie', 'melody', 'piano', 'hook')) { add({ melodic: 25 }); }

  const bassWord = has('808', 'bass');
  const hatRolls = has('hi-hat', 'hihat', 'hi hat', 'hats') && has('roll', 'komplex', 'schnell');

  if (create && (found.length > 0 || has('neuen beat', 'neuer beat', 'beat'))) {
    const fusion = found.length ? Object.fromEntries(found.map((f) => [f.id, f.w ?? 100 / found.length])) : undefined;
    actions.push({ type: 'generate', fusion, bpm: bpmVal, dna, tracks: scope });
    notes.unshift(found.length > 1 ? `Fusion ${found.map((f) => `${f.id} ${Math.round(f.w ?? 100 / found.length)}%`).join(' / ')}` : found[0]?.id ?? 'neuer Beat');
  } else if (hatRolls) {
    actions.push({ type: 'generate', tracks: ['hatC', 'hatO'], dna: bump(p, { complexity: 25, experimental: 15, energy: 10 }) });
    notes.push('Hi-Hat-Rolls komplexer');
  } else if (bassWord && has('aggress', 'härter', 'haerter', 'dreckig', 'verzerr')) {
    const t = p.tracks.find((x) => x.id === 'bass');
    if (t) actions.push({ type: 'set_track', trackId: 'bass', params: { drive: clamp(t.params.drive + 0.25, 0, 1), decay: clamp(t.params.decay * 1.1, 0.25, 2) }, volume: clamp(t.volume + 0.05, 0, 1) });
    notes.push('Bass aggressiver (mehr Sättigung)');
  } else if (has('groove')) {
    actions.push({ type: 'humanize', amount: 0.7, tracks: scope });
    notes.push('Groove verbessert (Humanize + Swing)');
  } else if (has('melodie', 'piano', 'hook') && has('erstelle', 'erzeuge', 'neue', 'passende', 'austausch')) {
    actions.push({ type: 'generate', tracks: ['melody'], dna: { ...dna } });
    if (has('piano')) actions.push({ type: 'set_track', trackId: 'melody', voice: 'keys' });
    notes.push('neue Melodie');
  } else if (Object.keys(dna).length > 0 || scope) {
    actions.push({ type: 'generate', tracks: scope, dna });
  } else if (bpmVal) {
    actions.push({ type: 'set_params', bpm: bpmVal });
  }
  if (bpmVal && !actions.some((a) => (a.type === 'generate' && a.bpm) || a.type === 'set_params')) actions.push({ type: 'set_params', bpm: bpmVal });

  if (actions.length === 0) {
    return { reply: 'Das habe ich lokal nicht verstanden (die lokale Engine kennt nur feste Schlüsselwörter, kein Sprachmodell). Beispiele: „Erstelle einen düsteren Trap Beat mit 140 BPM“, „50% Trap 30% Techno 20% Oriental“, „Mach die 808 aggressiver“, „Erstelle komplexere Hi-Hat-Rolls“, „Verändere ausschließlich die Drums“, „Verbessere den Groove“, „Analysiere meinen Beat“. Mit Claude-Backend (Phase 2, API-Schlüssel nötig) sind freie Formulierungen möglich.', actions };
  }
  return { reply: `Lokal umgesetzt: ${notes.join(', ') || 'Änderung'}${bpmVal ? ` · ${bpmVal} BPM` : ''}. Gesperrte Spuren bleiben unverändert.`, actions };
}
