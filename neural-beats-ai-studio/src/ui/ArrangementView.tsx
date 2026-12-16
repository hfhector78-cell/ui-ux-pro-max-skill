import { useMemo, useRef, useState } from 'react';
import { SECTION_LABEL, STEPS_PER_BAR, sectionStarts, songSteps } from '../core/arrangement';
import { defaultPoint, filterSweep, laneLabel, newLaneId } from '../core/automation';
import { TEMPLATE_NAMES, buildArrangement, evolveSection } from '../core/evolve';
import { AUTOMATION_PARAMS, SECTION_KINDS, type AutomationLane, type AutomationParam, type Project, type Section, type SectionKind } from '../core/types';

const KIND_COLOR: Record<SectionKind, string> = {
  intro: '#6b7fd7', verse: '#3fa7a0', prehook: '#c7a23c', hook: '#e0568a', chorus: '#e0568a', bridge: '#9b6fd1', breakdown: '#4a8fd0', buildup: '#e07b39', drop: '#d9453d', outro: '#6b7fd7',
};
const TEMPLATE_LABEL: Record<string, string> = { standard: 'Standard (Intro–Verse–Hook–Bridge–Outro)', edm: 'EDM (Build-up/Drop/Breakdown)', short: 'Kurz (Intro–Verse–Hook–Outro)' };

interface Props {
  project: Project;
  /** Song-Step der Wiedergabe oder -1 */
  songStep: number;
  songPlaying: boolean;
  loop: boolean;
  onLoop: (v: boolean) => void;
  onPlaySong: (from?: number) => void;
  onChange: (fn: (p: Project) => Project, key?: string) => void;
  setStatus: (s: string) => void;
}

const uid = (p: Project): string => { let n = p.arrangement.length + 1; while (p.arrangement.some((s) => s.id === `s${n}`)) n++; return `s${n}`; };

