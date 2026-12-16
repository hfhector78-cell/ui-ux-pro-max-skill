import { useRef, useState } from 'react';
import type { Transport } from '../audio/transport';
import {
  KIND_LABEL, PRESET_KINDS, capturePreset, exportPresets, importPresets, searchPresets,
  type Preset, type PresetKind,
} from '../core/presets';
import type { SynthPatch } from '../core/synthPatch';
import type { Project, Track } from '../core/types';
import type { PresetLib } from './usePresets';

interface Props {
  project: Project;
  track: Track;
  lib: PresetLib;
  transport: Transport;
  onApply: (p: Preset) => void;
  download: (name: string, data: BlobPart, type: string) => void;
  setStatus: (s: string) => void;
}

export function PresetPanel({ project, track, lib, transport, onApply, download, setStatus }: Props) {
  const [kind, setKind] = useState<PresetKind | ''>('');
  const [query, setQuery] = useState('');
  const [saveKind, setSaveKind] = useState<PresetKind>('mixer');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const list = searchPresets(lib.all, query, kind || undefined);

  const save = async () => {
    const r = capturePreset(saveKind, name, project, track.id);
    if (typeof r === 'string') { setMsg(r); return; }
    const err = await lib.add(r);
    setMsg(err ?? `Preset „${r.name}“ gespeichert`);
    if (!err) setName('');
  };
  const audition = (p: Preset) => {
    const patch = p.data as SynthPatch;
    transport.auditionPatch(patch, 48, 0.9, false, 0.8);
  };
  const doImport = async (f: File) => {
    const r = importPresets(await f.text());
    if ('error' in r) { setMsg(r.error); return; }
    let n = 0;
    for (const p of r.presets) { if (!(await lib.add(p))) n++; }
    setMsg(`${n} Preset${n === 1 ? '' : 's'} importiert${r.skipped ? `, ${r.skipped} ungültig/doppelt übersprungen` : ''}`);
    setStatus(`Presets importiert: ${n}`);
  };

  return (
    <section className="panel presets">
      <h3>Presets <small>{lib.user.length} eigene · {lib.factory.length} Werks-Presets</small></h3>
      <div className="row presetbar">
        <select aria-label="Preset-Art filtern" value={kind} onChange={(e) => setKind(e.target.value as PresetKind | '')}>
          <option value="">Alle Arten</option>
          {PRESET_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <input aria-label="Presets suchen" placeholder="Suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="presetlist" aria-label="Preset-Liste">
        {list.length === 0 && <li className="hint">Keine Presets gefunden.</li>}
        {list.map((p) => (
          <li key={p.id} data-kind={p.kind}>
            {editing === p.id ? (
              <input aria-label="Neuer Name" autoFocus value={draft} maxLength={48} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { void lib.rename(p.id, draft); setEditing(null); } if (e.key === 'Escape') setEditing(null); }} />
            ) : (
              <span className="pname" title={KIND_LABEL[p.kind]}>{p.name}<em>{KIND_LABEL[p.kind]}{p.factory ? ' · Werk' : ''}</em></span>
            )}
            <span className="pbtn">
              {p.kind === 'patch' && <button onClick={() => audition(p)} title="Anhören" aria-label={`${p.name} anhören`}>♪</button>}
              <button onClick={() => onApply(p)} title={p.kind === 'project' ? 'Projekt ersetzen (Undo möglich)' : `Auf Spur „${track.name}“ anwenden`}>Anwenden</button>
              {!p.factory && <button onClick={() => { setEditing(p.id); setDraft(p.name); }} title="Umbenennen" aria-label={`${p.name} umbenennen`}>✎</button>}
              {!p.factory && <button onClick={() => void lib.remove(p.id)} title="Löschen" aria-label={`${p.name} löschen`}>✕</button>}
            </span>
          </li>
        ))}
      </ul>
      <h3>Aktuellen Stand speichern</h3>
      <div className="row presetbar">
        <select aria-label="Preset-Art speichern" value={saveKind} onChange={(e) => setSaveKind(e.target.value as PresetKind)}>
          {PRESET_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <input aria-label="Preset-Name" placeholder="Name" value={name} maxLength={48} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
        <button className="accent" onClick={() => void save()}>Speichern</button>
      </div>
      <p className="hint">Mixer/Klang beziehen sich auf die aktive Spur „{track.name}“. Gesperrte Spuren werden nicht überschrieben.</p>
      <div className="row presetbar">
        <button onClick={() => download('neural-beats-presets.nbpresets.json', exportPresets(lib.user), 'application/json')} disabled={lib.user.length === 0}>Eigene exportieren</button>
        <button onClick={() => fileRef.current?.click()}>Importieren</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f); e.target.value = ''; }} />
      </div>
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  );
}
