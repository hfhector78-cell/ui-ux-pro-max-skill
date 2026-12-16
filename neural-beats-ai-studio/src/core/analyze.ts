import { getGenre } from './genres';
import { SCALES } from './theory';
import type { Project } from './types';

export interface Finding { level: 'info' | 'warn'; text: string }

/** Regelbasierte Analyse messbarer Eigenschaften der Notendaten (keine Audioanalyse, keine KI). */
export function analyzeProject(p: Project): Finding[] {
  const out: Finding[] = [];
  const t = (id: string) => p.tracks.find((x) => x.id === id);
  const on = (id: string) => (t(id)?.steps ?? []).map((s) => s.on);
  const bars = Math.max(1, (p.tracks[0]?.steps.length ?? 16) / 16);
  const kick = on('kick'), snare = on('snare'), clap = on('clap');

  const kicks = kick.filter(Boolean).length;
  if (kicks / bars < 2) out.push({ level: 'warn', text: `Nur ${(kicks / bars).toFixed(1)} Kick-Hits pro Takt – das Fundament wirkt dünn.` });
  const back = [4, 8, 12].some((i) => snare[i] || clap[i]);
  if (!back) out.push({ level: 'warn', text: 'Kein Snare/Clap auf Schlag 2, 3 oder 4 – es fehlt der Backbeat.' });

  const bass = t('bass');
  if (bass && bass.steps.some((s) => s.on) && kicks > 0) {
    const bassOn = bass.steps.map((s) => s.on);
    const both = bassOn.filter((b, i) => b && kick[i]).length;
    if (both === 0) out.push({ level: 'warn', text: 'Bass und Kick treffen nie gleichzeitig – prüfe, ob der Bass die Kick ergänzt oder gegen sie arbeitet (Sidechain folgt in Phase 3).' });
    const clash = bass.steps.filter((s, i) => s.on && kick[i] && s.len > 4).length;
    if (clash > 0) out.push({ level: 'info', text: `${clash} lange Bassnoten starten genau auf der Kick – im Tiefbass kann das matschen; kürzere Noten oder Decay senken.` });
  }

  const hat = t('hatC');
  if (hat) {
    const hits = hat.steps.filter((s) => s.on);
    if (hits.length >= 8 && new Set(hits.map((s) => s.vel)).size === 1 && hits.every((s) => s.ratchet === 1)) {
      out.push({ level: 'info', text: 'Die Hi-Hats sind völlig gleichmäßig (gleiche Velocity, keine Rolls) – Humanize oder Rolls bringen Leben.' });
    }
  }
  const mel = t('melody');
  if (mel) {
    const sc: readonly number[] = SCALES[p.key.scale];
    const bad = mel.steps.filter((s) => s.on && !sc.includes((((s.note - p.key.root) % 12) + 12) % 12)).length;
    if (bad > 0) out.push({ level: 'info', text: `${bad} Melodietöne liegen außerhalb der Tonleiter – bewusst gesetzt oder Fehlgriff?` });
  }
  if (bars >= 2) {
    const same = p.tracks.filter((tr) => tr.kind === 'drum').every((tr) => {
      const a = tr.steps.slice(0, 16).map((s) => s.on).join('');
      return Array.from({ length: bars }, (_, b) => tr.steps.slice(b * 16, b * 16 + 16).map((s) => s.on).join('')).every((x) => x === a);
    });
    if (same) out.push({ level: 'info', text: 'Alle Takte der Drums sind identisch – ein Fill im letzten Takt schafft Spannung.' });
  }
  const dens = p.tracks.filter((x) => x.kind === 'drum').reduce((a, x) => a + x.steps.filter((s) => s.on).length, 0) / bars;
  if (dens > 60) out.push({ level: 'info', text: `Sehr dichte Drums (${dens.toFixed(0)} Hits/Takt) – lass Raum zum Atmen.` });
  const kv = t('kick')?.volume ?? 0, hv = Math.max(t('hatC')?.volume ?? 0, t('hatO')?.volume ?? 0);
  if (hv > kv) out.push({ level: 'warn', text: 'Hi-Hats sind lauter eingestellt als die Kick.' });
  const g = getGenre(p.genre);
  if (p.genre !== 'fusion' && (p.bpm < g.bpm[0] - 10 || p.bpm > g.bpm[1] + 10)) out.push({ level: 'info', text: `${p.bpm} BPM liegt außerhalb des typischen ${g.label}-Bereichs (${g.bpm[0]}–${g.bpm[1]}).` });
  if (out.length === 0) out.push({ level: 'info', text: 'Keine auffälligen Probleme in den Notendaten gefunden.' });
  return out;
}
