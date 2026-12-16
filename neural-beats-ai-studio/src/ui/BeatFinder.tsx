import { listGenres } from '../core/genres';
import type { DnaKey, Project } from '../core/types';

const MACROS: ReadonlyArray<readonly [DnaKey, string]> = [
  ['energy', 'Energie'], ['aggression', 'Härte'], ['darkness', 'Dunkel'], ['bass', 'Bass'], ['groove', 'Groove'], ['melodic', 'Melodie'],
];

interface Props {
  project: Project;
  playing: boolean;
  canPrev: boolean;
  keptCount: number;
  lockedCount: number;
  onGenre: (genre: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onKeep: () => void;
  /** Regler bewegt (nur DNA-Wert setzen) */
  onMacro: (k: DnaKey, v: number) => void;
  /** Regler losgelassen → Beat mit gleichem Seed neu erzeugen */
  onMacroCommit: () => void;
}

/** „Beat-Finder“: Genre antippen, durch fertig produzierte Beats blättern, gute behalten, mit Makro-Reglern anpassen. */
export function BeatFinder({ project, playing, canPrev, keptCount, lockedCount, onGenre, onNext, onPrev, onKeep, onMacro, onMacroCommit }: Props) {
  const genres = listGenres();
  return (
    <section className="panel finder" aria-label="Beat-Finder">
      <div className="finder-top">
        <div className="genres" role="group" aria-label="Genre">
          {genres.map((g) => (
            <button key={g.id} className={project.genre === g.id ? 'on' : ''} aria-pressed={project.genre === g.id} onClick={() => onGenre(g.id)}>{g.label}</button>
          ))}
          {project.genre === 'fusion' && <button className="on" aria-pressed disabled>Fusion</button>}
        </div>
        <div className="finder-nav">
          <button onClick={onPrev} disabled={!canPrev} title="Zum vorherigen Beat" aria-label="Vorheriger Beat">◀</button>
          <button className="accent big" onClick={onNext} title="Neuer fertig produzierter Beat – startet die Wiedergabe">{playing ? '🎲 Nächster Beat' : '▶ Beat abspielen'}</button>
          <button onClick={onKeep} title="Beat in der Preset-Bibliothek speichern (Tab Presets)">⭐ Behalten{keptCount ? ` (${keptCount})` : ''}</button>
        </div>
      </div>
      <div className="macros" role="group" aria-label="Beat anpassen">
        {MACROS.map(([k, label]) => (
          <label key={k} className="slider">
            <span>{label}</span>
            <input type="range" min={0} max={100} step={5} value={project.dna[k]} aria-label={`${label} (Beat DNA)`}
              onChange={(e) => onMacro(k, +e.target.value)}
              onPointerUp={onMacroCommit} onKeyUp={(e) => { if (e.key.startsWith('Arrow')) onMacroCommit(); }} />
            <output>{project.dna[k]}</output>
          </label>
        ))}
      </div>
      <p className="hint">Loslassen erzeugt den Beat mit gleichem Seed neu angepasst{lockedCount ? ` – ${lockedCount} gesperrte Spur(en) 🔒 bleiben unverändert` : ' – mit 🔒 Spuren festhalten, die du behalten willst'}.</p>
    </section>
  );
}
