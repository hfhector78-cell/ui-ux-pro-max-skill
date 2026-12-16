import { useState } from 'react';
import { encodeMp3 } from '../audio/mp3';
import { renderLoop, renderProject } from '../audio/offline';
import { encodeWav } from '../audio/wav';
import { hasSong } from '../core/arrangement';
import { makeBackup, readBackup } from '../core/backup';
import { measure } from '../core/mixAnalysis';
import { exportMidi } from '../core/midiExport';
import { allSamples, putSample } from '../core/storage';
import type { Project } from '../core/types';
import { zipStore } from '../core/zip';
import { useRef } from 'react';

interface Props {
  project: Project;
  download: (name: string, data: BlobPart | Uint8Array, type: string) => void;
  setStatus: (s: string) => void;
  onRestore: (p: Project, sampleCount: number) => void;
}

const safe = (s: string) => s.replace(/[^\w#-]+/g, '_').slice(0, 60) || 'beat';
const chans = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
const pcm = (ch: Float32Array[], sr: number) => ({ numberOfChannels: ch.length, sampleRate: sr, length: ch[0].length, getChannelData: (c: number) => ch[c] });

export function ExportStudio({ project, download, setStatus, onRestore }: Props) {
  const song = hasSong(project);
  const [scope, setScope] = useState<'song' | 'loop'>(song ? 'song' : 'loop');
  const [bars, setBars] = useState(4);
  const [kbps, setKbps] = useState(192);
  const [sr, setSr] = useState(44100);
  const [busy, setBusy] = useState('');
  const [report, setReport] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const useSong = scope === 'song' && song;
  const name = safe(project.name);
  const drums = project.tracks.filter((t) => t.kind === 'drum').map((t) => t.id);

  const run = async (label: string, fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(label); setStatus(`${label}…`);
    try { const msg = await fn(); setStatus(msg); setReport(msg); } catch (e) { setStatus(`${label} fehlgeschlagen: ${(e as Error).message}`); }
    finally { setBusy(''); }
  };
  const info = (ch: Float32Array[], rate: number) => { const m = measure(ch, rate); return `Peak ${m.peakDb.toFixed(1)} dBFS · ${m.lufs === null ? 'LUFS –' : `${m.lufs.toFixed(1)} LUFS`}${m.clipped ? ` · ${m.clipped} Clip-Samples!` : ''}`; };
  const render = (only?: string[]) => renderProject(project, { song: useSong, bars, sampleRate: sr, only });
  const lenInfo = useSong ? 'Song (ganzes Arrangement)' : `${bars} Takte Loop`;

  return (
    <div className="export">
      <h3>Export Studio</h3>
      <div className="row">
        <label className="field">Umfang
          <select value={useSong ? 'song' : 'loop'} onChange={(e) => setScope(e.target.value as 'song' | 'loop')}>
            <option value="loop">Loop (Takte wählbar)</option>
            <option value="song" disabled={!song}>Song (Arrangement){song ? '' : ' – nicht vorhanden'}</option>
          </select>
        </label>
        {!useSong && <label className="field">Takte <select value={bars} onChange={(e) => setBars(+e.target.value)}>{[1, 2, 4, 8, 16].map((n) => <option key={n}>{n}</option>)}</select></label>}
        <label className="field">Samplerate <select value={sr} onChange={(e) => setSr(+e.target.value)}><option value={44100}>44,1 kHz</option><option value={48000}>48 kHz</option></select></label>
        <label className="field">MP3 <select value={kbps} onChange={(e) => setKbps(+e.target.value)}>{[128, 192, 256, 320].map((n) => <option key={n} value={n}>{n} kbit/s</option>)}</select></label>
      </div>
      <p className="hint small">Alle Audio-Exporte rendern offline (schneller als Echtzeit) mit exakt demselben Graph wie die Wiedergabe: {lenInfo}, inkl. Ausklang von Release/Delay/Reverb.</p>

      <div className="expgrid">
        <section><h4>Audio</h4>
          <button disabled={!!busy} onClick={() => run('WAV-Export', async () => { const b = await render(); download(`${name}.wav`, encodeWav(b), 'audio/wav'); return `WAV exportiert (${lenInfo}, ${sr} Hz, 16 Bit) · ${info(chans(b), b.sampleRate)}`; })}>WAV (16 Bit)</button>
          <button disabled={!!busy} onClick={() => run('MP3-Export', async () => { const b = await render(); const mp3 = await encodeMp3(chans(b), b.sampleRate, kbps); download(`${name}.mp3`, mp3, 'audio/mpeg'); return `MP3 exportiert (${kbps} kbit/s, ${(mp3.length / 1024).toFixed(0)} KB) · Messwerte vor Kodierung: ${info(chans(b), b.sampleRate)}`; })}>MP3</button>
          <button disabled={!!busy} onClick={() => run('Loop-Export', async () => { const ch = await renderLoop(project, bars, sr); download(`${name}_loop_${bars}bars.wav`, encodeWav(pcm(ch, sr)), 'audio/wav'); return `Nahtloser Loop (${bars} Takte, Ausklang auf den Anfang gefaltet) · ${info(ch, sr)}`; })}>Nahtloser Loop (WAV)</button>
          <button disabled={!!busy} onClick={() => run('Drum-Pattern-Export (WAV)', async () => { const b = await render(drums); download(`${name}_drums.wav`, encodeWav(b), 'audio/wav'); return `Drums-WAV exportiert (${drums.length} Spuren, ${lenInfo}) · ${info(chans(b), b.sampleRate)}`; })}>Nur Drums (WAV)</button>
        </section>
        <section><h4>Stems</h4>
          <button disabled={!!busy} onClick={() => run('Stem-Export', async () => {
            const files: { name: string; data: Uint8Array }[] = [];
            let i = 0;
            for (const t of project.tracks) {
              setStatus(`Stem ${++i}/${project.tracks.length}: ${t.name}…`);
              const b = await render([t.id]);
              files.push({ name: `${String(i).padStart(2, '0')}_${safe(t.name)}.wav`, data: encodeWav(b) });
            }
            files.push({ name: `${name}_${useSong ? 'song' : 'loop'}.mid`, data: exportMidi(project, { song: useSong, bars }) });
            download(`${name}_stems.zip`, zipStore(files), 'application/zip');
            return `${project.tracks.length} Stems + MIDI als ZIP exportiert. Hinweis: Stems enthalten Kanal-FX und Sends der Spur, Sidechain-Ducking bleibt erhalten; sie summieren sich wegen Master-Kompressor/Soft-Clip nicht bit-genau zum Master.`;
          })}>Stems (ZIP: WAV je Spur + MIDI)</button>
        </section>
        <section><h4>MIDI</h4>
          <button disabled={!!busy} onClick={() => run('MIDI-Export', async () => { download(`${name}.mid`, exportMidi(project, { song: useSong, bars }), 'audio/midi'); return `MIDI exportiert (${lenInfo}, Typ 1, 480 PPQ, Drums auf Kanal 10 nach GM) – enthält Swing, Microtiming, Ratchets, Akkorde und die deterministisch aufgelöste Probability.`; })}>Komplett (.mid)</button>
          <button disabled={!!busy} onClick={() => run('Drum-MIDI', async () => { download(`${name}_drums.mid`, exportMidi(project, { song: useSong, bars, trackIds: drums }), 'audio/midi'); return `Drum-Pattern als MIDI exportiert (${drums.length} Spuren, GM-Belegung)`; })}>Nur Drum-Pattern (.mid)</button>
        </section>
        <section><h4>Projekt</h4>
          <button disabled={!!busy} onClick={() => run('Backup', async () => {
            const smp = await allSamples();
            const txt = makeBackup(project, smp.map((s) => ({ meta: s.meta, wav: s.wav })));
            download(`${name}.nbbackup.json`, txt, 'application/json');
            return `Backup gespeichert (${(txt.length / 1024 / 1024).toFixed(2)} MB, enthält ${project.tracks.filter((t) => t.sampleId).length ? 'die benutzten Samples' : 'keine Samples'})`;
          })}>Backup inkl. Samples</button>
          <button disabled={!!busy} onClick={() => file.current?.click()}>Backup / Projekt wiederherstellen</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            void run('Wiederherstellung', async () => {
              const r = readBackup(await f.text());
              if (!r.ok) throw new Error(r.errors.join('; '));
              for (const s of r.samples) await putSample({ meta: s.meta, wav: s.wav });
              onRestore(r.project, r.samples.length);
              return `Wiederhergestellt: ${r.project.name}, ${r.samples.length} Sample(s)${r.warnings.length ? `, ${r.warnings.length} Warnung(en)` : ''}`;
            });
          }} />
        </section>
      </div>
      {busy && <p className="hint" role="status">⏳ {busy}…</p>}
      {report && !busy && <p className="hint small" role="status">{report}</p>}
      <p className="hint small">Der Autosave läuft weiterhin automatisch in IndexedDB. Presets/Vorlagen-Verwaltung ist noch nicht umgesetzt (siehe TASKS.md). MP3-Kodierung nutzt LAME über @breezystack/lamejs (LGPL-3.0).</p>
    </div>
  );
}
