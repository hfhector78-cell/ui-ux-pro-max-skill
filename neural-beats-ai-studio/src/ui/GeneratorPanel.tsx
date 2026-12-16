import { useState } from 'react';
import { listGenres } from '../core/genres';
import { makeVariants } from '../core/regenerate';
import { DNA_KEYS, type DnaKey, type Project } from '../core/types';

const DNA_LABEL: Record<DnaKey, string> = {
  energy: 'Energie', aggression: 'Aggressivität', darkness: 'Dunkelheit', emotion: 'Emotionalität', complexity: 'Komplexität', groove: 'Groove',
  melodic: 'Melodik', atmosphere: 'Atmosphäre', experimental: 'Experimentierfreude', bass: 'Bassintensität', natural: 'Natürlichkeit', minimal: 'Minimalismus',
};

interface Props {
  project: Project;
  onDna: (k: DnaKey, v: number) => void;
  onFusion: (genre: string, w: number) => void;
  /** same = gleicher Seed (zeigt nur die Wirkung von DNA/Fusion) */
  onApply: (sameSeed: boolean) => void;
  onLoadVariant: (p: Project) => void;
}

export function GeneratorPanel({ project, onDna, onFusion, onApply, onLoadVariant }: Props) {
  const genres = listGenres();
  const total = Object.values(project.fusion).reduce((a, b) => a + b, 0) || 1;
  const [variants, setVariants] = useState<Project[]>([]);
  const locked = project.tracks.filter((t) => t.locked).length;
  return (
    <>
      <section className="panel">
        <h3>Genre Fusion</h3>
        {genres.map((g) => {
          const w = project.fusion[g.id] ?? 0;
          return (
            <label key={g.id} className="slider">
              <span>{g.label}</span>
              <input type="range" min={0} max={100} step={5} value={w} onChange={(e) => onFusion(g.id, +e.target.value)} />
              <output>{w > 0 ? `${Math.round((w / total) * 100)}%` : '–'}</output>
            </label>
          );
        })}
      </section>
      <section className="panel">
        <h3>Beat DNA</h3>
        {DNA_KEYS.map((k) => (
          <label key={k} className="slider">
            <span>{DNA_LABEL[k]}</span>
            <input type="range" min={0} max={100} step={1} value={project.dna[k]} onChange={(e) => onDna(k, +e.target.value)} />
            <output>{project.dna[k]}%</output>
          </label>
        ))}
        <p className="hint">50 % = neutral. Wirkt auf Muster, Skala, Tempo, Dichte, Timing und Klangparameter der <em>neu erzeugten</em> Spuren{locked ? ` (${locked} gesperrt → bleiben unverändert)` : ''}.</p>
        <div className="btnrow">
          <button className="accent" onClick={() => onApply(true)}>Anwenden (gleicher Seed)</button>
          <button onClick={() => onApply(false)}>Neuer Seed</button>
        </div>
      </section>
      <section className="panel">
        <h3>Varianten</h3>
        <button onClick={() => setVariants(makeVariants(project, 4))}>4 Varianten erzeugen</button>
        <div className="variants">
          {variants.map((v, i) => (
            <button key={v.seed} onClick={() => onLoadVariant(v)} title="Variante laden (Strg+Z geht zurück)">
              <b>{String.fromCharCode(65 + i)}</b> {v.bpm} BPM · {v.tracks.reduce((a, t) => a + t.steps.filter((s) => s.on).length, 0)} Hits
            </button>
          ))}
        </div>
        {variants.length > 0 && <p className="hint">Laden und anhören; Strg+Z springt zurück zum Original. Gesperrte Spuren sind in allen Varianten identisch.</p>}
      </section>
    </>
  );
}
