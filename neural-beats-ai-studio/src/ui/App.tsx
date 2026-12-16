import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Transport } from '../audio/transport';
import { renderProject } from '../audio/offline';
import { encodeWav } from '../audio/wav';
import { applyActions, type Action } from '../core/actions';
import { generateProject } from '../core/generator';
import { regenerate } from '../core/regenerate';
import { listGenres } from '../core/genres';
import { loadAutosave, saveAutosave } from '../core/storage';
import { clamp, pitchClassName } from '../core/theory';
import { STEP_COUNTS, defaultStep, type DnaKey, type Project, type Step, type Track } from '../core/types';
import { validateProject } from '../core/validate';
import { checkAi } from './ai';
import { GeneratorPanel } from './GeneratorPanel';
import { Inspector } from './Inspector';
import { ProducerPanel } from './ProducerPanel';
import { Meter } from './Meter';
import { Sequencer } from './Sequencer';
import { useHistory } from './useHistory';

const initialProject = (): Project => generateProject({ genre: 'trap', seed: 808, steps: 16 });

function download(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const h = useHistory<Project>(initialProject());
  const { project, set } = h;
  const projectRef = useRef(project);
  projectRef.current = project;
  const transport = useMemo(() => new Transport(() => projectRef.current), []);
  const [playing, setPlaying] = useState(false);
  const [playStep, setPlayStep] = useState(-1);
  const [selected, setSelected] = useState<{ trackId: string; index: number } | null>(null);
  const [activeTrack, setActiveTrack] = useState('kick');
  const [status, setStatus] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<'edit' | 'producer' | 'generator'>('edit');
  const [aiAvailable, setAiAvailable] = useState(false);
  const taps = useRef<number[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const genres = useMemo(listGenres, []);
  const length = project.tracks[0]?.steps.length ?? 16;
  const track = project.tracks.find((t) => t.id === activeTrack) ?? project.tracks[0];

  /** Alle manuellen Änderungen laufen hierüber (markiert Projekt als manuell bearbeitet). */
  const edit = useCallback((fn: (p: Project) => Project, key?: string) => set((p) => ({ ...fn(p), engine: 'manual' }), key), [set]);
  const patchTrack = useCallback((id: string, fn: (t: Track) => Track, key?: string) =>
    edit((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? fn(t) : t)) }), key), [edit]);

  // Autosave laden / speichern
  useEffect(() => {
    void loadAutosave().then((p) => { if (p) { h.reset(p); setStatus('Autosave geladen'); } setLoaded(true); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => void saveAutosave(project).catch(() => setStatus('Autosave nicht verfügbar')), 500);
    return () => clearTimeout(id);
  }, [project, loaded]);

  useEffect(() => { void checkAi().then(setAiAvailable); }, []);

  // Playhead
  useEffect(() => {
    if (!playing) { setPlayStep(-1); return; }
    let raf = 0;
    let last = -1;
    const loop = () => {
      const s = transport.currentStep();
      if (s >= 0 && s !== last) { last = s; setPlayStep(s); }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [playing, transport]);

  const togglePlay = useCallback(() => {
    if (transport.playing) { transport.stop(); setPlaying(false); }
    else { transport.start(); setPlaying(true); }
  }, [transport]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) { e.preventDefault(); togglePlay(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) h.redo(); else h.undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); h.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, h]);

  useEffect(() => () => transport.stop(), [transport]);

  /** Alle Generierungen/KI-Änderungen: respektieren Locks, ein Aufruf = ein Undo-Schritt. */
  const runActions = (actions: Action[], source: 'claude' | 'local'): string[] => {
    const { project: next, log } = applyActions(projectRef.current, actions);
    if (next !== projectRef.current) { set({ ...next, engine: source === 'claude' ? 'ai' : 'local' }); setSelected(null); }
    setStatus(log[log.length - 1] ?? 'Keine Änderung');
    return log;
  };
  const generate = (genre: string, seed: number) => runActions([{ type: 'generate', genre, seed }], 'local');
  const setDna = (k: DnaKey, v: number) => set((p) => ({ ...p, dna: { ...p.dna, [k]: v } }), `dna:${k}`);
  const setFusion = (g: string, w: number) => set((p) => {
    const fusion = { ...p.fusion, [g]: w };
    if (w === 0) delete fusion[g];
    return Object.keys(fusion).length ? { ...p, fusion } : p;
  }, `fusion:${g}`);
  const applyGen = (same: boolean) => runActions([{ type: 'generate', seed: same ? projectRef.current.seed : undefined, fusion: projectRef.current.fusion, dna: projectRef.current.dna }], 'local');
  const toggleLock = (id: string) => set((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, locked: !t.locked } : t)) }));
  const regenTrack = (id: string) => {
    const r = regenerate(projectRef.current, { tracks: [id] });
    set(r.project);
    setStatus(`Spur „${id}“ neu erzeugt (Seed ${r.project.seed})`);
  };
  const newSeed = () => Math.floor(Math.random() * 1_000_000);

  const toggleStep = (trackId: string, index: number) => {
    patchTrack(trackId, (t) => ({ ...t, steps: t.steps.map((s, i) => (i === index ? { ...s, on: !s.on } : s)) }));
    setSelected({ trackId, index });
    setActiveTrack(trackId);
  };
  const patchStep = (trackId: string, index: number, patch: Partial<Step>) =>
    patchTrack(trackId, (t) => ({ ...t, steps: t.steps.map((s, i) => (i === index ? { ...s, ...patch, note: clamp(Math.round(patch.note ?? s.note), 12, 108) } : s)) }), `step:${trackId}:${index}:${Object.keys(patch)[0]}`);

  const setLength = (n: number) => {
    edit((p) => ({
      ...p,
      tracks: p.tracks.map((t) => ({
        ...t,
        steps: Array.from({ length: n }, (_, i) => (i < t.steps.length ? t.steps[i] : { ...t.steps[i % t.steps.length] })).map((s) => ({ ...defaultStep(), ...s })),
      })),
    }));
  };

  const tap = () => {
    const now = performance.now();
    const t = taps.current.filter((x) => now - x < 2000);
    t.push(now);
    taps.current = t;
    if (t.length >= 3) {
      const avg = (t[t.length - 1] - t[0]) / (t.length - 1);
      edit((p) => ({ ...p, bpm: clamp(Math.round(60000 / avg), 40, 300) }));
    }
  };

  const exportWav = async () => {
    setStatus('Rendere WAV (Offline)…');
    try {
      const longest = Math.max(...project.tracks.map((t) => t.steps.length));
      const bars = (longest / 16) * Math.max(1, Math.ceil(4 / (longest / 16)));
      const buf = await renderProject(project, bars);
      download(`${project.name.replace(/[^\w#-]+/g, '_')}.wav`, encodeWav(buf), 'audio/wav');
      setStatus(`WAV exportiert (${bars} Takte, ${buf.sampleRate} Hz, 16 Bit)`);
    } catch (e) {
      setStatus(`WAV-Export fehlgeschlagen: ${(e as Error).message}`);
    }
  };
  const importJson = async (file: File) => {
    try {
      const r = validateProject(JSON.parse(await file.text()));
      if (!r.ok) { setStatus(`Import fehlgeschlagen: ${r.errors.join('; ')}`); return; }
      set(r.project);
      setStatus(r.warnings.length ? `Importiert (${r.warnings.length} Warnungen)` : 'Projekt importiert');
    } catch { setStatus('Import fehlgeschlagen: keine gültige JSON-Datei'); }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">NEURAL<span>BEATS</span><em>AI STUDIO</em></div>
        <button className={`play ${playing ? 'on' : ''}`} onClick={togglePlay} aria-label={playing ? 'Stop' : 'Play'}>{playing ? '■ Stop' : '▶ Play'}</button>
        <label className="field">BPM
          <input type="number" min={40} max={300} value={project.bpm} onChange={(e) => edit((p) => ({ ...p, bpm: clamp(+e.target.value || 120, 40, 300) }), 'bpm')} />
        </label>
        <button onClick={tap} title="Tap Tempo (mind. 3 Taps)">Tap</button>
        <label className="field wide">Swing {Math.round(project.swing * 100)}%
          <input type="range" min={0.5} max={0.75} step={0.005} value={project.swing} onChange={(e) => edit((p) => ({ ...p, swing: +e.target.value }), 'swing')} />
        </label>
        <label className="field wide">Master
          <input type="range" min={0} max={1} step={0.01} value={project.masterVolume} onChange={(e) => edit((p) => ({ ...p, masterVolume: +e.target.value }), 'master')} />
        </label>
        <Meter transport={transport} />
        <div className="spacer" />
        <button onClick={h.undo} disabled={!h.canUndo} title="Rückgängig (Strg+Z)">↶</button>
        <button onClick={h.redo} disabled={!h.canRedo} title="Wiederholen (Strg+Y)">↷</button>
      </header>

      <section className="genbar">
        <label className="field">Genre
          <select value={project.genre === 'fusion' ? '' : project.genre} onChange={(e) => generate(e.target.value, project.seed)}>
            {project.genre === 'fusion' && <option value="" disabled>Fusion</option>}
            {genres.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
        <label className="field">Seed
          <input type="number" min={0} value={project.seed} onChange={(e) => generate(project.genre, Math.max(0, Math.floor(+e.target.value) || 0))} />
        </label>
        <button className="accent" onClick={() => runActions([{ type: 'generate', seed: newSeed() }], 'local')}>🎲 Neuer Beat</button>
        <label className="field">Länge
          <select value={length} onChange={(e) => setLength(+e.target.value)}>
            {STEP_COUNTS.map((n) => <option key={n} value={n}>{n} Steps</option>)}
          </select>
        </label>
        <span className="chip" title="Herkunft der Musikdaten">
          {project.engine === 'local' ? 'Engine: Lokal (regelbasiert, ohne KI-Modell)' : project.engine === 'ai' ? 'Engine: Claude (externe KI) · Klang: lokale Synthese' : 'Manuell bearbeitet'}
        </span>
        <span className="chip">Tonart: {pitchClassName(project.key.root)} {project.key.scale}</span>
        <div className="spacer" />
        <button onClick={exportWav}>WAV exportieren</button>
        <button onClick={() => download(`${project.name.replace(/[^\w#-]+/g, '_')}.nbproj.json`, JSON.stringify(project, null, 2), 'application/json')}>Projekt speichern</button>
        <button onClick={() => fileRef.current?.click()}>Projekt laden</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} />
      </section>

      <main className="main">
        <Sequencer
          project={project} playStep={playStep} selected={selected} activeTrack={track.id}
          onToggle={toggleStep}
          onAudition={(t) => transport.audition(t, t.steps.find((s) => s.on)?.note)}
          onTrack={(id, patch) => patchTrack(id, (t) => ({ ...t, ...patch }))}
          onSelectTrack={setActiveTrack}
          onLock={toggleLock}
          onRegen={regenTrack}
        />
        <div className="rightcol">
          <div className="tabs" role="tablist">
            {([['edit', 'Editor'], ['producer', 'KI Producer'], ['generator', 'DNA & Fusion']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          {tab === 'edit' && (
        <Inspector
          project={project} track={track} selected={selected}
          onTrack={(id, patch) => patchTrack(id, (t) => ({ ...t, ...patch }), `trk:${id}:${Object.keys(patch)[0]}`)}
          onParams={(id, patch) => patchTrack(id, (t) => ({ ...t, params: { ...t.params, ...patch } }), `prm:${id}:${Object.keys(patch)[0]}`)}
          onStep={patchStep}
        />
          )}
          {tab === 'producer' && <ProducerPanel project={project} aiAvailable={aiAvailable} onActions={runActions} />}
          {tab === 'generator' && <GeneratorPanel project={project} onDna={setDna} onFusion={setFusion} onApply={applyGen} onLoadVariant={(v) => { set(v); setSelected(null); }} />}
        </div>
      </main>
      <footer className="status" role="status">{status || 'Bereit · Leertaste = Play/Stop · Strg+Z = Rückgängig'}</footer>
    </div>
  );
}
