import { useEffect, useMemo, useRef, useState } from 'react';
import { fade, normalize, resample, reverse, trim, type Channels } from '../core/dsp';
import { detectTransients } from '../core/sampleAnalysis';
import { pitchClassName } from '../core/theory';
import type { Project } from '../core/types';
import { fromChannels, sampleBuffers, toChannels, type SampleMeta } from '../audio/samples';
import type { Transport } from '../audio/transport';
import { pitchSample, stretchSample } from './dspClient';
import type { SampleLibrary } from './useSampleLibrary';

interface Props {
  project: Project;
  lib: SampleLibrary;
  transport: Transport;
  onAssignPad: (sampleId: string, pad: number) => void;
  onChop: (sampleId: string, slices: number[]) => void;
  onBounce: () => Promise<void>;
  setStatus: (s: string) => void;
}

const W = 860, H = 150;

export function SampleStudio({ project, lib, transport, onAssignPad, onChop, onBounce, setStatus }: Props) {
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [work, setWork] = useState<Channels | null>(null);
  const [hist, setHist] = useState<Channels[]>([]);
  const [selR, setSelR] = useState<[number, number] | null>(null); // Samples
  const [slices, setSlices] = useState<number[]>([]); // Sekunden
  const [busy, setBusy] = useState(false);
  const [pitch, setPitch] = useState(0);
  const [stretch, setStretch] = useState(100);
  const [fadeIn, setFadeIn] = useState(10);
  const [fadeOut, setFadeOut] = useState(50);
  const [nChop, setNChop] = useState(8);
  const [pad, setPad] = useState(1);
  const stopRef = useRef<null | (() => void)>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const meta: SampleMeta | undefined = id ? sampleBuffers.get(id)?.meta : undefined;
  const sr = meta?.sampleRate ?? 44100;

  const shown = useMemo(() => lib.list.filter((s) => (!favOnly || s.fav) && s.name.toLowerCase().includes(query.toLowerCase())), [lib.list, query, favOnly]);

  const select = (sid: string) => {
    const s = sampleBuffers.get(sid);
    if (!s) return;
    stopRef.current?.();
    setId(sid); setWork(toChannels(s.buffer)); setHist([]); setSelR(null); setSlices([]);
  };
  useEffect(() => { if (!id && lib.list[0]) select(lib.list[0].id); }, [lib.list, id]);

  // Wellenform zeichnen
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, W, H);
    if (!work) return;
    const n = work[0].length;
    g.strokeStyle = '#00e5ff';
    g.beginPath();
    for (let x = 0; x < W; x++) {
      const a = Math.floor((x / W) * n), b = Math.max(a + 1, Math.floor(((x + 1) / W) * n));
      let mn = 0, mx = 0;
      for (let i = a; i < b; i += Math.max(1, Math.floor((b - a) / 64))) for (const ch of work) { mn = Math.min(mn, ch[i] ?? 0); mx = Math.max(mx, ch[i] ?? 0); }
      g.moveTo(x + 0.5, H / 2 - mx * (H / 2 - 4)); g.lineTo(x + 0.5, H / 2 - mn * (H / 2 - 4));
    }
    g.stroke();
    if (selR) { g.fillStyle = 'rgba(255,46,147,.25)'; const a = (selR[0] / n) * W, b = (selR[1] / n) * W; g.fillRect(a, 0, b - a, H); }
    g.strokeStyle = '#ffd166';
    for (const s of slices) { const x = ((s * sr) / n) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    if (meta && meta.loopEnd > meta.loopStart && (meta.loopStart > 0 || meta.loopEnd < n / sr - 0.001)) {
      g.strokeStyle = '#06d6a0';
      for (const t of [meta.loopStart, meta.loopEnd]) { const x = ((t * sr) / n) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    }
  }, [work, selR, slices, meta, sr]);

  const dragSel = (e: React.MouseEvent) => {
    if (!work) return;
    const r = cv.current!.getBoundingClientRect();
    const at = (ev: { clientX: number }) => Math.round(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * work[0].length);
    const a = at(e);
    setSelR([a, a]);
    const move = (ev: MouseEvent) => { const b = at(ev); setSelR([Math.min(a, b), Math.max(a, b)]); };
    const up = (ev: MouseEvent) => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); if (Math.abs(at(ev) - a) < 64) setSelR(null); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const persist = (): Promise<void> => (hist.length && id && work ? lib.replaceAudio(id, work) : Promise.resolve());
  const apply = (ch: Channels, msg: string) => { if (work) setHist((h) => [...h.slice(-9), work]); setWork(ch); setSlices([]); setStatus(msg); };
  const run = async (label: string, f: () => Promise<Channels> | Channels) => {
    if (!work) return;
    setBusy(true);
    try { apply(await f(), `${label} angewendet (noch nicht gespeichert)`); } finally { setBusy(false); }
  };
  const region = (): [number, number] => (selR && selR[1] - selR[0] > 64 ? selR : [0, work![0].length]);
  /** Wendet eine Operation nur auf die Auswahl an (Rest unverändert). */
  const onRegion = (op: (c: Channels) => Channels): Channels => {
    const [a, b] = region();
    const mid = op(trim(work!, a, b));
    return work!.map((c, i) => { const o = new Float32Array(a + mid[i].length + (c.length - b)); o.set(c.subarray(0, a)); o.set(mid[i], a); o.set(c.subarray(b), a + mid[i].length); return o; });
  };

  const preview = (loop = false) => {
    stopRef.current?.();
    if (!work) return;
    const buf = fromChannels(work, sr);
    const [a, b] = selR && selR[1] - selR[0] > 64 ? selR : [0, work[0].length];
    stopRef.current = transport.preview(buf, { start: a / sr, end: b / sr, loop });
  };
  useEffect(() => () => stopRef.current?.(), []);

  const doSlices = (pts: number[]) => { setSlices(pts); setStatus(`${pts.length} Slice-Grenzen gesetzt`); };
  const fromTransients = () => {
    if (!work) return;
    const t = detectTransients(work, sr).slice(0, 16).map((x) => x / sr);
    doSlices(t[0] === 0 ? t : [0, ...t].slice(0, 16));
  };
  const equalParts = () => { if (work) doSlices(Array.from({ length: nChop }, (_, i) => (i * work[0].length) / nChop / sr)); };

  const save = async (copy: boolean) => {
    if (!work || !meta) return;
    setBusy(true);
    try {
      if (copy) { const m = await lib.addChannels(`${meta.name} (Kopie)`, work, sr); setId(m.id); }
      else await lib.replaceAudio(meta.id, work);
      setStatus(copy ? 'Als Kopie gespeichert' : 'Sample überschrieben');
    } finally { setBusy(false); }
  };

  const onFiles = async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      try { setBusy(true); const m = await lib.importFile(f); setStatus(`Importiert: ${m.name}`); select(m.id); }
      catch (e) { setStatus(`Import fehlgeschlagen (${f.name}): ${(e as Error).message}`); }
      finally { setBusy(false); }
    }
  };

  const projBpm = project.bpm;
  return (
    <section className="panel studio" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFiles(e.dataTransfer.files); }}>
      <div className="rollbar">
        <h3>Sample Studio</h3>
        <label className="btnlike">WAV/MP3 importieren<input type="file" multiple accept=".wav,.mp3,audio/wav,audio/mpeg" hidden onChange={(e) => { if (e.target.files) void onFiles(e.target.files); e.target.value = ''; }} /></label>
        <button onClick={() => void onBounce()} title="Rendert 4 Takte des aktuellen Projekts offline und legt sie als Sample ab (eigenes Material)">Beat als Sample rendern</button>
        <span className="hint">Drag &amp; Drop möglich. Nur eigene, selbst synthetisierte oder lizenzierte Sounds verwenden.</span>
      </div>
      <div className="studiogrid">
        <aside className="library">
          <div className="btnrow">
            <input className="search" placeholder="Suchen…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Samples suchen" />
            <button className={favOnly ? 'on' : ''} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)} title="Nur Favoriten">★</button>
          </div>
          <ul>
            {shown.map((s) => (
              <li key={s.id} className={s.id === id ? 'sel' : ''}>
                <button className="star" aria-label={s.fav ? 'Favorit entfernen' : 'Als Favorit markieren'} onClick={() => void lib.patchMeta(s.id, { fav: !s.fav })}>{s.fav ? '★' : '☆'}</button>
                <button className="nm" onClick={() => select(s.id)}>{s.name}<small>{s.duration.toFixed(2)} s{s.bpm ? ` · ${Math.round(s.bpm)} BPM` : ''}{s.key ? ` · ${pitchClassName(s.key.root)}${s.key.mode === 'minor' ? 'm' : ''}` : ''}</small></button>
                <button onClick={() => { const b = sampleBuffers.get(s.id); if (b) { stopRef.current?.(); stopRef.current = transport.preview(b.buffer); } }} aria-label={`${s.name} vorhören`}>▶</button>
                <button onClick={() => void lib.remove(s.id)} aria-label={`${s.name} löschen`}>🗑</button>
              </li>
            ))}
            {shown.length === 0 && <li className="hint">{lib.list.length ? 'Keine Treffer.' : 'Noch keine Samples. Importiere WAV/MP3 oder rendere deinen Beat als Sample.'}</li>}
          </ul>
        </aside>
        <div className="editor">
          {!work || !meta ? <p className="hint">Wähle ein Sample.</p> : (
            <>
              <canvas ref={cv} width={W} height={H} onMouseDown={dragSel} aria-label="Waveform: ziehen zum Auswählen" />
              <p className="hint">
                {meta.name} · {(work[0].length / sr).toFixed(3)} s · {sr} Hz · {work.length} Kanal/Kanäle
                {selR && selR[1] - selR[0] > 64 ? ` · Auswahl ${((selR[1] - selR[0]) / sr).toFixed(3)} s` : ''}
                {meta.bpm ? ` · Tempo ≈ ${meta.bpm} BPM (Konfidenz ${Math.round((meta.bpmConfidence ?? 0) * 100)} %)` : ' · Tempo: nicht erkannt'}
                {meta.key ? ` · Tonart ≈ ${pitchClassName(meta.key.root)} ${meta.key.mode === 'minor' ? 'Moll' : 'Dur'} (r=${meta.key.correlation.toFixed(2)}, Konfidenz ${Math.round(meta.key.confidence * 100)} %${meta.key.confidence < 0.3 ? ' – unsicher' : ''})` : ' · Tonart: nicht erkannt'}
              </p>
              <div className="btnrow wrap">
                <button onClick={() => preview(false)}>▶ Abspielen</button>
                <button onClick={() => preview(true)}>⟳ Loop</button>
                <button onClick={() => stopRef.current?.()}>■</button>
                <span className="sep" />
                <button disabled={busy || !selR || selR[1] - selR[0] < 64} onClick={() => { const [a, b] = region(); apply(trim(work, a, b), 'Auf Auswahl getrimmt'); setSelR(null); }}>Trim</button>
                <button disabled={busy} onClick={() => apply(onRegion(reverse), 'Reverse angewendet')}>Reverse</button>
                <button disabled={busy} onClick={() => apply(normalize(work), 'Normalisiert (−0,3 dB Peak)')}>Normalize</button>
                <label className="field">Fade In ms<input type="number" min={0} max={5000} value={fadeIn} onChange={(e) => setFadeIn(+e.target.value)} /></label>
                <label className="field">Fade Out ms<input type="number" min={0} max={5000} value={fadeOut} onChange={(e) => setFadeOut(+e.target.value)} /></label>
                <button disabled={busy} onClick={() => apply(fade(work, (fadeIn / 1000) * sr, (fadeOut / 1000) * sr), 'Fades angewendet')}>Fades</button>
                <button disabled={busy || !hist.length} onClick={() => { setWork(hist[hist.length - 1]); setHist(hist.slice(0, -1)); }}>↶ Studio-Undo</button>
              </div>
              <div className="btnrow wrap">
                <label className="field">Pitch (Halbtöne)<input type="number" min={-12} max={12} step={1} value={pitch} onChange={(e) => setPitch(+e.target.value)} /></label>
                <button disabled={busy || pitch === 0} onClick={() => void run(`Pitch ${pitch > 0 ? '+' : ''}${pitch}`, () => pitchSample(work, pitch))}>Pitch Shift</button>
                <label className="field">Tempo %<input type="number" min={25} max={400} value={stretch} onChange={(e) => setStretch(+e.target.value)} /></label>
                <button disabled={busy || stretch === 100} onClick={() => void run(`Time Stretch ${stretch} %`, () => stretchSample(work, 100 / stretch))}>Time Stretch</button>
                <button disabled={busy || !meta.bpm} title="Dehnt das Sample so, dass die erkannte Tempo dem Projekttempo entspricht" onClick={() => void run(`Anpassung ${Math.round(meta.bpm!)}→${projBpm} BPM`, () => stretchSample(work, meta.bpm! / projBpm))}>An Projekt-BPM ({projBpm}) anpassen</button>
                <button disabled={busy} title="Resampling ohne Zeitkorrektur: Tonhöhe und Länge ändern sich zusammen" onClick={() => apply(resample(work, 2), '2× Speed (Oktave höher, halb so lang)')}>2× Speed</button>
                <button disabled={busy} title="Resampling ohne Zeitkorrektur" onClick={() => apply(resample(work, 0.5), '½ Speed (Oktave tiefer, doppelt so lang)')}>½ Speed</button>
              </div>
              <div className="btnrow wrap">
                <button onClick={fromTransients}>Slices aus Transienten</button>
                <label className="field">Teile<input type="number" min={2} max={16} value={nChop} onChange={(e) => setNChop(Math.max(2, Math.min(16, +e.target.value)))} /></label>
                <button onClick={equalParts}>In gleiche Teile</button>
                <button disabled={!slices.length || busy} className="accent" onClick={() => { void persist().then(() => onChop(meta.id, slices)); }}>Chop → Pads 1–{Math.min(16, slices.length)}</button>
                <button disabled={!selR || selR[1] - selR[0] < 64 || !meta} onClick={() => { const [a, b] = region(); void lib.patchMeta(meta.id, { loopStart: a / sr, loopEnd: b / sr }); setStatus('Loop-Punkte = Auswahl (grün)'); }}>Loop-Punkte = Auswahl</button>
                <span className="sep" />
                <label className="field">Pad<input type="number" min={1} max={16} value={pad} onChange={(e) => setPad(Math.max(1, Math.min(16, +e.target.value)))} /></label>
                <button onClick={() => { void persist().then(() => onAssignPad(meta.id, pad - 1)); }}>Sample → Pad</button>
                <button className="accent" disabled={busy} onClick={() => void save(false)}>Speichern</button>
                <button disabled={busy} onClick={() => void save(true)}>Als Kopie</button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
