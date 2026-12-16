'use strict';
// Reine Hilfsfunktionen der Desktop-Hülle (ohne Electron-Import → mit Vitest testbar).
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.map': 'application/json',
};
const mimeOf = (p) => MIME[path.extname(p).toLowerCase()] ?? 'application/octet-stream';

/**
 * Löst einen URL-Pfad auf eine Datei unterhalb von `root` auf. Verhindert Pfad-Traversal (../, %2e%2e, Backslashes, NUL).
 * Pfade ohne Dateiendung fallen auf index.html zurück (SPA); fehlende Dateien MIT Endung → null (404).
 */
function resolveStatic(root, urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  const rootAbs = path.resolve(root);
  const target = path.resolve(rootAbs, '.' + path.posix.normalize('/' + p));
  if (target !== rootAbs && !target.startsWith(rootAbs + path.sep)) return null;
  let file = target;
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { /* nicht vorhanden */ }
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  if (!path.extname(p)) { const idx = path.join(rootAbs, 'index.html'); return fs.existsSync(idx) ? idx : null; }
  return null;
}

/** Content-Security-Policy der App (nur eigene Herkunft; Worker/Blob für Sample-DSP und Audio). */
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob: data:",
  "connect-src 'self' blob: data:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

/**
 * API-Schlüssel-Ablage: verschlüsselt über das Betriebssystem (Electron safeStorage → Keychain/DPAPI/libsecret).
 * Steht keine Verschlüsselung zur Verfügung, wird NICHTS gespeichert (kein Klartext auf der Platte).
 */
class KeyStore {
  constructor(dir, crypto) { this.file = path.join(dir, 'api-key.bin'); this.crypto = crypto; }
  available() { return !!this.crypto?.isAvailable(); }
  has() { return fs.existsSync(this.file); }
  set(key) {
    const k = String(key ?? '').trim();
    if (!/^[\x21-\x7e]{8,300}$/.test(k)) return { ok: false, error: 'Ungültiger Schlüssel (8–300 sichtbare ASCII-Zeichen).' };
    if (!this.available()) return { ok: false, error: 'Keine Betriebssystem-Verschlüsselung verfügbar – Schlüssel wird nicht gespeichert. Nutze die Umgebungsvariable ANTHROPIC_API_KEY.' };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, this.crypto.encrypt(k), { mode: 0o600 });
    return { ok: true };
  }
  get() {
    if (!this.has() || !this.available()) return undefined;
    try { return this.crypto.decrypt(fs.readFileSync(this.file)); } catch { return undefined; }
  }
  clear() { try { fs.rmSync(this.file, { force: true }); } catch { /* ok */ } }
}

/** Erlaubt Navigation nur innerhalb der App; alles andere wird im Systembrowser geöffnet (https) oder verworfen. */
function classifyUrl(url, appOrigin) {
  let u;
  try { u = new URL(url); } catch { return 'deny'; }
  // Benutzerdefinierte Schemata haben in WHATWG-URL origin "null" → Protokoll + Host vergleichen.
  const app = new URL(appOrigin);
  if (u.protocol === app.protocol && u.host === app.host) return 'allow';
  if (u.protocol === 'https:') return 'external';
  return 'deny';
}

module.exports = { mimeOf, resolveStatic, CSP, KeyStore, classifyUrl };
