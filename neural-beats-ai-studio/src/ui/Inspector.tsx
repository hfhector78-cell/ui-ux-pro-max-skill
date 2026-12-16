import { noteName, stepInScale } from '../core/theory';
import type { Project, Step, Track } from '../core/types';

interface Props {
  project: Project;
  track: Track;
  selected: { trackId: string; index: number } | null;
  onTrack: (id: string, patch: Partial<Track>) => void;
  onParams: (id: string, patch: Partial<Track['params']>) => void;
  onStep: (id: string, index: number, patch: Partial<Step>) => void;
  onRemove?: (id: string) => void;
}

const Slider = ({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) => (
  <label className="slider">
    <span>{label}</span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    <output>{fmt ? fmt(value) : value}</output>
  </label>
);

export function Inspector({ project, track, selected, onTrack, onParams, onStep, onRemove }: Props) {
  const idx = selected && selected.trackId === track.id ? selected.index : null;
  const step = idx !== null ? track.steps[idx] : null;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <section className="inspector" style={{ ['--tc' as string]: track.color }}>
      <div className="panel">
        <h3><i className="dot" />Spur: {track.name} <small>{track.voice}</small></h3>
        <Slider label="Lautstärke" value={track.volume} min={0} max={1} step={0.01} onChange={(v) => onTrack(track.id, { volume: v })} fmt={pct} />
        <Slider label="Panorama" value={track.pan} min={-1} max={1} step={0.01} onChange={(v) => onTrack(track.id, { pan: v })} fmt={(v) => (v === 0 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`)} />
        <Slider label="Stimmung" value={track.params.tune} min={-12} max={12} step={1} onChange={(v) => onParams(track.id, { tune: v })} fmt={(v) => `${v > 0 ? '+' : ''}${v} st`} />
        <Slider label="Decay" value={track.params.decay} min={0.25} max={2} step={0.05} onChange={(v) => onParams(track.id, { decay: v })} fmt={(v) => `${v.toFixed(2)}×`} />
        {track.kind === 'sample' && (
          <label className="slider"><span>Loop</span><span className="seg">
            <button className={track.loop ? 'on' : ''} aria-pressed={!!track.loop} onClick={() => onTrack(track.id, { loop: !track.loop })}>{track.loop ? 'An (Loop-Punkte)' : 'Aus (One-Shot)'}</button>
            {onRemove && <button onClick={() => onRemove(track.id)}>Spur löschen</button>}
          </span></label>
        )}
        <Slider label="Sättigung" value={track.params.drive} min={0} max={1} step={0.01} onChange={(v) => onParams(track.id, { drive: v })} fmt={pct} />
      </div>
      <div className="panel">
        <h3>Step {step && idx !== null ? idx + 1 : '–'}</h3>
        {!step || idx === null ? <p className="hint">Klicke einen Step im Raster, um Velocity, Probability, Ratchet und Microtiming zu bearbeiten.</p> : (
          <>
            <Slider label="Velocity" value={step.vel} min={0.05} max={1} step={0.01} onChange={(v) => onStep(track.id, idx, { vel: v })} fmt={pct} />
            <Slider label="Probability" value={step.prob} min={0.05} max={1} step={0.05} onChange={(v) => onStep(track.id, idx, { prob: v })} fmt={pct} />
            <Slider label="Microtiming" value={step.micro} min={-0.5} max={0.5} step={0.01} onChange={(v) => onStep(track.id, idx, { micro: v })} fmt={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`} />
            <label className="slider"><span>Ratchet</span>
              <span className="seg">{[1, 2, 3, 4].map((r) => <button key={r} className={step.ratchet === r ? 'on' : ''} onClick={() => onStep(track.id, idx, { ratchet: r })}>{r}×</button>)}</span>
            </label>
            {track.kind === 'sample' && (
              <label className="slider"><span>{track.slices?.length ? 'Slice' : 'Note'}</span>
                <span className="seg">
                  <button onClick={() => onStep(track.id, idx, { note: Math.max(36, step.note - 1) })} aria-label="Vorheriger Slice">−</button>
                  <strong>#{step.note - 35}</strong>
                  <button onClick={() => onStep(track.id, idx, { note: step.note + 1 })} aria-label="Nächster Slice">+</button>
                </span>
              </label>
            )}
            {(track.kind === 'bass' || track.kind === 'melody') && (
              <>
                <label className="slider"><span>Note</span>
                  <span className="seg">
                    <button onClick={() => onStep(track.id, idx, { note: stepInScale(step.note, project.key.root, project.key.scale, -1) })} aria-label="Eine Skalenstufe tiefer">−</button>
                    <strong>{noteName(step.note)}</strong>
                    <button onClick={() => onStep(track.id, idx, { note: stepInScale(step.note, project.key.root, project.key.scale, 1) })} aria-label="Eine Skalenstufe höher">+</button>
                    <button onClick={() => onStep(track.id, idx, { note: step.note - 12 })} title="Oktave tiefer">8↓</button>
                    <button onClick={() => onStep(track.id, idx, { note: step.note + 12 })} title="Oktave höher">8↑</button>
                  </span>
                </label>
                <Slider label="Länge" value={step.len} min={1} max={16} step={1} onChange={(v) => onStep(track.id, idx, { len: v })} fmt={(v) => `${v} Steps`} />
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
