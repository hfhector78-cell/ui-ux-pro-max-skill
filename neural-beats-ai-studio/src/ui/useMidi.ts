import { useCallback, useEffect, useRef, useState } from 'react';
import { parseMidi } from '../core/midi';

/** Web-MIDI-Eingang. Nicht mit echter Hardware getestet (siehe TESTING.md); Parser ist unit-getestet. */
export function useMidi(onNoteOn: (note: number, vel: number) => void) {
  const [status, setStatus] = useState('aus');
  const [inputs, setInputs] = useState<string[]>([]);
  const cb = useRef(onNoteOn);
  cb.current = onNoteOn;
  const access = useRef<MIDIAccess | null>(null);

  const attach = useCallback((a: MIDIAccess) => {
    const names: string[] = [];
    a.inputs.forEach((inp) => {
      names.push(inp.name ?? 'MIDI');
      inp.onmidimessage = (e) => {
        const m = e.data ? parseMidi(e.data) : null;
        if (m?.type === 'noteon') cb.current(m.a, m.b / 127);
      };
    });
    setInputs(names);
    setStatus(names.length ? 'verbunden' : 'kein Gerät');
  }, []);

  const enable = useCallback(() => {
    if (!navigator.requestMIDIAccess) { setStatus('nicht unterstützt'); return; }
    navigator.requestMIDIAccess().then((a) => { access.current = a; a.onstatechange = () => attach(a); attach(a); }, () => setStatus('abgelehnt'));
  }, [attach]);

  useEffect(() => () => { access.current?.inputs.forEach((i) => { i.onmidimessage = null; }); }, []);
  return { status, inputs, enable };
}
