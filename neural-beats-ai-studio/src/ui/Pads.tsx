import { useEffect, useState } from 'react';
import { noteName } from '../core/theory';
import type { Project } from '../core/types';
import type { SampleMeta } from '../audio/samples';

/** Physische Tastenpositionen (layoutunabhängig): 4×4-Block links oben, Pad 1 unten links wie bei der MPC. */
const KEYS = ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4'];
const KEYLABEL = ['Z', 'X', 'C', 'V', 'A', 'S', 'D', 'F', 'Q', 'W', 'E', 'R', '1', '2', '3', '4'];
/** Anzeigeordnung: obere Reihe = Pads 13–16 … untere = 1–4 */
const ORDER = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3];

interface Props {
  project: Project;
  library: SampleMeta[];
  flash: Record<number, number>;
  recording: boolean;
  quantize: boolean;
  playing: boolean;
  midi: { status: string; inputs: string[]; enable: () => void };
  onHit: (i: number, vel: number) => void;
  onRecording: (v: boolean) => void;
  onQuantize: (v: boolean) => void;
  onAssign: (i: number, trackId: string | null, note: number) => void;
  onAssignSample: (i: number, sampleId: string) => void;
}

export function Pads({ project, library, flash, recording, quantize, playing, midi, onHit, onRecording, onQuantize, onAssign, onAssignSample }: Props) {
  const [sel, setSel] = useState(0);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      const i = KEYS.indexOf(e.code);
      if (i >= 0) { e.preventDefault(); setSel(i); onHit(i, 0.9); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [onHit]);

  const pad = project.pads[sel];
  const track = project.tracks.find((t) => t.id === pad.trackId);
  const label = (i: number) => project.tracks.find((t) => t.id === project.pads[i].trackId)?.name ?? '—';
  return (
    <section className="panel pads">
      <div className="rollbar">
        <h3>MPC Pads</h3>
        <button className={recording ? 'on rec' : ''} aria-pressed={recording} onClick={() => onRecording(!recording)} title="Aufnahme: Pad-Treffer werden bei laufender Wiedergabe in die Spur geschrieben">● Aufnahme</button>
        <label className="chk"><input type="checkbox" checked={quantize} onChange={(e) => onQuantize(e.target.checked)} /> Quantisieren</label>
        <span className="chip">{recording ? (playing ? 'nimmt auf…' : 'Play drücken, um aufzunehmen') : 'Aufnahme aus'}</span>
        <div className="spacer" />
        <span className="chip" title="Web MIDI: Noten 36–51 = Pads 1–16, andere Noten spielen die gewählte Melodie-/Bass-Spur">MIDI: {midi.status}{midi.inputs.length ? ` (${midi.inputs.join(', ')})` : ''}</span>
        <button onClick={midi.enable}>MIDI aktivieren</button>
      </div>
      <div className="padgrid">
        {ORDER.map((i) => (
          <button key={i} className={`pad ${sel === i ? 'sel' : ''}`} onPointerDown={(e) => { e.preventDefault(); setSel(i); onHit(i, 0.9); }}
            aria-label={`Pad ${i + 1}: ${label(i)}`} style={{ ['--tc' as string]: project.tracks.find((t) => t.id === project.pads[i].trackId)?.color ?? '#3b4150' }}>
            {flash[i] ? <u key={flash[i]} className="flash" /> : null}
            <b>{i + 1}</b><span>{label(i)}</span><kbd>{KEYLABEL[i]}</kbd>
          </button>
        ))}
      </div>
      <div className="padcfg">
        <h4>Pad {sel + 1} belegen</h4>
        <label className="slider"><span>Spur</span>
          <select value={pad.trackId ?? ''} onChange={(e) => onAssign(sel, e.target.value || null, pad.note)}>
            <option value="">(leer)</option>
            {project.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select><output />
        </label>
        {track && track.kind !== 'drum' && (
          <label className="slider"><span>{track.kind === 'sample' && track.slices?.length ? 'Slice' : 'Note'}</span>
            <input type="range" min={24} max={96} value={pad.note} onChange={(e) => onAssign(sel, pad.trackId, +e.target.value)} />
            <output>{track.kind === 'sample' ? `#${pad.note - 35}` : noteName(pad.note)}</output>
          </label>
        )}
        <label className="slider"><span>Sample</span>
          <select value="" onChange={(e) => e.target.value && onAssignSample(sel, e.target.value)}>
            <option value="">{library.length ? 'aus Bibliothek zuweisen…' : 'Bibliothek leer (Sample Studio)'}</option>
            {library.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select><output />
        </label>
        <p className="hint">Pads spielen über den Kanalzug der Spur (Mixer-Einstellungen gelten). Tastatur: untere Reihe Z-X-C-V = Pad 1–4, darüber A-S-D-F, Q-W-E-R, 1-2-3-4. Aufgenommen wird bei laufender Wiedergabe mit Ausgabelatenz-Korrektur.</p>
      </div>
    </section>
  );
}
