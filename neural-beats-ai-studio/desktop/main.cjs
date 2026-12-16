'use strict';
const { app, BrowserWindow, Menu, protocol, session, shell, ipcMain, safeStorage, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mimeOf, resolveStatic, CSP, KeyStore, classifyUrl } = require('./lib.cjs');

const ORIGIN = 'nb://app';
// Gepackt liegen dist/ und server/ neben main.cjs (stage.cjs), im Entwicklungsmodus im Projektordner darüber.
const ROOT = app.isPackaged ? __dirname : path.join(__dirname, '..');
const DIST = process.env.NB_DIST ? path.resolve(process.env.NB_DIST) : path.join(ROOT, 'dist');
if (process.env.NB_USERDATA) app.setPath('userData', path.resolve(process.env.NB_USERDATA));

// Eigenes Schema = stabile Herkunft → IndexedDB (Autosave, Samples) bleibt zwischen Starts erhalten.
protocol.registerSchemesAsPrivileged([{ scheme: 'nb', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let keyStore;
let backend; // { server, port }
let win;
let keyWin;

async function startBackend() {
  if (backend) await new Promise((r) => backend.server.close(r));
  const { createApp } = await import(pathToFileURL(path.join(ROOT, 'server', 'index.mjs')).href);
  const apiKey = keyStore.get() || process.env.ANTHROPIC_API_KEY || undefined;
  const server = createApp({ apiKey, baseUrl: process.env.ANTHROPIC_BASE_URL || undefined, model: process.env.ANTHROPIC_MODEL || undefined });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  backend = { server, port: server.address().port };
}

function securityHeaders(extra = {}) {
  return { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra };
}

function registerProtocol() {
  protocol.handle('nb', async (request) => {
    const u = new URL(request.url);
    if (u.host !== 'app') return new Response('Not found', { status: 404 });
    if (u.pathname.startsWith('/api/')) {
      // Nur lokale Backend-Weiterleitung; der API-Schlüssel liegt ausschließlich im Backend-Prozess.
      const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : Buffer.from(await request.arrayBuffer());
      try {
        const r = await fetch(`http://127.0.0.1:${backend.port}${u.pathname}${u.search}`, { method: request.method, headers: { 'content-type': request.headers.get('content-type') ?? 'application/json' }, body });
        return new Response(await r.arrayBuffer(), { status: r.status, headers: securityHeaders({ 'content-type': r.headers.get('content-type') ?? 'application/json' }) });
      } catch {
        return new Response(JSON.stringify({ error: 'backend_unreachable' }), { status: 502, headers: securityHeaders({ 'content-type': 'application/json' }) });
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const file = resolveStatic(DIST, u.pathname);
    if (!file) return new Response('Not found', { status: 404, headers: securityHeaders() });
    return new Response(fs.readFileSync(file), { status: 200, headers: securityHeaders({ 'content-type': mimeOf(file) }) });
  });
}

function lockDown(contents, allowOrigin) {
  contents.setWindowOpenHandler(({ url }) => {
    if (classifyUrl(url, allowOrigin) === 'external') void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    const c = classifyUrl(url, allowOrigin);
    if (c === 'allow') return;
    e.preventDefault();
    if (c === 'external') void shell.openExternal(url);
  });
  contents.on('will-attach-webview', (e) => e.preventDefault());
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#14171c', title: 'NEURAL BEATS AI STUDIO',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  lockDown(win.webContents, ORIGIN);
  void win.loadURL(`${ORIGIN}/index.html`);
  win.on('closed', () => { win = undefined; });
}

function openKeyDialog() {
  if (keyWin) return keyWin.focus();
  keyWin = new BrowserWindow({
    width: 460, height: 300, parent: win, modal: true, resizable: false, minimizable: false, backgroundColor: '#14171c', title: 'KI-Schlüssel',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  keyWin.setMenu(null);
  keyWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  keyWin.webContents.on('will-navigate', (e) => e.preventDefault());
  void keyWin.loadFile(path.join(__dirname, 'keydialog.html'));
  keyWin.on('closed', () => { keyWin = undefined; });
}

function buildMenu() {
  const dev = !app.isPackaged && process.env.NB_DEVTOOLS === '1';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Datei', submenu: [
      { label: 'KI-Schlüssel setzen/entfernen …', click: openKeyDialog },
      { type: 'separator' },
      { role: 'quit', label: 'Beenden' },
    ] },
    { label: 'Bearbeiten', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Ansicht', submenu: [
      { role: 'togglefullscreen', label: 'Vollbild' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      ...(dev ? [{ type: 'separator' }, { role: 'toggleDevTools' }] : []),
    ] },
    { label: 'Hilfe', submenu: [{ label: 'Über', click: () => dialog.showMessageBox({ message: 'NEURAL BEATS AI STUDIO – Desktop', detail: `Electron ${process.versions.electron}\nKI: ${keyStore.get() || process.env.ANTHROPIC_API_KEY ? 'Claude-API konfiguriert' : 'aus (lokale Engine)'}` }) }] },
  ]));
}

function registerIpc() {
  const fromKeyDialog = (e) => keyWin && e.sender === keyWin.webContents;
  ipcMain.handle('key:status', (e) => (fromKeyDialog(e) ? { stored: keyStore.has(), canEncrypt: keyStore.available() } : { error: 'forbidden' }));
  ipcMain.handle('key:set', async (e, k) => {
    if (!fromKeyDialog(e)) return { ok: false, error: 'forbidden' };
    const r = keyStore.set(k);
    if (r.ok) { await startBackend(); win?.webContents.reload(); }
    return r;
  });
  ipcMain.handle('key:clear', async (e) => {
    if (!fromKeyDialog(e)) return { ok: false };
    keyStore.clear(); await startBackend(); win?.webContents.reload();
    return { ok: true };
  });
}

if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    keyStore = new KeyStore(app.getPath('userData'), {
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      encrypt: (s) => safeStorage.encryptString(s),
      decrypt: (b) => safeStorage.decryptString(b),
    });
    // Nur MIDI (ohne SysEx) darf angefragt werden; Kamera, Mikrofon, Geolocation … werden verweigert.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb, details) => cb(permission === 'midi' && !details?.midiSysex));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'midi');
    registerProtocol();
    registerIpc();
    await startBackend();
    buildMenu();
    createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { backend?.server.close(); app.quit(); });
}
