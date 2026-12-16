import { memo } from 'react';
import { noteName } from '../core/theory';
import type { Project, Track } from '../core/types';

interface Props {
  project: Project;
  playStep: number;
  selected: { trackId: string; index: number } | null;
  onToggle: (trackId: string, index: number) => void;
  onAudition: (track: Track) => void;
  onTrack: (trackId: string, patch: Partial<Track>) => void;
  onSelectTrack: (trackId: string) => void;
  onLock: (trackId: string) => void;
  onRegen: (trackId: string) => void;
  activeTrack: string;
}

const Row = memo(function Row({ track, playStep, sel, active, onToggle, onAudition, onTrack, onSelectTrack, onLock, onRegen }: {
  track: Track; playStep: number; sel: number; active: boolean;
  onToggle: Props['onToggle']; onAudition: Props['onAudition']; onTrack: Props['onTrack']; onSelectTrack: Props['onSelectTrack']; onLock: Props['onLock']; onRegen: Props['onRegen'];
}) {
  const n = track.steps.length;
  const cur = playStep >= 0 ? playStep % n : -1;
  return (
    <div className={`row ${active ? 'active' : ''}`} style={{ ['--tc' as string]: track.color }}>
      <div className="row-head">
        <button className="name" onClick={() => { onSelectTrack(track.id); onAudition(track); }} title="Spur wählen & vorhören">
          <i className="dot" />{track.name}
        </button>
        <button className={`mini ${track.mute ? 'on warn' : ''}`} aria-pressed={track.mute} onClick={() => onTrack(track.id, { mute: !track.mute })} title="Mute">M</button>
        <button className={`mini ${track.solo ? 'on' : ''}`} aria-pressed={track.solo} onClick={() => onTrack(track.id, { solo: !track.solo })} title="Solo">S</button>
        <button className={`mini ${track.locked ? 'on lock' : ''}`} aria-pressed={track.locked} onClick={() => onLock(track.id)} title="Spur sperren: Regeneration und KI ändern sie nicht">{track.locked ? '🔒' : '🔓'}</button>
        <button className="mini" onClick={() => onRegen(track.id)} disabled={track.locked} title="Nur diese Spur neu erzeugen (Beat DNA/Fusion/Tonart bleiben)" aria-label={`${track.name} neu erzeugen`}>↻</button>
      </div>
      <div className="cells" style={{ gridTemplateColumns: `repeat(${n}, minmax(26px, 1fr))` }}>
        {track.steps.map((s, i) => (
          <button
            key={i}
            className={`cell ${s.on ? 'on' : ''} ${i % 16 < 8 ? 'half' : ''} ${i % 4 === 0 ? 'beat' : ''} ${i === cur ? 'play' : ''} ${sel === i ? 'sel' : ''}`}
            style={s.on ? { opacity: 0.45 + s.vel * 0.55 } : undefined}
            aria-pressed={s.on}
            aria-label={`${track.name} Step ${i + 1}`}
            onClick={() => onToggle(track.id, i)}
          >
            {s.on && s.ratchet > 1 ? <b>{s.ratchet}×</b> : null}
            {s.on && track.kind !== 'drum' ? <span>{track.kind === 'sample' ? `S${s.note - 35}` : noteName(s.note)}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
});

export function Sequencer({ project, playStep, selected, onToggle, onAudition, onTrack, onSelectTrack, onLock, onRegen, activeTrack }: Props) {
  return (
    <div className="sequencer" role="grid" aria-label="Step-Sequencer">
      {project.tracks.map((t) => (
        <Row key={t.id} track={t} playStep={playStep} sel={selected?.trackId === t.id ? selected.index : -1}
          active={activeTrack === t.id} onToggle={onToggle} onAudition={onAudition} onTrack={onTrack} onSelectTrack={onSelectTrack} onLock={onLock} onRegen={onRegen} />
      ))}
    </div>
  );
}
