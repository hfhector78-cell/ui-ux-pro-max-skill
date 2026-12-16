import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Transport } from '../audio/transport';
import { renderProject } from '../audio/offline';
import { encodeWav } from '../audio/wav';
import { applyActions, type Action } from '../core/actions';
import { generateProject } from '../core/generator';
import { locate } from '../core/arrangement';
import type { SynthPatch } from '../core/synthPatch';
import { applySuggestions, type Suggestion } from '../core/mixAnalysis';
import { regenerate } from '../core/regenerate';
import { chordsFromProgression, harmonize } from '../core/chords';
import { padForNote } from '../core/midi';
import { quantizeTrack, recordHit } from '../core/record';
import { toChannels } from '../audio/samples';
import { listGenres } from '../core/genres';
import { loadAutosave, saveAutosave } from '../core/storage';
import { clamp, pitchClassName } from '../core/theory';
import { STEP_COUNTS, defaultMixer, defaultStep, type DnaKey, type Fx, type Mixer, type Project, type Step, type Track } from '../core/types';
import { validateProject } from '../core/validate';
import { checkAi } from './ai';
import { GeneratorPanel } from './GeneratorPanel';
import { Inspector } from './Inspector';
import { ProducerPanel } from './ProducerPanel';
import { Meter } from './Meter';
import { MixerView } from './Mixer';
import { Pads } from './Pads';
import { PianoRoll } from './PianoRoll';
import { ArrangementView } from './ArrangementView';
import { ExportStudio } from './ExportStudio';
import { MixAssistant } from './MixAssistant';
import { SoundDesigner } from './SoundDesigner';
import { PresetPanel } from './PresetPanel';
import { BeatFinder } from './BeatFinder';
import { capturePreset } from '../core/presets';
import { usePresets } from './usePresets';
import { applyPreset, type Preset } from '../core/presets';
import { VIEW_TIPS, normalizeView, parseMode, showAdvancedControls, visibleViews, type UiMode, type ViewId } from '../core/uiMode';
import { SampleStudio } from './SampleStudio';
import { useMidi } from './useMidi';
import { useSampleLibrary } from './useSampleLibrary';
import { Sequencer } from './Sequencer';
import { useHistory } from './useHistory';

const initialProject = (): Project => generateProject({ genre: 'trap', seed: 808, steps: 16 });

