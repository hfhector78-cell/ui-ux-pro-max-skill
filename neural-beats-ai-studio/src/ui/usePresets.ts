import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAX_PRESETS, factoryPresets, type Preset } from '../core/presets';
import { allPresets, deletePreset, putPreset } from '../core/storage';

/** Preset-Bibliothek: Werks-Presets (Code) + Nutzer-Presets (IndexedDB). */
export function usePresets() {
  const [user, setUser] = useState<Preset[]>([]);
  const factory = useMemo(() => factoryPresets(), []);
  useEffect(() => { void allPresets().then(setUser); }, []);

  const add = useCallback(async (p: Preset): Promise<string | null> => {
    if (user.length >= MAX_PRESETS) return `Maximal ${MAX_PRESETS} eigene Presets.`;
    try { await putPreset(p); } catch { return 'Speichern fehlgeschlagen (IndexedDB nicht verfügbar?).'; }
    setUser((l) => [p, ...l.filter((x) => x.id !== p.id)]);
    return null;
  }, [user.length]);

  const rename = useCallback(async (id: string, name: string): Promise<void> => {
    const n = name.trim().slice(0, 48);
    const cur = user.find((p) => p.id === id);
    if (!cur || !n) return;
    const next = { ...cur, name: n };
    await putPreset(next);
    setUser((l) => l.map((p) => (p.id === id ? next : p)));
  }, [user]);

  const remove = useCallback(async (id: string): Promise<void> => {
    await deletePreset(id);
    setUser((l) => l.filter((p) => p.id !== id));
  }, []);

  return { factory, user, all: useMemo(() => [...user, ...factory], [user, factory]), add, rename, remove };
}
export type PresetLib = ReturnType<typeof usePresets>;
