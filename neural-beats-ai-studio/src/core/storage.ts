import { validateProject } from './validate';
import type { Project } from './types';

const DB = 'neural-beats';
const STORE = 'projects';
const KEY = 'autosave';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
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
