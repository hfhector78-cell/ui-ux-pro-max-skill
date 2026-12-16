// Audio-Smoke-Test in echtem Chromium: Offline-Render aller Genres (Pegel/NaN/Clipping) + Echtzeit-Play über die UI.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

import http from 'node:http';
const PORT = 5199;
const API_PORT = 8787;
// Fake-Upstream statt echter Claude-API (kein Schlüssel/Netz in CI): prüft die Kette Browser → Vite-Proxy → Backend → Upstream → UI.
let upstreamSawKey = null;
const fake = http.createServer((req, res) => {
  upstreamSawKey = req.headers['x-api-key'];
  req.resume();
  req.on('end', () => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ reply: 'Tempo auf 100 gesenkt (Fake-Upstream).', actions: [{ type: 'set_params', bpm: 100 }] }) }] }));
  });
});
await new Promise((r) => fake.listen(5300, '127.0.0.1', r));
const backend = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(API_PORT), ANTHROPIC_API_KEY: 'sk-smoke-test', ANTHROPIC_BASE_URL: 'http://127.0.0.1:5300' }, stdio: 'pipe' });
await new Promise((res, rej) => { backend.stdout.on('data', (d) => String(d).includes('Backend') && res()); setTimeout(() => rej(new Error('backend start timeout')), 10000); });

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => String(d).includes('Local') && res());
  setTimeout(() => rej(new Error('vite start timeout')), 20000);
});
let failed = false;
const fail = (m) => { failed = true; console.error('FAIL', m); };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${PORT}/`);

  const report = await page.evaluate(async () => {
    const { generateProject } = await import('/src/core/generator.ts');
    const { listGenres } = await import('/src/core/genres.ts');
    const { renderProject } = await import('/src/audio/offline.ts');
    const out = [];
    for (const g of listGenres()) {
      const p = generateProject({ genre: g.id, seed: 4242, steps: 16 });
      const buf = await renderProject(p, 4, 44100);
      let peak = 0, sum = 0, nan = 0, n = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) nan++; peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; }
      }
      // gleiche Eingabe => bitgleiches Ergebnis (Reproduzierbarkeit)
      const buf2 = await renderProject(p, 4, 44100);
      const a = buf.getChannelData(0), b = buf2.getChannelData(0);
      let same = true; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-3) { same = false; break; } // Toleranz: Float-Rauschen des Kompressors (~1e-5)
      out.push({ genre: g.id, bpm: p.bpm, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4), nan, same });
    }
    return out;
  });
  console.table(report);
  for (const r of report) {
    if (r.nan > 0) fail(`${r.genre}: NaN/Inf im Signal`);
    if (r.rms < 0.01) fail(`${r.genre}: praktisch stumm (RMS ${r.rms})`);
    if (r.peak > 0.99) fail(`${r.genre}: Clipping (peak ${r.peak})`);
    if (!r.same) fail(`${r.genre}: Render nicht reproduzierbar`);
  }

  const dnaReport = await page.evaluate(async () => {
    const { generateProject } = await import('/src/core/generator.ts');
    const { renderProject } = await import('/src/audio/offline.ts');
    const dnaMax = Object.fromEntries(['energy','aggression','darkness','emotion','complexity','groove','melodic','atmosphere','experimental','bass','natural','minimal'].map((k) => [k, 100]));
    const cases = [
      ['fusion 50/30/20', { fusion: { trap: 50, techno: 30, oriental: 20 }, seed: 7 }],
      ['dna alles 100', { genre: 'drill', seed: 3, dna: dnaMax }],
      ['dna alles 0', { genre: 'house', seed: 3, dna: Object.fromEntries(Object.keys(dnaMax).map((k) => [k, 0])) }],
    ];
    const out = [];
    for (const [name, o] of cases) {
      const buf = await renderProject(generateProject({ ...o, steps: 16 }), 4, 44100);
      let peak = 0, sum = 0, nan = 0, n = 0;
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) nan++; peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } }
      out.push({ name, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4), nan });
    }
    return out;
  });
  console.table(dnaReport);
  for (const r of dnaReport) { if (r.nan || r.rms < 0.01 || r.peak > 0.99) fail(`${r.name}: Pegel/NaN-Problem`); }

  // Echtzeit: Play drücken, Pegel am Master-Analyser lesen
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(2500);
  const live = await page.evaluate(() => ({ peak: +document.getElementById('master-meter').dataset.peak }));
  const stepHit = await page.locator('.cell.play').count();
  console.log('Echtzeit-Peak:', live.peak, '· Playhead-Zellen:', stepHit);
  if (!(live.peak > 0.02)) fail('Echtzeit: kein Signal am Master');
  if (stepHit < 1) fail('Playhead nicht sichtbar');
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => +document.getElementById('master-meter').dataset.peak);
  console.log('Peak nach Stop:', after);
  if (after > 0.05) fail('Nach Stop noch Signal');

  // UI-Interaktion: Step togglen, Undo
  const cell = page.getByLabel('Kick Step 2');
  const before = await cell.getAttribute('aria-pressed');
  await cell.click();
  if ((await cell.getAttribute('aria-pressed')) === before) fail('Step-Toggle ohne Wirkung');
  await page.keyboard.press('Control+z');
  if ((await cell.getAttribute('aria-pressed')) !== before) fail('Undo ohne Wirkung');
  // Track Lock: gesperrte Bass-Spur bleibt beim Neuwürfeln identisch, Rest ändert sich
  const snap = (label) => page.locator('.row', { hasText: label }).locator('.cell').evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed')).join(''));
  const bassBefore = await snap('808 Bass');
  const hatBefore = await snap('Closed Hat');
  await page.locator('.row', { hasText: '808 Bass' }).getByTitle(/Spur sperren/).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /Neuer Beat/ }).click();
  if ((await snap('808 Bass')) !== bassBefore) fail('Gesperrte Bass-Spur wurde verändert');
  if ((await snap('Closed Hat')) === hatBefore) fail('Ungesperrte Spur hat sich nicht verändert');

  // KI Producer lokal
  await page.getByRole('tab', { name: 'KI Producer' }).click();
  await page.locator('.producer select').selectOption('local');
  await page.getByLabel('Nachricht an den KI Producer').fill('Erstelle einen düsteren Trap Beat mit 140 BPM');
  await page.getByRole('button', { name: 'Senden' }).click();
  await page.waitForSelector('.msg.ai .badge.local');
  if ((await page.locator('input[type=number]').first().inputValue()) !== '140') fail('Lokaler Producer: BPM nicht auf 140 gesetzt');
  if ((await snap('808 Bass')) !== bassBefore) fail('Lokaler Producer hat gesperrte Bass-Spur verändert');

  // KI Producer via Backend (Fake-Upstream)
  const apiReqs = [];
  page.on('request', (r) => r.url().includes('/api/producer') && apiReqs.push(r.headers()));
  await page.locator('.producer select').selectOption('auto');
  await page.getByLabel('Nachricht an den KI Producer').fill('Mach es etwas langsamer');
  await page.getByRole('button', { name: 'Senden' }).click();
  await page.waitForSelector('.msg.ai .badge.claude', { timeout: 10000 });
  if ((await page.locator('input[type=number]').first().inputValue()) !== '100') fail('Claude-Pfad: BPM nicht auf 100 gesetzt');
  if (upstreamSawKey !== 'sk-smoke-test') fail('Backend hat den Schlüssel nicht an den Upstream gesendet');
  if (apiReqs.length !== 1 || JSON.stringify(apiReqs[0]).includes('sk-smoke')) fail('Schlüssel im Browser-Request sichtbar!');
  if (!(await page.locator('.chip', { hasText: 'Claude (externe KI)' }).count())) fail('Engine-Anzeige zeigt Claude nicht an');

  // DNA & Fusion Panel
  await page.getByRole('tab', { name: 'DNA & Fusion' }).click();
  await page.getByRole('button', { name: '4 Varianten erzeugen' }).click();
  if ((await page.locator('.variants button').count()) !== 4) fail('Varianten fehlen');
  await page.getByRole('button', { name: /Anwenden/ }).click();

  if (errors.length) fail('Konsolenfehler: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  backend.kill();
  fake.close();
}
console.log(failed ? 'AUDIO SMOKE: FEHLER' : 'AUDIO SMOKE: OK');
process.exit(failed ? 1 : 0);
