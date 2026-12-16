import { useRef, useState } from 'react';
import type { Action } from '../core/actions';
import { localProducer } from '../core/localProducer';
import type { Project } from '../core/types';
import { askClaude } from './ai';

interface Msg { role: 'user' | 'ai'; source?: 'claude' | 'local'; text: string; log?: string[] }

interface Props {
  project: Project;
  aiAvailable: boolean;
  /** Wendet Aktionen als EINEN Undo-Schritt an und gibt das Protokoll zurück */
  onActions: (actions: Action[], source: 'claude' | 'local') => string[];
}

const EXAMPLES = ['Erstelle einen düsteren Trap Beat mit 140 BPM', '50% Trap 30% Techno 20% Oriental', 'Mach die 808 aggressiver', 'Erstelle komplexere Hi-Hat-Rolls', 'Verändere ausschließlich die Drums', 'Verbessere den Groove', 'Analysiere meinen Beat'];

export function ProducerPanel({ project, aiAvailable, onActions }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'auto' | 'local'>('auto');
  const hist = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const useClaude = aiAvailable && mode === 'auto';

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', text: message }]);
    let reply: Msg;
    try {
      if (!useClaude) throw new Error('local');
      const a = await askClaude(message, project, hist.current);
      const log = onActions(a.actions, 'claude');
      hist.current = [...hist.current, { role: 'user' as const, content: message }, { role: 'assistant' as const, content: a.reply }].slice(-6);
      reply = { role: 'ai', source: 'claude', text: a.reply, log: [...log, ...a.warnings] };
    } catch (e) {
      const fallback = (e as Error).message !== 'local';
      const r = localProducer(message, project);
      const log = onActions(r.actions, 'local');
      reply = { role: 'ai', source: 'local', text: (fallback ? `Claude nicht erreichbar (${(e as Error).message}) – lokal verarbeitet.\n` : '') + r.reply, log };
    }
    setMsgs((m) => [...m, reply]);
    setBusy(false);
  };

  return (
    <section className="panel producer">
      <h3>KI Producer
        <small className={`badge ${useClaude ? 'claude' : 'local'}`}>{useClaude ? 'Claude (extern)' : 'Lokal (Regeln)'}</small>
      </h3>
      <label className="hint">Quelle:{' '}
        <select value={mode} onChange={(e) => setMode(e.target.value as 'auto' | 'local')}>
          <option value="auto">{aiAvailable ? 'Claude (Backend aktiv)' : 'Auto – Backend ohne Schlüssel → lokal'}</option>
          <option value="local">Nur lokal (offline)</option>
        </select>
      </label>
      <div className="chat" aria-live="polite">
        {msgs.length === 0 && <p className="hint">Schreibe einen Wunsch oder wähle ein Beispiel. Änderungen sind mit Strg+Z rückgängig zu machen; gesperrte Spuren (🔒) bleiben unberührt.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === 'ai' && <span className={`badge ${m.source}`}>{m.source === 'claude' ? 'Claude' : 'Lokal'}</span>}
            <p>{m.text}</p>
            {m.log?.map((l, j) => <small key={j}>↳ {l}</small>)}
          </div>
        ))}
        {busy && <p className="hint">Denke nach…</p>}
      </div>
      <div className="examples">{EXAMPLES.map((e) => <button key={e} onClick={() => void send(e)} disabled={busy}>{e}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="chat-input">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Erstelle eine emotionale Piano-Melodie" maxLength={2000} aria-label="Nachricht an den KI Producer" />
        <button type="submit" className="accent" disabled={busy || !text.trim()}>Senden</button>
      </form>
    </section>
  );
}
