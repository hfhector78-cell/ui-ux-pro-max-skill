import { useEffect, useRef, useState } from 'react';
import { CHORDS, type ChordName } from '../core/chords';
import { SCALES, noteName } from '../core/theory';
import { defaultStep, type Project, type Step, type Track } from '../core/types';

const CW = 26, CH = 15, ROWS = 36;

interface Props {
  project: Project;
  track: Track;
  playStep: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  onSteps: (steps: Step[], key: string) => void;
  onAudition: (note: number) => void;
  onHarmonize: () => void;
  onProgression: () => void;
  onQuantize: () => void;
}

/**
 * Piano Roll für Bass/Melodie. Datenmodell: eine Note je Step-Position (monophone Linie) plus optionale Akkord-Zusatztöne (`extra`).
 * Klick = Note setzen (ziehen = Länge), Note ziehen = verschieben, letzte Zelle ziehen = Länge ändern, Entf = löschen.
 */
export function PianoRoll({ project, track, playStep, selected, onSelect, onSteps, onAudition, onHarmonize, onProgression, onQuantize }: Props) {
  const n = track.steps.length;
  const used = track.steps.filter((s) => s.on).map((s) => s.note);
  const initLow = used.length ? Math.floor((Math.min(...used) - 2) / 12) * 12 : 48;
  const [low, setLow] = useState(initLow);
  const high = low + ROWS - 1;
  const steps = useRef(track.steps);
  steps.current = track.steps;
  const drag = useRef<null | { mode: 'resize' | 'move'; idx: number; grab: number }>(null);
  const grid = useRef<HTMLDivElement>(null);
  const scale: readonly number[] = SCALES[project.key.scale];
  const locked = track.locked;

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = grid.current!.getBoundingClientRect();
    return { col: Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / CW))), note: Math.max(low, Math.min(high, high - Math.floor((e.clientY - r.top) / CH))) };
  };
  const commit = (s: Step[]) => onSteps(s, `roll:${track.id}`);

  const down = (e: React.MouseEvent) => {
    if (locked || e.button !== 0) return;
    const { col, note } = pos(e);
    const hit = steps.current.findIndex((s, i) => s.on && s.note === note && col >= i && col < i + s.len);
    if (hit >= 0) {
      onSelect(hit);
      const s = steps.current[hit];
      drag.current = { mode: col === hit + s.len - 1 && s.len > 0 ? 'resize' : 'move', idx: hit, grab: col - hit };
      onAudition(note);
    } else {
      const s = steps.current.map((x) => ({ ...x }));
      s[col] = { ...defaultStep(), on: true, note, len: 1, vel: 0.85 };
      commit(s);
      onSelect(col);
      onAudition(note);
      drag.current = { mode: 'resize', idx: col, grab: 0 };
    }
    const move = (ev: MouseEvent) => {
      const d = drag.current;
      if (!d) return;
      const p = pos(ev);
      const cur = steps.current;
      const s = cur.map((x) => ({ ...x }));
      if (d.mode === 'resize') {
        s[d.idx].len = Math.max(1, Math.min(n - d.idx, p.col - d.idx + 1));
      } else {
        const target = Math.max(0, Math.min(n - 1, p.col - d.grab));
        if (target !== d.idx && s[target].on) return; // Ziel belegt
        const src = s[d.idx];
        if (target !== d.idx) { s[target] = { ...src, on: true, note: p.note }; s[d.idx] = { ...defaultStep() }; d.idx = target; onSelect(target); }
        else if (src.note !== p.note) { src.note = p.note; onAudition(p.note); }
      }
      commit(s);
    };
    const up = () => { drag.current = null; window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const removeSelected = () => {
    if (selected === null || locked) return;
    const s = steps.current.map((x) => ({ ...x }));
    s[selected] = { ...defaultStep() };
    commit(s);
    onSelect(null);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && !['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) { e.preventDefault(); removeSelected(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const setChord = (name: ChordName) => {
    if (selected === null || locked) return;
    const s = steps.current.map((x) => ({ ...x }));
    s[selected].extra = [...CHORDS[name]];
    onSteps(s, `chord:${track.id}`);
  };
  const sel = selected !== null ? track.steps[selected] : null;

  const rows = Array.from({ length: ROWS }, (_, i) => high - i);
  return (
    <section className="panel roll" style={{ ['--tc' as string]: track.color }}>
      <div className="rollbar">
        <h3><i className="dot" />Piano Roll: {track.name} {locked && '🔒'}</h3>
        <button onClick={() => setLow((l) => Math.min(96, l + 12))} aria-label="Oktave höher">▲ Okt</button>
        <button onClick={() => setLow((l) => Math.max(12, l - 12))} aria-label="Oktave tiefer">▼ Okt</button>
        <label className="field">Akkord (gewählte Note)
          <select value="" onChange={(e) => setChord(e.target.value as ChordName)} disabled={!sel?.on || locked}>
            <option value="" disabled>{sel?.on && sel.extra.length ? `+${sel.extra.join(',')}` : '–'}</option>
            {(Object.keys(CHORDS) as ChordName[]).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button onClick={onHarmonize} disabled={locked} title="Alle Noten diatonisch zu Dreiklängen ergänzen">Harmonisieren</button>
        <button onClick={onProgression} disabled={locked} title="Ersetzt die Spur durch einen Akkord pro Takt aus der Akkordfolge">Akkorde aus Progression</button>
        <button onClick={onQuantize} disabled={locked} title="Microtiming zum Raster ziehen">Quantisieren</button>
        <button onClick={removeSelected} disabled={selected === null || locked}>Löschen</button>
      </div>
      <div className="rollwrap">
        <div className="keys">
          {rows.map((r) => (
            <div key={r} className={`key ${[1, 3, 6, 8, 10].includes(r % 12) ? 'black' : ''} ${r % 12 === 0 ? 'c' : ''}`} style={{ height: CH }} onMouseDown={() => onAudition(r)}>
              {r % 12 === 0 ? noteName(r) : ''}
            </div>
          ))}
        </div>
        <div className="rollgrid" ref={grid} onMouseDown={down} style={{ width: n * CW, height: ROWS * CH, backgroundSize: `${CW * 4}px 100%, 100% ${CH}px` }} role="application" aria-label="Piano Roll Raster">
          {rows.map((r) => {
            const inKey = scale.includes((((r - project.key.root) % 12) + 12) % 12);
            const isRoot = ((r - project.key.root) % 12 + 12) % 12 === 0;
            return <div key={r} className={`rrow ${inKey ? 'inkey' : ''} ${isRoot ? 'root' : ''}`} style={{ top: (high - r) * CH, height: CH }} />;
          })}
          {Array.from({ length: n / 4 }, (_, b) => <div key={b} className={`vline ${b % 4 === 0 ? 'bar' : ''}`} style={{ left: b * 4 * CW }} />)}
          {playStep >= 0 && <div className="playcol" style={{ left: (playStep % n) * CW, width: CW }} />}
          {track.steps.map((s, i) => s.on && (
            <div key={i}>
              {[s.note, ...s.extra.map((x) => s.note + x)].map((nt, k) => nt >= low && nt <= high && (
                <div key={k} className={`note ${k > 0 ? 'ghost' : ''} ${selected === i ? 'sel' : ''}`}
                  style={{ left: i * CW, top: (high - nt) * CH, width: s.len * CW - 1, height: CH - 1, opacity: 0.4 + s.vel * 0.6 }}>
                  {k === 0 && s.len > 1 ? noteName(nt) : ''}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="hint">Klick: Note setzen (ziehen = Länge) · Note ziehen: verschieben · rechte Kante ziehen: Länge · Entf: löschen. Velocity/Probability im Editor-Tab. Eine Note pro Step-Position (monophone Linie); Akkorde über Zusatztöne.</p>
    </section>
  );
}
