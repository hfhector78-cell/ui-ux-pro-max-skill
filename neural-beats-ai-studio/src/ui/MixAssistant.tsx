import { useState } from 'react';
import { renderProject } from '../audio/offline';
import { hasSong } from '../core/arrangement';
import { BANDS, adviseMix, measure, type AudioStats, type MixMeasurement, type Suggestion } from '../core/mixAnalysis';
import type { Project } from '../core/types';

interface Props { project: Project; onApply: (list: Suggestion[]) => void; setStatus: (s: string) => void }

const fmt = (v: number | null, d = 1) => (v === null || !Number.isFinite(v) ? '–' : v.toFixed(d));
const TARGETS = [{ v: -14, l: '−14 LUFS (Streaming)' }, { v: -9, l: '−9 LUFS (laut / Club)' }, { v: -16, l: '−16 LUFS (leise / Podcast-nah)' }];
const AREA: Record<Suggestion['area'], string> = { level: 'Pegel', frequency: 'Frequenzen', stereo: 'Stereo', dynamics: 'Dynamik', master: 'Master' };

export function MixAssistant({ project, onApply, setStatus }: Props) {
  const [target, setTarget] = useState(-14);
  const [busy, setBusy] = useState(false);
  const [m, setM] = useState<MixMeasurement | null>(null);
  const [prev, setPrev] = useState<AudioStats | null>(null);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [forProject, setForProject] = useState<Project | null>(null);
  const hasS = hasSong(project);
  const [scope, setScope] = useState<'song' | 'loop'>('song');
  const song = hasS && scope === 'song';
  const [progress, setProgress] = useState('');

  const analyze = async () => {
    setBusy(true); setStatus('Messe Mix (Offline-Render des Masters und jeder Spur)…');
    try {
      const o = { song, bars: 4, sampleRate: 44100 };
      const mix = await renderProject(project, o);
      const ch = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
      const tracks: MixMeasurement['tracks'] = {};
      let n = 0;
      for (const t of project.tracks) { setProgress(`Spur ${++n}/${project.tracks.length}: ${t.name}`); tracks[t.id] = measure(ch(await renderProject(project, { ...o, only: [t.id] })), 44100); }
      const next: MixMeasurement = { mix: measure(ch(mix), 44100), tracks };
      setPrev(m && forProject ? m.mix : null);
      setM(next); setForProject(project);
      const list = adviseMix(project, next, { targetLufs: target });
      setSel(Object.fromEntries(list.map((s) => [s.id, true])));
      setStatus(`Messung fertig · ${list.length} Vorschlag/Vorschläge (nichts wurde verändert)`);
    } catch (e) { setStatus(`Messung fehlgeschlagen: ${(e as Error).message}`); }
    finally { setBusy(false); setProgress(''); }
  };

  const stale = !!m && forProject !== project;
  const list = m ? adviseMix(project, m, { targetLufs: target }) : [];
  const chosen = list.filter((s) => sel[s.id] !== false);

  return (
    <div className="mixai">
      <h3>KI-Mixing &amp; Mastering-Assistent</h3>
      <p className="hint small">Der Assistent <b>misst</b> deinen Mix (Offline-Render von Master und jeder Spur: Peak, RMS, Lautheit nach ITU-R BS.1770 mit Gating, Frequenzbänder, Stereo-Korrelation, Clipping) und leitet daraus Vorschläge nach offenen Regeln ab. Das ist regelbasierte Signalanalyse, kein neuronales Modell. Nichts wird automatisch angewendet – jeder Vorschlag nennt seine Messwerte, ist einzeln abwählbar, wird als <b>ein</b> Undo-Schritt angewendet und lässt sich danach im Mixer von Hand ändern. Gesperrte Spuren bleiben unangetastet. Gemessen wird {song ? 'der ganze Song' : 'ein Loop von 4 Takten'}.</p>
      <div className="row">
        <label className="field">Ziel-Lautheit <select value={target} onChange={(e) => setTarget(+e.target.value)}>{TARGETS.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}</select></label>
        <button className="accent" disabled={busy} onClick={analyze}>{m ? 'Neu messen' : 'Mix messen'}</button>
        {hasS && <label className="field">Messen <select value={scope} onChange={(e) => setScope(e.target.value as 'song' | 'loop')}><option value="song">ganzer Song (langsamer)</option><option value="loop">Loop, 4 Takte</option></select></label>}
        {busy && <span className="hint">⏳ {progress || 'Master…'}</span>}
      </div>
      {m && (
        <>
          {stale && <p className="hint warn">⚠ Das Projekt wurde seit der Messung geändert – „Neu messen“ für aktuelle Werte.</p>}
          <div className="stats">
            <div><small>Lautheit</small><b>{fmt(m.mix.lufs)} LUFS</b>{prev && <i>vorher {fmt(prev.lufs)}</i>}</div>
            <div><small>Sample-Peak</small><b className={m.mix.peakDb > -0.5 ? 'bad' : ''}>{fmt(m.mix.peakDb)} dBFS</b>{prev && <i>vorher {fmt(prev.peakDb)}</i>}</div>
            <div><small>RMS</small><b>{fmt(m.mix.rmsDb)} dB</b></div>
            <div><small>Crest</small><b>{fmt(m.mix.crestDb)} dB</b></div>
            <div><small>Stereo-Korrelation</small><b>{fmt(m.mix.correlation, 2)}</b></div>
            <div><small>Clipping</small><b className={m.mix.clipped ? 'bad' : ''}>{m.mix.clipped} Samples</b></div>
          </div>
          <div className="bands" aria-label="Frequenzverteilung des Mixes">
            {BANDS.map((b) => {
              const v = m.mix.bands[b.id];
              const max = Math.max(...BANDS.map((x) => m.mix.bands[x.id]));
              return <div key={b.id} title={`${b.lo}–${b.hi} Hz: ${fmt(v)} dB`}><i style={{ height: `${Math.max(2, 100 - (max - v) * 3)}%` }} /><small>{b.label}</small></div>;
            })}
          </div>
          <table className="tracks"><thead><tr><th>Spur</th><th>RMS dB</th><th>Peak dBFS</th><th>&lt;120 Hz dB</th><th>Korr.</th></tr></thead>
            <tbody>{project.tracks.map((t) => { const s = m.tracks[t.id]; const low = 10 * Math.log10(10 ** (s.bands.sub / 10) + 10 ** (s.bands.bass / 10)); return <tr key={t.id}><td style={{ color: t.color }}>{t.name}{t.locked ? ' 🔒' : ''}</td><td>{fmt(s.rmsDb)}</td><td>{fmt(s.peakDb)}</td><td>{fmt(low)}</td><td>{fmt(s.correlation, 2)}</td></tr>; })}</tbody></table>
          <h4>Vorschläge</h4>
          {list.length === 0 ? <p className="hint">Keine Auffälligkeiten nach den aktuellen Regeln. (Das heißt nicht, dass der Mix perfekt klingt – die Regeln prüfen nur messbare Probleme.)</p> : (
            <ul className="sugs">
              {list.map((s) => {
                const lockedTrack = s.patch.kind !== 'master' && project.tracks.find((t) => t.id === (s.patch as { trackId: string }).trackId)?.locked;
                return (
                  <li key={s.id} className={lockedTrack ? 'dis' : ''}>
                    <label><input type="checkbox" disabled={!!lockedTrack} checked={!lockedTrack && sel[s.id] !== false} onChange={(e) => setSel((x) => ({ ...x, [s.id]: e.target.checked }))} /> <b>{s.title}</b> <span className="chip">{AREA[s.area]}</span></label>
                    <p>{s.reason}{lockedTrack ? ' · Spur gesperrt – wird nicht angewendet.' : ''}</p>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="row">
            <button className="accent" disabled={!chosen.length || stale} onClick={() => { onApply(chosen.filter((s) => s.patch.kind === 'master' || !project.tracks.find((t) => t.id === (s.patch as { trackId: string }).trackId)?.locked)); setStatus(`${chosen.length} Vorschlag/Vorschläge angewendet (ein Undo-Schritt) – bitte neu messen`); }}>Ausgewählte anwenden ({chosen.length})</button>
          </div>
        </>
      )}
      <p className="hint small">Grenzen: Der Master-Bus hat eine feste Kette (Kompressor + Soft-Clip), die Lautheit lässt sich nur über den Master-Regler steuern. Peak ist Sample-Peak (kein True-Peak). Die Regeln beurteilen keinen Geschmack – hör nach.</p>
    </div>
  );
}