export function ArrangementView({ project, songStep, songPlaying, loop, onLoop, onPlaySong, onChange, setStatus }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const [tpl, setTpl] = useState('standard');
  const [amount, setAmount] = useState(0.5);
  const arr = project.arrangement;
  const total = songSteps(project);
  const starts = useMemo(() => sectionStarts(project), [project]);
  const section = arr.find((s) => s.id === sel) ?? arr[0] ?? null;
  const secs = (s: Section) => s.bars * STEPS_PER_BAR * (60 / project.bpm / 4);
  const seconds = arr.reduce((n, s) => n + secs(s), 0);
  const patch = (id: string, fn: (s: Section) => Section, key?: string) => onChange((p) => ({ ...p, engine: 'manual', arrangement: p.arrangement.map((s) => (s.id === id ? fn(s) : s)) }), key);
  const move = (i: number, d: -1 | 1) => onChange((p) => {
    const a = [...p.arrangement]; const j = i + d;
    if (j < 0 || j >= a.length) return p;
    [a[i], a[j]] = [a[j], a[i]];
    return { ...p, engine: 'manual', arrangement: a };
  });

  const create = () => {
    if (arr.length && !confirm('Das vorhandene Arrangement (inkl. Automation) wird ersetzt. Rückgängig mit Strg+Z. Fortfahren?')) return;
    onChange((p) => ({ ...p, engine: 'manual', arrangement: buildArrangement(p, tpl, p.seed), automation: [] }));
    setSel(null);
    const locked = project.tracks.filter((t) => t.locked).map((t) => t.name);
    setStatus(`Arrangement erstellt${locked.length ? ` · gesperrt (Original-Pattern ohne Variation): ${locked.join(', ')}` : ''}`);
  };
  const addSection = (kind: SectionKind) => onChange((p) => {
    const id = uid(p);
    return { ...p, engine: 'manual', arrangement: [...p.arrangement, { id, kind, name: SECTION_LABEL[kind], bars: 4, tracks: p.tracks.map((t) => t.id), patterns: {}, vel: 1 }] };
  });
  const dup = (s: Section) => onChange((p) => {
    const i = p.arrangement.findIndex((x) => x.id === s.id);
    const copy: Section = { ...s, id: uid(p), name: `${s.name} (Kopie)`, patterns: Object.fromEntries(Object.entries(s.patterns).map(([k, v]) => [k, v.map((x) => ({ ...x, extra: [...x.extra] }))])), tracks: [...s.tracks] };
    const a = [...p.arrangement]; a.splice(i + 1, 0, copy);
    return { ...p, engine: 'manual', arrangement: a };
  });
  const remove = (id: string) => { onChange((p) => ({ ...p, engine: 'manual', arrangement: p.arrangement.filter((s) => s.id !== id) })); setSel(null); };
  const evolve = (id?: string) => {
    let log = '';
    onChange((p) => {
      let q = p;
      const ids = id ? [id] : p.arrangement.map((s) => s.id);
      ids.forEach((sid, n) => {
        const r = evolveSection(q, sid, p.seed + Math.floor(Math.random() * 1e6) + n, amount);
        if (r) { q = { ...q, arrangement: q.arrangement.map((s) => (s.id === sid ? r.section : s)) }; if (r.skipped.length) log = ` · gesperrt (unverändert): ${r.skipped.join(', ')}`; }
      });
      return { ...q, engine: 'manual' };
    });
    setStatus(`Beat-Evolution (${Math.round(amount * 100)} %) angewendet${log}`);
  };

  return (
    <div className="arr">
      <div className="arr-bar">
        <button className={`play ${songPlaying ? 'on' : ''}`} disabled={!arr.length} onClick={() => onPlaySong(0)}>{songPlaying ? '■ Stop' : '▶ Song abspielen'}</button>
        <label className="chk"><input type="checkbox" checked={loop} onChange={(e) => onLoop(e.target.checked)} /> Loop</label>
        <span className="chip">{arr.length ? `${arr.reduce((n, s) => n + s.bars, 0)} Takte · ${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} @ ${project.bpm} BPM` : 'Kein Arrangement – Loop-Modus'}</span>
        <div className="spacer" />
        <select value={tpl} onChange={(e) => setTpl(e.target.value)} aria-label="Arrangement-Vorlage">{TEMPLATE_NAMES.map((n) => <option key={n} value={n}>{TEMPLATE_LABEL[n] ?? n}</option>)}</select>
        <button className="accent" onClick={create}>Aus Loop Arrangement erstellen</button>
      </div>

      {arr.length === 0 ? (
        <p className="hint">Das Projekt spielt aktuell nur den Loop. „Aus Loop Arrangement erstellen“ baut Abschnitte (Intro, Verse, Hook, Bridge, Build-up, Drop …) mit passenden Spuren, Variationen und Drum-Fills. Gesperrte Spuren behalten ihr Original-Pattern. Alles bleibt editierbar.</p>
      ) : (
        <>
          <div className="timeline" role="list" aria-label="Songabschnitte">
            {arr.map((s, i) => (
              <button key={s.id} role="listitem" className={`block ${section?.id === s.id ? 'on' : ''}`} style={{ flexGrow: s.bars, flexBasis: 0, background: KIND_COLOR[s.kind] }} onClick={() => setSel(s.id)} onDoubleClick={() => onPlaySong(starts[i])} title={`${s.name} · ${s.bars} Takte – Doppelklick: ab hier spielen`}>
                <b>{s.name}</b><small>{s.bars} T · {s.tracks.length} Spuren</small>
              </button>
            ))}
            {songStep >= 0 && <i className="playhead" style={{ left: `${(songStep / Math.max(1, total)) * 100}%` }} />}
          </div>

          {section && (
            <div className="secpanel">
              <div className="row">
                <input className="name" value={section.name} maxLength={40} onChange={(e) => patch(section.id, (s) => ({ ...s, name: e.target.value }), `sn:${section.id}`)} aria-label="Abschnittsname" />
                <select value={section.kind} onChange={(e) => patch(section.id, (s) => ({ ...s, kind: e.target.value as SectionKind }))} aria-label="Abschnittstyp">{SECTION_KINDS.map((k) => <option key={k} value={k}>{SECTION_LABEL[k]}</option>)}</select>
                <label className="field">Takte <input type="number" min={1} max={8} value={section.bars} onChange={(e) => patch(section.id, (s) => resize(s, Math.max(1, Math.min(8, Math.round(+e.target.value) || 1))), `sb:${section.id}`)} /></label>
                <label className="slider"><span>Velocity</span><input type="range" min={0.3} max={1.3} step={0.01} value={section.vel} onChange={(e) => patch(section.id, (s) => ({ ...s, vel: +e.target.value }), `sv:${section.id}`)} /><output>{Math.round(section.vel * 100)}%</output></label>
                <div className="spacer" />
                <button onClick={() => move(arr.findIndex((s) => s.id === section.id), -1)} title="Nach links">←</button>
                <button onClick={() => move(arr.findIndex((s) => s.id === section.id), 1)} title="Nach rechts">→</button>
                <button onClick={() => dup(section)}>Duplizieren</button>
                <button onClick={() => remove(section.id)}>Löschen</button>
              </div>
              <div className="matrix" role="group" aria-label="Aktive Spuren">
                {project.tracks.map((t) => {
                  const on = section.tracks.includes(t.id);
                  return (
                    <label key={t.id} className={`mtx ${on ? 'on' : ''}`} style={{ borderColor: t.color }}>
                      <input type="checkbox" checked={on} onChange={() => patch(section.id, (s) => ({ ...s, tracks: on ? s.tracks.filter((x) => x !== t.id) : [...s.tracks, t.id] }))} />
                      {t.name}{t.locked ? ' 🔒' : ''}{section.patterns[t.id] ? ' ◆' : ''}
                    </label>
                  );
                })}
              </div>
              <p className="hint small">◆ = eigener Pattern-Block (variiert); sonst spielt das Spur-Pattern. 🔒 Gesperrte Spuren werden nie variiert.</p>
              <div className="row">
                <label className="slider"><span>Variation</span><input type="range" min={0.1} max={1} step={0.05} value={amount} onChange={(e) => setAmount(+e.target.value)} /><output>{Math.round(amount * 100)}%</output></label>
                <button className="accent" onClick={() => evolve(section.id)}>Diesen Abschnitt weiterentwickeln</button>
                <button onClick={() => evolve()}>Alle Abschnitte</button>
                <button disabled={!Object.keys(section.patterns).length} onClick={() => patch(section.id, (s) => ({ ...s, patterns: {} }))}>Zurück zum Spur-Pattern</button>
              </div>
            </div>
          )}
          <div className="row addrow"><span className="hint small">Abschnitt anhängen:</span>{SECTION_KINDS.map((k) => <button key={k} onClick={() => addSection(k)}>{SECTION_LABEL[k]}</button>)}</div>
          <AutomationEditor project={project} total={total} songStep={songStep} onChange={onChange} />
        </>
      )}
    </div>
  );
}

