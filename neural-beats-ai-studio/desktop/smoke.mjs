// Electron-Smoke-Test (Playwright _electron, läuft unter xvfb-run). Voraussetzung: ../dist ist gebaut.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Lokal installiertes Playwright (CI) bevorzugen, sonst das globale der Sandbox.
let _electron;
try { ({ _electron } = createRequire(import.meta.url)('playwright')); } catch { ({ _electron } = createRequire('/opt/node22/lib/node_modules/')('playwright')); }
const electronPath = createRequire(import.meta.url)('electron');

let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) failed++; };

let upstreamKey = null;
const fake = http.createServer((req, res) => {
  upstreamKey = req.headers['x-api-key'];
  req.resume();
  req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ reply: 'Tempo auf 100 gesenkt (Fake-Upstream).', actions: [{ type: 'set_params', bpm: 100 }] }) }] })); });
});
await new Promise((r) => fake.listen(5301, '127.0.0.1', r));

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-ud-'));
const launch = (env = {}) => _electron.launch({
  // NB_EXEC=<gepackte Programmdatei> testet das Installer-Paket statt der Quellen.
  executablePath: process.env.NB_EXEC || electronPath, args: process.env.NB_EXEC ? ['--no-sandbox', '--disable-gpu'] : ['--no-sandbox', '--disable-gpu', path.resolve('main.cjs')],
  env: { ...process.env, NB_USERDATA: userData, ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: 'http://127.0.0.1:5301', ...env },
});
const page1 = async (app) => { const p = await app.firstWindow(); await p.waitForSelector('button:has-text("Neuer Beat")', { timeout: 30000 }); return p; };

try {
  // ---- Lauf 1: ohne Schlüssel
  let app = await launch();
  const errors = [];
  let p = await app.firstWindow();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.waitForSelector('button:has-text("Neuer Beat")', { timeout: 30000 });
  ok(p.url().startsWith('nb://app'), `Fenster lädt über nb://app (${p.url()})`);
  const health = await p.evaluate(() => fetch('/api/health').then((r) => r.json()));
  ok(health.ai === false, 'Backend: KI aus ohne Schlüssel');
  const hdrs = await p.evaluate(() => fetch('/index.html').then((r) => ({ csp: r.headers.get('content-security-policy'), n: r.headers.get('x-content-type-options') })));
  ok(/default-src 'self'/.test(hdrs.csp ?? '') && hdrs.n === 'nosniff', 'CSP- und Sicherheits-Header gesetzt');
  const trav = await p.evaluate(() => Promise.all(['/../server/index.mjs', '/%2e%2e/package.json', '/..%2fpackage.json'].map((u) => fetch(u).then((r) => r.status))));
  ok(trav.every((s) => s === 404), `Pfad-Traversal liefert keine Dateien außerhalb (${trav})`);
  const leak = await p.evaluate(() => fetch('/%2e%2e/package.json').then((r) => r.text()));
  ok(!leak.includes('neural-beats'), 'package.json außerhalb von dist nicht auslieferbar');
  const bridge = await p.evaluate(() => ({ node: typeof require, proc: typeof process, nb: Object.keys(window.nbDesktop ?? {}) }));
  ok(bridge.node === 'undefined' && bridge.proc === 'undefined', 'Kein Node im Renderer');
  const st = await p.evaluate(() => window.nbDesktop.keyStatus());
  ok(st.error === 'forbidden', 'Schlüssel-IPC ist für das Hauptfenster gesperrt');
  await p.click('.modeswitch button:has-text("Professional")'); // Standard ist Beginner (Seed ausgeblendet)
  const seedInput = 'label.field:has-text("Seed") input';
  await p.fill(seedInput, '4242');
  await p.waitForTimeout(500);
  // Navigation / window.open
  const wins0 = app.windows().length;
  await p.evaluate(() => { window.open('https://example.com'); });
  await p.waitForTimeout(500);
  ok(app.windows().length === wins0, 'window.open wird blockiert');
  await p.evaluate(() => { location.href = 'http://example.com/'; });
  await p.waitForTimeout(800);
  ok(p.url().startsWith('nb://app'), 'Navigation auf fremde Herkunft blockiert');
  // Berechtigungen
  const perms = await p.evaluate(async () => {
    const out = {};
    try { await navigator.mediaDevices.getUserMedia({ audio: true }); out.mic = 'granted'; } catch (e) { out.mic = e.name; }
    return out;
  });
  ok(perms.mic !== 'granted', `Mikrofon verweigert (${perms.mic})`);
  // Persistenz: BPM merken (Autosave läuft zeitversetzt)
  await p.waitForTimeout(2500);
  const hasSave = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('neural-beats'); r.onsuccess = () => res([...r.result.objectStoreNames]); r.onerror = () => res(null); }));
  ok(Array.isArray(hasSave) && hasSave.length > 0, `IndexedDB vorhanden (${hasSave})`);
  const seed1 = await p.inputValue(seedInput);
  ok(seed1 === '4242', 'Seed im Lauf 1 gesetzt (4242)');
  const real = errors.filter((e) => !/Failed to load resource/.test(e)); // 404 stammen aus den absichtlichen Traversal-Anfragen
  ok(real.length === 0, `Keine Konsolen-/CSP-Fehler (${real.slice(0, 2).join(' | ')})`);
  await app.close();

  // ---- Lauf 2: Neustart → Autosave muss das Projekt wiederherstellen
  app = await launch();
  p = await page1(app);
  await p.waitForTimeout(1500);
  const seed2 = await p.inputValue(seedInput);
  ok(seed2 === '4242', `Projekt nach Neustart aus Autosave wiederhergestellt (Seed ${seed2}; Standard wäre 808)`);
  await app.close();

  // ---- Lauf 3: mit Schlüssel (Umgebungsvariable) + Fake-Upstream → KI-Kette
  app = await launch({ ANTHROPIC_API_KEY: 'sk-desktop-smoke' });
  p = await page1(app);
  const h2 = await p.evaluate(() => fetch('/api/health').then((r) => r.json()));
  ok(h2.ai === true, 'Backend: KI aktiv mit Schlüssel');
  await p.click('[role="tab"]:has-text("KI Producer")');
  await p.fill('input[aria-label="Nachricht an den KI Producer"]', 'Setze das Tempo auf 100');
  await p.press('input[aria-label="Nachricht an den KI Producer"]', 'Enter');
  await p.waitForSelector('text=Fake-Upstream', { timeout: 15000 });
  ok(upstreamKey === 'sk-desktop-smoke', 'Upstream erhielt den Schlüssel (nur serverseitig)');
  const html = await p.content();
  ok(!html.includes('sk-desktop-smoke'), 'Schlüssel taucht nicht im Renderer-DOM auf');
  await app.close();
} catch (e) {
  console.log('FAIL Ausnahme:', e?.stack ?? e);
  failed++;
} finally {
  fake.close();
  try { fs.rmSync(userData, { recursive: true, force: true }); } catch { /* Windows hält Dateien evtl. noch kurz offen */ }
}
console.log(failed ? `DESKTOP SMOKE: ${failed} FEHLER` : 'DESKTOP SMOKE: OK');
process.exit(failed ? 1 : 0);
