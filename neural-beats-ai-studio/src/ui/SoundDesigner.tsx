import { useEffect, useState } from 'react';
import type { Transport } from '../audio/transport';
import { renderPatch } from '../audio/soundRender';
import { ensureBuiltinGenerators } from '../audio/soundRender';
import { listGenerators } from '../core/plugins';
import { FILTERS, LFO_TARGETS, NOISE_COLORS, TABLES, WAVES, cleanPatch, defaultPatch, designFromText, type SynthPatch } from '../core/synthPatch';
import { noteName } from '../core/theory';
import type { Project, Track } from '../core/types';
import { askSound } from './ai';

interface Props {
  project: Project;
  transport: Transport;
  aiAvailable: boolean;
  activeTrack: Track | undefined;
  onApplyTrack: (trackId: string, patch: SynthPatch) => void;
  onNewTrack: (name: string, kind: 'drum' | 'bass' | 'melody', patch: SynthPatch) => void;
  onToSample: (name: string, ch: Float32Array[], sr: number) => Promise<void>;
  setStatus: (s: string) => void;
}

const EXAMPLES = ['Tiefe verzerrte 808', 'Warme analoge Bassline', 'Harte Techno-Kick', 'Metallische Snare', 'Atmosphärischer Synthesizer', 'Düsterer Bell-Sound', 'Cinematic Pad', 'Kurze aggressive Percussion'];

function S({ label, v, min, max, step, onChange, unit = '' }: { label: string; v: number; min: number; max: number; step: number; onChange: (n: number) => void; unit?: string }) {
  return <label className="slider"><span>{label}</span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => onChange(+e.target.value)} /><output>{Number.isInteger(step) ? v : v.toFixed(step < 0.01 ? 3 : 2)}{unit}</output></label>;
}
function Sel<T extends string>({ label, v, opts, onChange }: { label: string; v: T; opts: readonly T[]; onChange: (v: T) => void }) {
  return <label className="field">{label}<select value={v} onChange={(e) => onChange(e.target.value as T)}>{opts.map((o) => <option key={o}>{o}</option>)}</select></label>;
}