/** Länge ändern: Pattern-Blöcke werden gekürzt/getiled. */
function resize(s: Section, bars: number): Section {
  const n = bars * 16;
  const patterns = Object.fromEntries(Object.entries(s.patterns).map(([k, v]) => [k, Array.from({ length: n }, (_, i) => ({ ...v[i % v.length], extra: [...v[i % v.length].extra] }))]));
  return { ...s, bars, patterns };
}

function AutomationEditor({ project, total, songStep, onChange }: { project: Project; total: number; songStep: number; onChange: Props['onChange'] }) {
  const lanes = project.automation;
  const [laneId, setLaneId] = useState<string | null>(null);
  const [newTrack, setNewTrack] = useState(project.tracks[0]?.id ?? '');
  const [newParam, setNewParam] = useState<AutomationParam>('volume');
  const lane = lanes.find((l) => l.id === laneId) ?? lanes[0] ?? null;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const W = 800, H = 150;
  const isF = lane?.param === 'filter';
  const xOf = (t: number) => (t / Math.max(1, total)) * W;
  const yOf = (v: number) => (isF ? H - (Math.log(v / 20) / Math.log(1000)) * H : H - (v / 1.5) * H);
  const toT = (x: number) => Math.round(Math.max(0, Math.min(total, (x / W) * total)) * 4) / 4;
  const toV = (y: number) => (isF ? Math.max(20, Math.min(20000, 20 * Math.pow(1000, 1 - y / H))) : Math.max(0, Math.min(1.5, (1 - y / H) * 1.5)));
  const setPts = (id: string, fn: (l: AutomationLane) => AutomationLane, key?: string) => onChange((p) => ({ ...p, engine: 'manual', automation: p.automation.map((l) => (l.id === id ? fn(l) : l)) }), key);
  const pos = (e: React.PointerEvent | React.MouseEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const addLane = () => {
    onChange((p) => {
      const t = p.tracks.find((x) => x.id === newTrack);
      if (newParam !== 'master' && !t) return p;
      const id = newLaneId(p);
      const tracks = newParam === 'filter' ? p.tracks.map((x) => (x.id === newTrack && x.mixer.filter.type === 'off' ? { ...x, mixer: { ...x.mixer, filter: { type: 'lp' as const, freq: 8000 } } } : x)) : p.tracks;
      return { ...p, engine: 'manual', tracks, automation: [...p.automation, { id, param: newParam, trackId: newParam === 'master' ? '' : newTrack, points: [{ t: 0, v: defaultPoint(newParam) }, { t: Math.max(1, songSteps(p)), v: defaultPoint(newParam) }] }] };
    });
  };
  return (
    <div className="auto">
      <h4>Automation</h4>
      <div className="row">
        <select value={newParam} onChange={(e) => setNewParam(e.target.value as AutomationParam)} aria-label="Parameter">{AUTOMATION_PARAMS.map((a) => <option key={a} value={a}>{a === 'volume' ? 'Spur-Lautstärke' : a === 'filter' ? 'Spur-Filter (Cutoff)' : 'Master-Lautstärke'}</option>)}</select>
        {newParam !== 'master' && <select value={newTrack} onChange={(e) => setNewTrack(e.target.value)} aria-label="Spur">{project.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
        <button onClick={addLane}>+ Lane</button>
        <button title="Tiefpass-Sweep über den ersten Build-up bzw. die ersten 4 Takte der gewählten Spur" onClick={() => {
          const bu = project.arrangement.findIndex((s) => s.kind === 'buildup');
          const starts = sectionStarts(project);
          const from = bu >= 0 ? starts[bu] : 0, to = bu >= 0 ? from + project.arrangement[bu].bars * 16 : 64;
          onChange((p) => filterSweep(p, newTrack, from, to));
        }}>Filter-Sweep (Build-up)</button>
      </div>
      {lanes.length === 0 ? <p className="hint small">Noch keine Lanes. Klick in die Fläche setzt Punkte, Ziehen verschiebt, Doppelklick löscht. Filter-Lanes wirken nur, wenn der Spurfilter aktiv ist (wird beim Anlegen eingeschaltet).</p> : (
        <>
          <div className="row">
            <select value={lane?.id ?? ''} onChange={(e) => setLaneId(e.target.value)} aria-label="Lane">{lanes.map((l) => <option key={l.id} value={l.id}>{laneLabel(l, project)}</option>)}</select>
            {lane && <button onClick={() => onChange((p) => ({ ...p, automation: p.automation.filter((l) => l.id !== lane.id) }))}>Lane löschen</button>}
          </div>
          {lane && (
            <svg ref={svg} className="laneplot" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Automationskurve"
              onPointerDown={(e) => {
                if ((e.target as Element).tagName === 'circle') return;
                const { x, y } = pos(e);
                setPts(lane.id, (l) => ({ ...l, points: [...l.points, { t: toT(x), v: toV(y) }].sort((a, b) => a.t - b.t) }));
              }}
              onPointerMove={(e) => {
                if (drag.current === null) return;
                const { x, y } = pos(e); const i = drag.current;
                setPts(lane.id, (l) => ({ ...l, points: l.points.map((pt, k) => (k === i ? { t: toT(x), v: toV(y) } : pt)) }), `ap:${lane.id}:${i}`);
              }}
              onPointerUp={() => { if (drag.current !== null) setPts(lane.id, (l) => ({ ...l, points: [...l.points].sort((a, b) => a.t - b.t) })); drag.current = null; }}
              onPointerLeave={() => { drag.current = null; }}>
              {Array.from({ length: Math.floor(total / 16) + 1 }, (_, b) => <line key={b} x1={xOf(b * 16)} x2={xOf(b * 16)} y1={0} y2={H} className="grid" />)}
              <polyline fill="none" className="curve" points={lane.points.map((pt) => `${xOf(pt.t)},${yOf(pt.v)}`).join(' ')} />
              {lane.points.map((pt, i) => (
                <circle key={i} cx={xOf(pt.t)} cy={yOf(pt.v)} r={6} className="pt"
                  onPointerDown={(e) => { e.stopPropagation(); (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = i; }}
                  onDoubleClick={(e) => { e.stopPropagation(); if (lane.points.length > 1) setPts(lane.id, (l) => ({ ...l, points: l.points.filter((_, k) => k !== i) })); }} />
              ))}
              {songStep >= 0 && <line x1={xOf(songStep)} x2={xOf(songStep)} y1={0} y2={H} className="ph" />}
            </svg>
          )}
          {lane && <p className="hint small">{isF ? 'Cutoff 20 Hz – 20 kHz (logarithmisch)' : 'Faktor 0 – 150 % der Fader-/Master-Lautstärke'} · Raster = Takte</p>}
        </>
      )}
    </div>
  );
}
