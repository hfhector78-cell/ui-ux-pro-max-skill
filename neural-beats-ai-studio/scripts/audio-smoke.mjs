// Audio-Smoke-Test in echtem Chromium: Offline-Render aller Genres (Pegel/NaN/Clipping) + Echtzeit-Play über die UI.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const PORT = 5199;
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
  if (errors.length) fail('Konsolenfehler: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? 'AUDIO SMOKE: FEHLER' : 'AUDIO SMOKE: OK');
process.exit(failed ? 1 : 0);