export function SoundDesigner({ project, transport, aiAvailable, activeTrack, onApplyTrack, onNewTrack, onToSample, setStatus }: Props) {
  const [text, setText] = useState('Tiefe verzerrte 808');
  const [patch, setPatchRaw] = useState<SynthPatch>(() => designFromText('Tiefe verzerrte 808').patch);
  const [kind, setKind] = useState<'drum' | 'bass' | 'melody'>('bass');
  const [name, setName] = useState('808');
  const [rules, setRules] = useState<string[]>(() => designFromText('Tiefe verzerrte 808').rules);
  const [source, setSource] = useState<'lokal' | 'Claude' | 'manuell'>('lokal');
  const [busy, setBusy] = useState(false);
  const setPatch = (fn: (p: SynthPatch) => SynthPatch) => { setPatchRaw((p) => cleanPatch(fn(structuredClone(p)))); setSource('manuell'); };
  useEffect(() => { ensureBuiltinGenerators(); }, []);

  const local = () => { const r = designFromText(text); setPatchRaw(r.patch); setKind(r.kind); setName(r.name); setRules(r.rules); setSource('lokal'); setStatus(`Sound lokal erzeugt (regelbasiert, ohne KI-Modell): ${r.name}`); transport.auditionPatch(r.patch, r.kind === 'bass' ? 36 : 60, 0.9, r.kind === 'drum'); };
  const claude = async () => {
    setBusy(true);
    try { const r = await askSound(text); setPatchRaw(r.patch); setKind(r.kind); setName(r.name); setRules([r.reply || 'Von Claude erzeugte Parameter (validiert und geklemmt).']); setSource('Claude'); setStatus(`Sound-Parameter von Claude: ${r.name} (Klang: lokale Synthese)`); transport.auditionPatch(r.patch, r.kind === 'bass' ? 36 : 60, 0.9, r.kind === 'drum'); }
    catch (e) { setStatus(`Claude-Sound fehlgeschlagen: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const play = (note: number) => transport.auditionPatch(patch, note, 0.9, kind === 'drum', 0.6);
  const notes = Array.from({ length: 13 }, (_, i) => (kind === 'bass' ? 36 : 60) + i);
  const gens = listGenerators();
  const p = patch;

  return (
    <div className="sound">
      <h3>KI Sound Designer</h3>
      <p className="hint small">Beschreibung → <b>Synthesizer-Parameter</b> (Oszillatoren, FM, Wavetable, Filter, Hüllkurven, LFO, Pitch-Envelope, Glide, Sättigung/Verzerrung). Der Klang entsteht durch parametrische Synthese im Browser – <b>keine neuronale Audioerzeugung</b>. Quelle der Parameter: <span className="chip">{source === 'lokal' ? 'Lokale Regel-Engine' : source === 'Claude' ? 'Claude (externe KI) · nur Parameter' : 'Manuell bearbeitet'}</span></p>
      <div className="row">
        <input className="wide" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && local()} placeholder="z. B. Warme analoge Bassline" aria-label="Sound beschreiben" />
        <button className="accent" onClick={local}>Lokal erzeugen</button>
        <button disabled={!aiAvailable || busy} onClick={claude} title={aiAvailable ? 'Parameter von Claude über das Backend' : 'Backend/Schlüssel nicht verfügbar'}>{busy ? '…' : 'Mit Claude erzeugen'}</button>
      </div>
      <div className="row">{EXAMPLES.map((e) => <button key={e} className="ex" onClick={() => { setText(e); const r = designFromText(e); setPatchRaw(r.patch); setKind(r.kind); setName(r.name); setRules(r.rules); setSource('lokal'); }}>{e}</button>)}</div>
      {rules.length > 0 && <ul className="rules">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>}

      <div className="row keys">
        <button className="accent" onMouseDown={() => play(kind === 'drum' ? p.pitch : kind === 'bass' ? 36 : 60)} aria-label="Sound anspielen">▶ Anspielen</button>
        {kind !== 'drum' && notes.map((n) => <button key={n} className="pkey" onMouseDown={() => play(n)}>{noteName(n)}</button>)}
        <Sel label="Typ" v={kind} opts={['drum', 'bass', 'melody'] as const} onChange={(k) => setKind(k)} />
      </div>

      <div className="synthgrid">
        <fieldset><legend>Oszillator 1</legend>
          <Sel label="Welle" v={p.osc1.wave} opts={WAVES} onChange={(v) => setPatch((x) => ({ ...x, osc1: { ...x.osc1, wave: v } }))} />
          <S label="Oktave" v={p.osc1.octave} min={-3} max={3} step={1} onChange={(v) => setPatch((x) => ({ ...x, osc1: { ...x.osc1, octave: v } }))} />
          <S label="Detune" v={p.osc1.detune} min={-100} max={100} step={1} unit=" ct" onChange={(v) => setPatch((x) => ({ ...x, osc1: { ...x.osc1, detune: v } }))} />
          {p.osc1.wave === 'wavetable' && <Sel label="Tabelle" v={p.wavetable.table} opts={TABLES} onChange={(v) => setPatch((x) => ({ ...x, wavetable: { table: v } }))} />}
          {p.osc1.wave === 'fm' && <>
            <S label="FM-Verhältnis" v={p.fm.ratio} min={0.25} max={16} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, fm: { ...x.fm, ratio: v } }))} />
            <S label="FM-Index" v={p.fm.index} min={0} max={12} step={0.1} onChange={(v) => setPatch((x) => ({ ...x, fm: { ...x.fm, index: v } }))} />
            <S label="Index-Decay" v={p.fm.decay} min={0.01} max={3} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, fm: { ...x.fm, decay: v } }))} />
          </>}
        </fieldset>
        <fieldset><legend>Oszillator 2 / Sub / Rauschen</legend>
          <label className="chk"><input type="checkbox" checked={p.osc2.on} onChange={(e) => setPatch((x) => ({ ...x, osc2: { ...x.osc2, on: e.target.checked } }))} /> Osc 2 aktiv</label>
          {p.osc2.on && <>
            <Sel label="Welle" v={p.osc2.wave} opts={['sine', 'triangle', 'saw', 'square'] as const} onChange={(v) => setPatch((x) => ({ ...x, osc2: { ...x.osc2, wave: v } }))} />
            <S label="Detune" v={p.osc2.detune} min={-100} max={100} step={1} unit=" ct" onChange={(v) => setPatch((x) => ({ ...x, osc2: { ...x.osc2, detune: v } }))} />
            <S label="Mix" v={p.osc2.mix} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, osc2: { ...x.osc2, mix: v } }))} />
          </>}
          <S label="Sub" v={p.sub} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, sub: v }))} />
          <S label="Rauschen" v={p.noise.level} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, noise: { ...x.noise, level: v } }))} />
          <Sel label="Rauschfarbe" v={p.noise.color} opts={NOISE_COLORS} onChange={(v) => setPatch((x) => ({ ...x, noise: { ...x.noise, color: v } }))} />
          <S label="Rausch-Decay" v={p.noise.decay} min={0.01} max={3} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, noise: { ...x.noise, decay: v } }))} />
        </fieldset>
        <fieldset><legend>Hüllkurve (ADSR)</legend>
          <S label="Attack" v={p.amp.a} min={0.001} max={4} step={0.001} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, amp: { ...x.amp, a: v } }))} />
          <S label="Decay" v={p.amp.d} min={0.01} max={4} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, amp: { ...x.amp, d: v } }))} />
          <S label="Sustain" v={p.amp.s} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, amp: { ...x.amp, s: v } }))} />
          <S label="Release" v={p.amp.r} min={0.01} max={6} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, amp: { ...x.amp, r: v } }))} />
        </fieldset>
        <fieldset><legend>Filter</legend>
          <Sel label="Typ" v={p.filter.type} opts={FILTERS} onChange={(v) => setPatch((x) => ({ ...x, filter: { ...x.filter, type: v } }))} />
          <S label="Cutoff" v={Math.round(p.filter.cutoff)} min={40} max={18000} step={10} unit=" Hz" onChange={(v) => setPatch((x) => ({ ...x, filter: { ...x.filter, cutoff: v } }))} />
          <S label="Resonanz" v={p.filter.res} min={0.3} max={18} step={0.1} onChange={(v) => setPatch((x) => ({ ...x, filter: { ...x.filter, res: v } }))} />
          <S label="Env (Okt.)" v={p.filter.env} min={-4} max={6} step={0.1} onChange={(v) => setPatch((x) => ({ ...x, filter: { ...x.filter, env: v } }))} />
          <S label="Env-Decay" v={p.filter.envDecay} min={0.02} max={4} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, filter: { ...x.filter, envDecay: v } }))} />
        </fieldset>
        <fieldset><legend>LFO / Pitch / Glide</legend>
          <Sel label="LFO-Ziel" v={p.lfo.target} opts={LFO_TARGETS} onChange={(v) => setPatch((x) => ({ ...x, lfo: { ...x.lfo, target: v } }))} />
          <S label="LFO-Rate" v={p.lfo.rate} min={0.05} max={30} step={0.05} unit=" Hz" onChange={(v) => setPatch((x) => ({ ...x, lfo: { ...x.lfo, rate: v } }))} />
          <S label="LFO-Tiefe" v={p.lfo.depth} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, lfo: { ...x.lfo, depth: v } }))} />
          <S label="Pitch-Env" v={p.pitchEnv.amount} min={-48} max={48} step={0.5} unit=" st" onChange={(v) => setPatch((x) => ({ ...x, pitchEnv: { ...x.pitchEnv, amount: v } }))} />
          <S label="Pitch-Decay" v={p.pitchEnv.decay} min={0.005} max={2} step={0.005} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, pitchEnv: { ...x.pitchEnv, decay: v } }))} />
          <S label="Glide" v={p.glide} min={0} max={1} step={0.01} unit=" s" onChange={(v) => setPatch((x) => ({ ...x, glide: v }))} />
          {kind === 'drum' && <S label="Drum-Tonhöhe" v={p.pitch} min={12} max={96} step={1} unit=" MIDI" onChange={(v) => setPatch((x) => ({ ...x, pitch: v }))} />}
        </fieldset>
        <fieldset><legend>Sättigung / Verzerrung / Pegel</legend>
          <S label="Sättigung" v={p.sat} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, sat: v }))} />
          <S label="Verzerrung" v={p.dist} min={0} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, dist: v }))} />
          <S label="Pegel" v={p.gain} min={0.05} max={1} step={0.01} onChange={(v) => setPatch((x) => ({ ...x, gain: v }))} />
          <button onClick={() => { setPatchRaw(defaultPatch()); setSource('manuell'); }}>Zurücksetzen</button>
        </fieldset>
      </div>

      <div className="row">
        <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} aria-label="Name der Spur" />
        <button className="accent" onClick={() => onNewTrack(name || 'Synth', kind, patch)}>Als neue Spur</button>
        <button disabled={!activeTrack || activeTrack.locked || activeTrack.kind === 'sample' || (activeTrack.kind === 'drum') !== (kind === 'drum')} title="Ersetzt den Klang der gewählten Spur (Pattern bleibt); gesperrte Spuren und Spuren anderen Typs sind ausgenommen" onClick={() => activeTrack && onApplyTrack(activeTrack.id, patch)}>Auf Spur „{activeTrack?.name ?? '–'}“ anwenden</button>
        <button onClick={async () => { const ch = await renderPatch(patch, { note: kind === 'bass' ? 36 : 60, drum: kind === 'drum' }); await onToSample(name || 'Synth', ch, 44100); }}>Als Sample rendern</button>
      </div>
      <p className="hint small">Audio-Anbieter (Plugin-Schnittstelle): {gens.map((g) => `${g.name} [${g.kind === 'neural' ? 'neuronal' : 'parametrisch'}]`).join(', ') || '–'}. {gens.some((g) => g.kind === 'neural') ? '' : 'Es ist kein neuronales Audio-Modell installiert – die Schnittstelle (`AudioGenerator`) ist vorbereitet, aber ohne Modell inaktiv.'}</p>
      <p className="hint small">Projekt: {project.tracks.length} Spuren</p>
    </div>
  );
}
