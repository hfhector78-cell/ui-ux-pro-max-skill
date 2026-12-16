import { useCallback, useRef, useState } from 'react';

interface State<T> { past: T[]; present: T; future: T[] }

/** Undo/Redo mit Zusammenfassung schneller Änderungen (z. B. Slider-Drag) über `coalesceKey`. */
export function useHistory<T>(initial: T) {
  const [s, setS] = useState<State<T>>({ past: [], present: initial, future: [] });
  const last = useRef<{ key: string; at: number } | null>(null);

  const set = useCallback((next: T | ((p: T) => T), coalesceKey?: string) => {
    const now = performance.now();
    const merge = !!coalesceKey && last.current?.key === coalesceKey && now - last.current.at < 800;
    last.current = coalesceKey ? { key: coalesceKey, at: now } : null;
    setS((st) => {
      const present = typeof next === 'function' ? (next as (p: T) => T)(st.present) : next;
      if (present === st.present) return st;
      return { past: merge ? st.past : [...st.past.slice(-99), st.present], present, future: [] };
    });
  }, []);
  const undo = useCallback(() => {
    last.current = null;
    setS((st) => (st.past.length ? { past: st.past.slice(0, -1), present: st.past[st.past.length - 1], future: [st.present, ...st.future] } : st));
  }, []);
  const redo = useCallback(() => {
    last.current = null;
    setS((st) => (st.future.length ? { past: [...st.past, st.present], present: st.future[0], future: st.future.slice(1) } : st));
  }, []);
  /** Ersetzt den Zustand ohne Verlauf (z. B. Laden des Autosaves). */
  const reset = useCallback((p: T) => { last.current = null; setS({ past: [], present: p, future: [] }); }, []);

  return { project: s.present, set, undo, redo, reset, canUndo: s.past.length > 0, canRedo: s.future.length > 0 };
}
