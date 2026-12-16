import { useEffect, useRef } from 'react';
import type { Transport } from '../audio/transport';
import type { Fx, Mixer as MixerT, Project, Track } from '../core/types';

interface Props {
  project: Project;
  transport: Transport;
  selected: string;
  onSelect: (id: string) => void;
  onTrack: (id: string, patch: Partial<Track>) => void;
  onMixer: (id: string, m: MixerT) => void;
  onFx: (fx: Fx) => void;
}

const dbOf = (v: number) => (v > 1e-5 ? 20 * Math.log10(v) : -Infinity);
const fmtDb = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)}` : '−∞');

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="slider"><span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
      <output>{fmt ? fmt(value) : value}</output></label>
  );
}

export function MixerView({ project, transport, selected, onSelect, onTrack, onMixer, onFx }: Props) {
  const bars = useRef(new Map<string, HTMLElement>());
  const peaks = useRef(new Map<string, HTMLElement>());
  const masterBar = useRef<HTMLElement>(null);
  const info = useRef<HTMLElement>(null);
  const corr = useRef<HTMLElement>(null);
  const clip = useRef<HTMLButtonElement>(null);
  const spec = useRef<HTMLCanvasElement>(null);
  const clipped = useRef(false);
  const msHist = useRef<number[]>([]);

  useEffect(() => {
    let raf = 0;
    const freq = new Float32Array(1024);
    const hold = new Map<string, number>();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const g = transport.graph;
      for (const t of project.tracks) {
        const l = g ? g.levels(t.id) : { peak: 0, rms: 0 };
        const h = Math.max(l.peak, (hold.get(t.id) ?? 0) * 0.95);
        hold.set(t.id, h);
        const fill = bars.current.get(t.id), pk = peaks.current.get(t.id);
        if (fill) fill.style.height = `${Math.max(0, Math.min(100, ((dbOf(l.rms) + 60) / 60) * 100))}%`;
        if (pk) { pk.style.bottom = `${Math.max(0, Math.min(100, ((dbOf(h) + 60) / 60) * 100))}%`; pk.classList.toggle('hot', h > 0.95); }
      }
      if (g) {
        const m = g.masterStats();
        const peak = Math.max(m.peakL, m.peakR), rms = Math.max(m.rmsL, m.rmsR);
        if (peak >= 0.97) clipped.current = true;
        // Kurzzeit-Lautheit: gleitender RMS über ~3 s (NICHT ITU-R BS.1770 K-gewichtet → nur Näherung)
        msHist.current.push(rms * rms); if (msHist.current.length > 180) msHist.current.shift();
        const ms = msHist.current.reduce((a, b) => a + b, 0) / msHist.current.length;
        if (masterBar.current) masterBar.current.style.width = `${Math.max(0, Math.min(100, ((dbOf(peak) + 60) / 60) * 100))}%`;
        if (info.current) info.current.textContent = `Peak ${fmtDb(dbOf(peak))} dBFS · RMS ${fmtDb(dbOf(rms))} dBFS · ~3 s RMS ${fmtDb(10 * Math.log10(ms + 1e-12))} dBFS`;
        if (corr.current) { corr.current.style.left = `${((m.correlation + 1) / 2) * 100}%`; corr.current.title = `Stereo-Korrelation ${m.correlation.toFixed(2)}`; }
        const c = spec.current;
        if (c) {
          g.spectrum(freq);
          const x = c.getContext('2d')!;
          x.fillStyle = '#0b0c0f'; x.fillRect(0, 0, c.width, c.height);
          const nyq = g.ctx.sampleRate / 2;
          x.fillStyle = '#00e5ff';
          for (let px = 0; px < c.width; px++) {
            const f0 = 20 * Math.pow(1000, px / c.width), f1 = 20 * Math.pow(1000, (px + 1) / c.width);
            const b0 = Math.floor((f0 / nyq) * freq.length), b1 = Math.max(b0 + 1, Math.floor((f1 / nyq) * freq.length));
            let mx = -140; for (let b = b0; b < b1; b++) mx = Math.max(mx, freq[b]);
            const h = Math.max(0, Math.min(1, (mx + 100) / 80)) * c.height;
            x.fillRect(px, c.height - h, 1, h);
          }
        }
      } else { clipped.current = false; msHist.current = []; if (info.current) info.current.textContent = 'Play drücken, um Pegel zu sehen'; if (masterBar.current) masterBar.current.style.width = '0'; }
      if (clip.current) clip.current.classList.toggle('hot', clipped.current);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [project.tracks, transport]);

  const track = project.tracks.find((t) => t.id === selected) ?? project.tracks[0];
  const m = track.mixer;
  const set = (patch: Partial<MixerT>) => onMixer(track.id, { ...m, ...patch });
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const dB = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
  const fx = project.fx;

  return (
    <section className="panel mixer">
      <h3>Mixer</h3>
      <div className="strips">
        {project.tracks.map((t) => (
          <div key={t.id} className={`strip ${t.id === track.id ? 'sel' : ''}`} style={{ ['--tc' as string]: t.color }}>
            <button className="sname" onClick={() => onSelect(t.id)}><i className="dot" />{t.name}</button>
            <div className="faderwrap">
              <div className="meter" aria-hidden>
                <i ref={(el) => { if (el) bars.current.set(t.id, el); }} />
                <u ref={(el) => { if (el) peaks.current.set(t.id, el); }} />
              </div>
              <input className="fader" type="range" min={0} max={1} step={0.005} value={t.volume} aria-label={`${t.name} Lautstärke`} onChange={(e) => onTrack(t.id, { volume: +e.target.value })} />
            </div>
            <input className="pan" type="range" min={-1} max={1} step={0.01} value={t.pan} aria-label={`${t.name} Panorama`} onChange={(e) => onTrack(t.id, { pan: +e.target.value })} />
            <div className="btnrow">
              <button className={`mini ${t.mute ? 'on warn' : ''}`} onClick={() => onTrack(t.id, { mute: !t.mute })} aria-pressed={t.mute}>M</button>
              <button className={`mini ${t.solo ? 'on' : ''}`} onClick={() => onTrack(t.id, { solo: !t.solo })} aria-pressed={t.solo}>S</button>
            </div>
            <small>{Math.round(t.volume * 100)}%</small>
          </div>
        ))}
        <div className="strip master">
          <b>Master</b>
          <canvas ref={spec} width={300} height={90} aria-label="Frequenzspektrum (20 Hz – 20 kHz, logarithmisch)" />
          <div className="mbar"><i ref={masterBar} /></div>
          <small ref={info} />
          <div className="corr" title="Stereo-Korrelation: links = gegenphasig, Mitte = breit, rechts = mono"><span>−1</span><div><b ref={corr} /></div><span>+1</span></div>
          <button ref={clip} className="clip" onClick={() => { clipped.current = false; }} title="Clipping-Anzeige (Peak ≥ −0,3 dBFS) – Klick setzt zurück">CLIP</button>
        </div>
      </div>

      <div className="mixgrid">
        <div>
          <h4><i className="dot" style={{ background: track.color }} />Kanal: {track.name}</h4>
          <Slider label="Gain" value={m.gain} min={-24} max={24} step={0.5} onChange={(v) => set({ gain: v })} fmt={dB} />
          <Slider label="EQ Tiefen" value={m.eq.low} min={-18} max={18} step={0.5} onChange={(v) => set({ eq: { ...m.eq, low: v } })} fmt={dB} />
          <Slider label="EQ Mitten" value={m.eq.mid} min={-18} max={18} step={0.5} onChange={(v) => set({ eq: { ...m.eq, mid: v } })} fmt={dB} />
          <Slider label="EQ Höhen" value={m.eq.high} min={-18} max={18} step={0.5} onChange={(v) => set({ eq: { ...m.eq, high: v } })} fmt={dB} />
          <label className="slider"><span>Filter</span>
            <span className="seg">{(['off', 'lp', 'hp'] as const).map((f) => <button key={f} className={m.filter.type === f ? 'on' : ''} onClick={() => set({ filter: { ...m.filter, type: f } })}>{f === 'off' ? 'Aus' : f === 'lp' ? 'Tiefpass' : 'Hochpass'}</button>)}</span></label>
          <Slider label="Cutoff" value={Math.log10(m.filter.freq)} min={Math.log10(20)} max={Math.log10(20000)} step={0.01} onChange={(v) => set({ filter: { ...m.filter, freq: Math.round(Math.pow(10, v)) } })} fmt={() => `${m.filter.freq >= 1000 ? (m.filter.freq / 1000).toFixed(1) + ' k' : m.filter.freq} Hz`} />
          <label className="slider"><span>Kompressor</span>
            <span className="seg"><button className={m.comp.on ? 'on' : ''} aria-pressed={m.comp.on} onClick={() => set({ comp: { ...m.comp, on: !m.comp.on } })}>{m.comp.on ? 'An' : 'Aus'}</button></span></label>
          <Slider label="Threshold" value={m.comp.threshold} min={-60} max={0} step={1} onChange={(v) => set({ comp: { ...m.comp, threshold: v } })} fmt={(v) => `${v} dB`} />
          <Slider label="Ratio" value={m.comp.ratio} min={1} max={20} step={0.5} onChange={(v) => set({ comp: { ...m.comp, ratio: v } })} fmt={(v) => `${v}:1`} />
        </div>
        <div>
          <Slider label="Distortion" value={m.dist} min={0} max={1} step={0.01} onChange={(v) => set({ dist: v })} fmt={pct} />
          <label className="slider"><span>Limiter</span>
            <span className="seg"><button className={m.limiter ? 'on' : ''} aria-pressed={m.limiter} onClick={() => set({ limiter: !m.limiter })}>{m.limiter ? 'An (−3 dB)' : 'Aus'}</button></span></label>
          <Slider label="Chorus" value={m.chorus} min={0} max={1} step={0.01} onChange={(v) => set({ chorus: v })} fmt={pct} />
          <Slider label="Stereobreite" value={m.width} min={0} max={2} step={0.01} onChange={(v) => set({ width: v })} fmt={(v) => (v === 1 ? 'normal' : v === 0 ? 'mono' : pct(v))} />
          <Slider label="Send Reverb" value={m.sendReverb} min={0} max={1} step={0.01} onChange={(v) => set({ sendReverb: v })} fmt={pct} />
          <Slider label="Send Delay" value={m.sendDelay} min={0} max={1} step={0.01} onChange={(v) => set({ sendDelay: v })} fmt={pct} />
          <Slider label="Sidechain (Kick)" value={m.sidechain} min={0} max={1} step={0.01} onChange={(v) => set({ sidechain: v })} fmt={pct} />
          <p className="hint">Kette: Gain → EQ → Filter → Kompressor → Distortion → Limiter → Chorus → Breite → Pan → Fader → Sends. Inaktive Stufen sind echter Bypass. Sidechain duckt den Kanal bei jedem Kick-Treffer (Release ≈ 180 ms).</p>
        </div>
        <div>
          <h4>Return: Reverb</h4>
          <Slider label="Dauer" value={fx.reverb.decay} min={0.3} max={6} step={0.1} onChange={(v) => onFx({ ...fx, reverb: { ...fx.reverb, decay: v } })} fmt={(v) => `${v.toFixed(1)} s`} />
          <Slider label="Pegel" value={fx.reverb.level} min={0} max={1} step={0.01} onChange={(v) => onFx({ ...fx, reverb: { ...fx.reverb, level: v } })} fmt={pct} />
          <h4>Return: Delay</h4>
          <label className="slider"><span>Raster</span>
            <select value={fx.delay.division} onChange={(e) => onFx({ ...fx, delay: { ...fx.delay, division: e.target.value as Fx['delay']['division'] } })}>
              <option value="4n">1/4</option><option value="8n">1/8</option><option value="8nd">1/8 punktiert</option><option value="16n">1/16</option>
            </select><output /></label>
          <Slider label="Feedback" value={fx.delay.feedback} min={0} max={0.9} step={0.01} onChange={(v) => onFx({ ...fx, delay: { ...fx.delay, feedback: v } })} fmt={pct} />
          <Slider label="Pegel" value={fx.delay.level} min={0} max={1} step={0.01} onChange={(v) => onFx({ ...fx, delay: { ...fx.delay, level: v } })} fmt={pct} />
          <p className="hint">Lautheit: gleitender RMS (~3 s), keine ITU-konforme LUFS-Messung. Reverb = synthetischer Hall (deterministisches Rauschen).</p>
        </div>
      </div>
    </section>
  );
}
