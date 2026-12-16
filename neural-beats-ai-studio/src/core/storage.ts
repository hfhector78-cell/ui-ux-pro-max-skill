import { validateProject } from './validate';
import type { Project } from './types';
import { cleanPreset, type Preset } from './presets';

const DB = 'neural-beats';
const STORE = 'projects';
const KEY = 'autosave';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 3);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
      if (!r.result.objectStoreNames.contains('samples')) r.result.createObjectStore('samples');
      if (!r.result.objectStoreNames.contains('presets')) r.result.createObjectStore('presets');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function saveAutosave(p: Project): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(JSON.stringify(p), KEY);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function loadAutosave(): Promise<Project | null> {
  try {
    const db = await open();
    const raw = await new Promise<unknown>((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(KEY);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    if (typeof raw !== 'string') return null;
    const v = validateProject(JSON.parse(raw));
    return v.ok ? v.project : null;
  } catch {
    return null; // z. B. privater Modus ohne IndexedDB
  }
}

/** Sample-Bibliothek: Metadaten + 16-Bit-WAV-Bytes je Sample. */
export interface StoredSample { meta: import('../audio/samples').SampleMeta; wav: Uint8Array }

export async function putSample(s: StoredSample): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('samples', 'readwrite');
    tx.objectStore('samples').put(s, s.meta.id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function allSamples(): Promise<StoredSample[]> {
  try {
    const db = await open();
    const rows = await new Promise<StoredSample[]>((res, rej) => {
      const r = db.transaction('samples').objectStore('samples').getAll();
      r.onsuccess = () => res(r.result as StoredSample[]);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows.filter((r) => r?.meta?.id && r.wav);
  } catch {
    return [];
  }
}

export async function deleteSample(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('samples', 'readwrite');
    tx.objectStore('samples').delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

/** Preset-Bibliothek (nur Nutzer-Presets; Werks-Presets kommen aus dem Code). */
export async function putPreset(p: Preset): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('presets', 'readwrite');
    tx.objectStore('presets').put(p, p.id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function allPresets(): Promise<Preset[]> {
  try {
    const db = await open();
    const rows = await new Promise<unknown[]>((res, rej) => {
      const r = db.transaction('presets').objectStore('presets').getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return rows.map(cleanPreset).filter((p): p is Preset => p !== null).sort((a, b) => b.created - a.created);
  } catch {
    return [];
  }
}

export async function deletePreset(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('presets', 'readwrite');
    tx.objectStore('presets').delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}