function download(name: string, data: BlobPart | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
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
  const [tab, setTab] = useState<'edit' | 'producer' | 'generator' | 'presets'>('edit');
  const [mode, setModeState] = useState<UiMode>(() => { try { return parseMode(localStorage.getItem('nb-mode')); } catch { return 'beginner'; } });
  const presets = usePresets();
  const [aiAvailable, setAiAvailable] = useState(false);
  const [view, setView] = useState<ViewId>('seq');
  const [songPlaying, setSongPlaying] = useState(false);
  const [songLoop, setSongLoop] = useState(true);
  const [padFlash, setPadFlash] = useState<Record<number, number>>({});
  const [recording, setRecording] = useState(false);
  const [quantizeRec, setQuantizeRec] = useState(true);
  const rec = useRef({ on: false, q: true });
  rec.current = { on: recording, q: quantizeRec };
  const endTimer = useRef(0);
  const lib = useSampleLibrary();
  const taps = useRef<number[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const genres = useMemo(listGenres, []);
  /** Im Song-Modus zeigt der Sequencer den Step innerhalb des aktuellen Abschnitts. */
  const seqStep = songPlaying && playStep >= 0 ? (locate(project, playStep)?.local ?? -1) : playStep;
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

  const stopAll = useCallback(() => { transport.stop(); setPlaying(false); setSongPlaying(false); }, [transport]);
  // Playhead
  useEffect(() => {
    if (!playing) { setPlayStep(-1); return; }
    let raf = 0;
    let last = -1;
    const loop = () => {
      const s = transport.currentStep();
      if (s >= 0 && s !== last) { last = s; setPlayStep(s); }
      if (transport.finished && transport.songMode && !endTimer.current) {
        // Song-Ende (ohne Loop): Ausklang (Delay/Reverb) noch 2,5 s hören, dann stoppen
        endTimer.current = window.setTimeout(() => { endTimer.current = 0; stopAll(); }, 2500);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [playing, transport, stopAll]);

  const togglePlay = useCallback(() => {
    if (transport.playing) stopAll();
    else { transport.start(); setPlaying(true); }
  }, [transport, stopAll]);
  const playSong = useCallback((from = 0) => {
    if (transport.playing) { stopAll(); return; }
    transport.start({ song: true, loop: songLoop, from });
    setPlaying(true); setSongPlaying(transport.songMode);
  }, [transport, songLoop, stopAll]);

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

  // ---- Phase 3: Pads, MIDI, Aufnahme ----
  const trackedRecord = useCallback((trackId: string, vel: number, note: number) => {
    if (!rec.current.on) return;
    const pos = transport.position();
    if (pos === null) return;
    set((p) => recordHit(p, trackId, pos, { vel, note, quantize: rec.current.q }), 'rec');
  }, [transport, set]);
  const hitPad = useCallback((i: number, vel: number) => {
    const p = projectRef.current;
    const pad = p.pads[i];
    setPadFlash((f) => ({ ...f, [i]: (f[i] ?? 0) + 1 }));
    const t = p.tracks.find((x) => x.id === pad?.trackId);
    if (!t) return;
    transport.audition(t, pad.note, vel);
    trackedRecord(t.id, vel, pad.note);
  }, [transport, trackedRecord]);
  const midi = useMidi((note, vel) => {
    const pad = padForNote(note);
    if (pad >= 0) { hitPad(pad, vel); return; }
    const p = projectRef.current;
    const t = [p.tracks.find((x) => x.id === activeTrack), p.tracks.find((x) => x.id === 'melody')].find((x) => x && (x.kind === 'melody' || x.kind === 'bass'));
    if (!t) return;
    transport.audition(t, note, vel);
    trackedRecord(t.id, vel, note);
  });

  const palette = ['#ff8fab', '#a0e7e5', '#fbe7c6', '#b4f8c8', '#c3b1e1', '#ffaebc'];
  /** Legt (falls nötig) eine Sample-Spur an bzw. aktualisiert ihre Slices. */
  const withSampleTrack = (p: Project, sampleId: string, slices?: number[]): { project: Project; trackId: string } => {
    const id = `smp_${sampleId}`;
    const meta = lib.list.find((s) => s.id === sampleId);
    if (p.tracks.some((t) => t.id === id)) {
      return { trackId: id, project: slices ? { ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, slices } : t)) } : p };
    }
    const len = p.tracks[0]?.steps.length ?? 16;
    const t: Track = {
      id, name: (meta?.name ?? 'Sample').slice(0, 18), kind: 'sample', voice: 'sample', color: palette[p.tracks.length % palette.length], sampleId,
      ...(slices ? { slices } : {}), steps: Array.from({ length: len }, defaultStep), mixer: defaultMixer(), volume: 0.8, pan: 0, mute: false, solo: false, locked: false,
      params: { tune: 0, decay: 1, drive: 0 },
    };
    return { trackId: id, project: { ...p, tracks: [...p.tracks, t] } };
  };
  const assignPad = (i: number, trackId: string | null, note: number) =>
    set((p) => ({ ...p, pads: p.pads.map((x, k) => (k === i ? { trackId, note } : x)) }), `pad:${i}`);
  const assignSampleToPad = (sampleId: string, i: number) => {
    set((p) => {
      const r = withSampleTrack(p, sampleId);
      return { ...r.project, engine: 'manual', pads: r.project.pads.map((x, k) => (k === i ? { trackId: r.trackId, note: 36 } : x)) };
    });
    setStatus(`Sample auf Pad ${i + 1} gelegt (neue Sample-Spur)`);
  };
  const chop = (sampleId: string, slices: number[]) => {
    set((p) => {
      const r = withSampleTrack(p, sampleId, slices);
      return { ...r.project, engine: 'manual', pads: r.project.pads.map((x, k) => (k < slices.length ? { trackId: r.trackId, note: 36 + k } : x)) };
    });
    setView('pads');
    setStatus(`${slices.length} Slices auf Pads 1–${Math.min(16, slices.length)} gelegt – spielbar und aufnehmbar`);
  };
  /** Sound Designer → neue Synth-Spur (Starter-Pattern: Step 1 und 9, damit sofort etwas zu hören ist). */
  const newSynthTrack = (name: string, kind: 'drum' | 'bass' | 'melody', patch: SynthPatch) => {
    set((p) => {
      let n = 1; while (p.tracks.some((t) => t.id === `syn${n}`)) n++;
      const len = p.tracks[0]?.steps.length ?? 16;
      const root = (kind === 'bass' ? 36 : 60) + p.key.root;
      const t: Track = {
        id: `syn${n}`, name: name.slice(0, 24), kind, voice: 'synth', color: palette[p.tracks.length % palette.length], patch,
        steps: Array.from({ length: len }, (_, i) => ({ ...defaultStep(), on: i % 16 === 0 || i % 16 === 8, note: kind === 'drum' ? 36 : root })),
        mixer: defaultMixer(), volume: 0.8, pan: 0, mute: false, solo: false, locked: false, params: { tune: 0, decay: 1, drive: 0 },
      };
      return { ...p, engine: 'manual', tracks: [...p.tracks, t] };
    });
    setStatus(`Neue Synth-Spur „${name}“ (Step 1 und 9 aktiv) – im Sequencer/Piano Roll weiter editieren`);
  };
  const applyPatch = (id: string, patch: SynthPatch) => {
    set((p) => ({ ...p, engine: 'manual', tracks: p.tracks.map((t) => (t.id === id && !t.locked ? { ...t, voice: 'synth' as const, patch } : t)) }));
    setStatus('Klang der Spur ersetzt (Pattern unverändert)');
  };
  const patchToSample = async (name: string, ch: Float32Array[], sr: number) => {
    const m = await lib.addChannels(name, ch, sr, false);
    setStatus(`Als Sample in der Bibliothek: ${m.name} (parametrisch gerendert)`);
  };
  const removeTrack = (id: string) => {
    set((p) => ({ ...p, engine: 'manual', tracks: p.tracks.filter((t) => t.id !== id), pads: p.pads.map((x) => (x.trackId === id ? { ...x, trackId: null } : x)) }));
    setActiveTrack('kick');
  };
  const exportBars = (p: Project) => {
    const longest = Math.max(...p.tracks.map((t) => t.steps.length));
    return (longest / 16) * Math.max(1, Math.ceil(4 / (longest / 16)));
  };
  const bounce = async () => {
    setStatus('Rendere Beat als Sample…');
    try {
      const p = projectRef.current;
      const buf = await renderProject(p, exportBars(p));
      const m = await lib.addChannels(`${p.name} (${exportBars(p)} Takte)`, toChannels(buf), buf.sampleRate);
      setStatus(`Als Sample abgelegt: ${m.name}`);
    } catch (e) { setStatus(`Bounce fehlgeschlagen: ${(e as Error).message}`); }
  };
  // Mixer-Änderungen sind keine „manuelle Bearbeitung“ der Musikdaten (engine bleibt)
  const setMixer = (id: string, m: Mixer) => set((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, mixer: m } : t)) }), `mix:${id}`);
  const setFx = (fx: Fx) => set((p) => ({ ...p, fx }), 'fx');
  const setFader = (id: string, patch: Partial<Track>) => set((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }), `fader:${id}:${Object.keys(patch)[0]}`);
  const pitched = track.kind === 'bass' || track.kind === 'melody' ? track : project.tracks.find((t) => t.kind === 'melody') ?? project.tracks.find((t) => t.kind === 'bass');

  /** Alle Generierungen/KI-Änderungen: respektieren Locks, ein Aufruf = ein Undo-Schritt. */
  const runActions = (actions: Action[], source: 'claude' | 'local'): string[] => {
    const { project: next, log } = applyActions(projectRef.current, actions);
    if (next !== projectRef.current) { set({ ...next, engine: source === 'claude' ? 'ai' : 'local' }); setSelected(null); }
    setStatus(log[log.length - 1] ?? 'Keine Änderung');
    return log;
  };
  const setMode = (m: UiMode) => {
    setModeState(m);
    try { localStorage.setItem('nb-mode', m); } catch { /* privater Modus */ }
    setView((v) => normalizeView(m, v));
    setStatus(m === 'beginner' ? 'Beginner-Modus: reduzierte Ansichten (Projektdaten unverändert)' : 'Professional-Modus: alle Ansichten');
  };
  const applyPresetTo = (pr: Preset) => {
    const r = applyPreset(projectRef.current, pr, activeTrack);
    if (r.project !== projectRef.current) set(r.project);
    setStatus(r.log);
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
  // Beat-Finder: Verlauf der Seeds zum Zurückblättern
  const past = useRef<{ fusion: Record<string, number>; seed: number }[]>([]);
  const [canPrev, setCanPrev] = useState(false);
  const rememberCurrent = () => { const p = projectRef.current; past.current = [...past.current.slice(-49), { fusion: p.fusion, seed: p.seed }]; setCanPrev(true); };
  const startIfStopped = () => { if (!transport.playing) { transport.start(); setPlaying(true); } };
  const finderGenre = (genre: string) => { rememberCurrent(); runActions([{ type: 'generate', genre, seed: newSeed() }], 'local'); startIfStopped(); };
  const finderNext = () => { rememberCurrent(); runActions([{ type: 'generate', seed: newSeed() }], 'local'); startIfStopped(); };
  const finderPrev = () => {
    const last = past.current.pop();
    setCanPrev(past.current.length > 0);
    if (last) runActions([{ type: 'generate', fusion: last.fusion, seed: last.seed }], 'local');
  };
  const finderKeep = async () => {
    const p = projectRef.current;
    const r = capturePreset('project', p.name, p, activeTrack);
    if (typeof r === 'string') { setStatus(r); return; }
    const err = await presets.add(r);
    setStatus(err ?? `⭐ „${r.name}“ gespeichert (Tab Presets → Anwenden lädt den Beat wieder)`);
  };
  const finderCommit = () => runActions([{ type: 'generate', seed: projectRef.current.seed, fusion: projectRef.current.fusion, dna: projectRef.current.dna }], 'local');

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
      const bars = exportBars(project);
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
        <div className="modeswitch" role="group" aria-label="Modus">
          <button className={mode === 'beginner' ? 'on' : ''} aria-pressed={mode === 'beginner'} onClick={() => setMode('beginner')} title="Reduzierte Ansichten, kurze Hilfetexte">Beginner</button>
          <button className={mode === 'pro' ? 'on' : ''} aria-pressed={mode === 'pro'} onClick={() => setMode('pro')} title="Alle Ansichten und Regler">Professional</button>
        </div>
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
        {showAdvancedControls(mode) && (
          <label className="field">Seed
            <input type="number" min={0} value={project.seed} onChange={(e) => generate(project.genre, Math.max(0, Math.floor(+e.target.value) || 0))} />
          </label>
        )}
        <button className="accent" onClick={() => runActions([{ type: 'generate', seed: newSeed() }], 'local')}>🎲 Neuer Beat</button>
        {showAdvancedControls(mode) && (
          <label className="field">Länge
            <select value={length} onChange={(e) => setLength(+e.target.value)}>
              {STEP_COUNTS.map((n) => <option key={n} value={n}>{n} Steps</option>)}
            </select>
          </label>
        )}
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
        <div className="leftcol">
          <BeatFinder project={project} playing={playing} canPrev={canPrev} keptCount={presets.user.filter((x) => x.kind === 'project').length} lockedCount={project.tracks.filter((t) => t.locked).length}
            onGenre={finderGenre} onNext={finderNext} onPrev={finderPrev} onKeep={() => void finderKeep()} onMacro={setDna} onMacroCommit={finderCommit} />
          <nav className="views" role="tablist" aria-label="Ansicht">
            {visibleViews(mode).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{label}</button>
            ))}
          </nav>
          {mode === 'beginner' && VIEW_TIPS[view] && <p className="tip" role="note">{VIEW_TIPS[view]}</p>}
          {view === 'seq' && (
            <Sequencer
              project={project} playStep={seqStep} selected={selected} activeTrack={track.id}
              onToggle={toggleStep}
              onAudition={(t) => transport.audition(t, t.steps.find((s) => s.on)?.note)}
              onTrack={(id, patch) => patchTrack(id, (t) => ({ ...t, ...patch }))}
              onSelectTrack={setActiveTrack}
              onLock={toggleLock}
              onRegen={regenTrack}
            />
          )}
          {view === 'roll' && (pitched ? (
            <PianoRoll
              project={project} track={pitched} playStep={seqStep}
              selected={selected?.trackId === pitched.id ? selected.index : null}
              onSelect={(i) => { setActiveTrack(pitched.id); setSelected(i === null ? null : { trackId: pitched.id, index: i }); }}
              onSteps={(steps, key) => patchTrack(pitched.id, (t) => ({ ...t, steps }), key)}
              onAudition={(n) => transport.audition(pitched, n)}
              onHarmonize={() => edit((p) => harmonize(p, pitched.id))}
              onProgression={() => edit((p) => chordsFromProgression(p, pitched.id, pitched.kind === 'bass' ? 36 : 60))}
              onQuantize={() => set((p) => quantizeTrack(p, pitched.id, 1))}
            />
          ) : <p className="hint">Keine melodische Spur vorhanden.</p>)}
          {view === 'pads' && (
            <Pads project={project} library={lib.list} flash={padFlash} recording={recording} quantize={quantizeRec} playing={playing} midi={midi}
              onHit={hitPad} onRecording={setRecording} onQuantize={setQuantizeRec} onAssign={assignPad} onAssignSample={(i, sid) => assignSampleToPad(sid, i)} />
          )}
          {view === 'samples' && <SampleStudio project={project} lib={lib} transport={transport} onAssignPad={assignSampleToPad} onChop={chop} onBounce={bounce} setStatus={setStatus} />}
          {view === 'arrange' && (
            <ArrangementView project={project} songStep={songPlaying ? playStep : -1} songPlaying={songPlaying} loop={songLoop} onLoop={setSongLoop}
              onPlaySong={playSong} onChange={(fn, key) => set(fn, key)} setStatus={setStatus} />
          )}
          {view === 'sound' && <SoundDesigner project={project} transport={transport} aiAvailable={aiAvailable} activeTrack={track} onApplyTrack={applyPatch} onNewTrack={newSynthTrack} onToSample={patchToSample} setStatus={setStatus} />}
          {view === 'mixai' && <MixAssistant project={project} setStatus={setStatus} onApply={(l: Suggestion[]) => set((p) => applySuggestions(p, l))} />}
          {view === 'export' && <ExportStudio project={project} download={download} setStatus={setStatus} onRestore={(p, n) => { set(p); setStatus(`Projekt wiederhergestellt (${n} Samples) – Sample-Bibliothek wird neu geladen`); void lib.reload(); }} />}
          {view === 'mixer' && <MixerView project={project} transport={transport} selected={track.id} onSelect={setActiveTrack} onTrack={setFader} onMixer={setMixer} onFx={setFx} />}
        </div>
        <div className="rightcol">
          <div className="tabs" role="tablist">
            {([['edit', 'Editor'], ['producer', 'KI Producer'], ['generator', 'DNA & Fusion'], ['presets', 'Presets']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          {tab === 'edit' && (
        <Inspector
          project={project} track={track} selected={selected}
          onTrack={(id, patch) => patchTrack(id, (t) => ({ ...t, ...patch }), `trk:${id}:${Object.keys(patch)[0]}`)}
          onParams={(id, patch) => patchTrack(id, (t) => ({ ...t, params: { ...t.params, ...patch } }), `prm:${id}:${Object.keys(patch)[0]}`)}
          onStep={patchStep}
          onRemove={track.kind === 'sample' || track.voice === 'synth' ? removeTrack : undefined}
        />
          )}
          {tab === 'producer' && <ProducerPanel project={project} aiAvailable={aiAvailable} onActions={runActions} />}
          {tab === 'presets' && <PresetPanel project={project} track={track} lib={presets} transport={transport} onApply={applyPresetTo} download={download} setStatus={setStatus} />}
          {tab === 'generator' && <GeneratorPanel project={project} onDna={setDna} onFusion={setFusion} onApply={applyGen} onLoadVariant={(v) => { set(v); setSelected(null); }} />}
        </div>
      </main>
      <footer className="status" role="status">{status || 'Bereit · Leertaste = Play/Stop · Strg+Z = Rückgängig'}</footer>
    </div>
  );
}
