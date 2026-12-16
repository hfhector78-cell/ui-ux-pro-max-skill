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


  // ================= Phase 3 =================
  // (a) Mixer-Effekte messbar wirksam (Offline-Render)
  const mix = await page.evaluate(async () => {
    const { generateProject } = await import('/src/core/generator.ts');
    const { renderProject } = await import('/src/audio/offline.ts');
    const rms = (buf, a, b, ch = 0) => { const d = buf.getChannelData(ch); const i0 = Math.floor(a * buf.sampleRate), i1 = Math.floor(b * buf.sampleRate); let s = 0; for (let i = i0; i < i1; i++) s += d[i] * d[i]; return Math.sqrt(s / (i1 - i0)); };
    const mk = (ids, tweak) => { const p = generateProject({ genre: 'trap', seed: 808, steps: 16 }); p.tracks.forEach((t) => { t.pan = 0; t.mute = !ids.includes(t.id); }); tweak?.(p); return p; };
    const r = {};
    const bassOnly = (sc) => mk(['bass'], (p) => { p.tracks.find((t) => t.id === 'bass').mixer.sidechain = sc; p.tracks.find((t) => t.id === 'kick').mute = true; });
    const a = await renderProject(bassOnly(0), 1), b = await renderProject(bassOnly(1), 1);
    r.sidechain = rms(b, 0.01, 0.09) / rms(a, 0.01, 0.09);
    const e0 = await renderProject(mk(['bass']), 1), e1 = await renderProject(mk(['bass'], (p) => (p.tracks.find((t) => t.id === 'bass').mixer.eq.low = 18)), 1);
    r.eqLow = rms(e1, 0, 1.2) / rms(e0, 0, 1.2);
    const f0 = await renderProject(mk(['hatC']), 1), f1 = await renderProject(mk(['hatC'], (p) => (p.tracks.find((t) => t.id === 'hatC').mixer.filter = { type: 'lp', freq: 300 })), 1);
    r.lowpass = rms(f1, 0, 1.4) / rms(f0, 0, 1.4);
    const v0 = await renderProject(mk(['snare']), 1), v1 = await renderProject(mk(['snare'], (p) => { const m = p.tracks.find((t) => t.id === 'snare').mixer; m.sendReverb = 1; }), 1);
    r.reverbTail = rms(v1, 1.9, 2.9) / (rms(v0, 1.9, 2.9) + 1e-6);
    const w = await renderProject(mk(['hatC', 'perc', 'melody', 'kick'], (p) => p.tracks.forEach((t) => (t.mixer.width = 0))), 1);
    const L = w.getChannelData(0), R = w.getChannelData(1); let md = 0; for (let i = 0; i < L.length; i++) md = Math.max(md, Math.abs(L[i] - R[i]));
    r.widthMonoDiff = md;
    const x = await renderProject(mk(['kick', 'snare', 'bass', 'melody', 'hatC'], (p) => p.tracks.forEach((t) => { Object.assign(t.mixer, { gain: 12, dist: 1, limiter: true, chorus: 1, width: 2, sendReverb: 1, sendDelay: 1, sidechain: 0.5, comp: { on: true, threshold: -30, ratio: 12 }, filter: { type: 'hp', freq: 200 }, eq: { low: 18, mid: -18, high: 18 } }); })), 2);
    let pk = 0, bad = 0; for (let c = 0; c < 2; c++) for (const v of x.getChannelData(c)) { if (!Number.isFinite(v)) bad++; pk = Math.max(pk, Math.abs(v)); }
    r.extremePeak = pk; r.extremeNaN = bad;
    return r;
  });
  console.log('Mixer-Messungen:', JSON.stringify(Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, +v.toFixed(4)]))));
  if (!(mix.sidechain < 0.6)) fail(`Sidechain wirkt nicht (Verhältnis ${mix.sidechain})`);
  if (!(mix.eqLow > 1.5)) fail(`EQ-Tiefen +18 dB wirkt nicht (${mix.eqLow})`);
  if (!(mix.lowpass < 0.2)) fail(`Tiefpass wirkt nicht (${mix.lowpass})`);
  if (!(mix.reverbTail > 8)) fail(`Reverb-Send erzeugt keinen Nachhall (${mix.reverbTail})`);
  if (!(mix.widthMonoDiff < 1e-3)) fail(`Breite 0 ist nicht mono (${mix.widthMonoDiff})`);
  if (mix.extremeNaN > 0 || mix.extremePeak > 0.99) fail(`Extreme Mixer-Einstellungen: NaN=${mix.extremeNaN} Peak=${mix.extremePeak}`);

  // (b) Piano Roll
  await page.getByRole('tab', { name: 'Piano Roll' }).click();
  const roll = page.locator('.rollgrid');
  const nBefore = await page.locator('.rollgrid .note:not(.ghost)').count();
  const bb = await roll.boundingBox();
  await page.mouse.click(bb.x + 26 * 5 + 10, bb.y + 15 * 10 + 5);
  const nAfter = await page.locator('.rollgrid .note:not(.ghost)').count();
  if (nAfter !== nBefore + 1) fail(`Piano Roll: Note nicht gesetzt (${nBefore}→${nAfter})`);
  await page.locator('.roll select').selectOption('min');
  if ((await page.locator('.rollgrid .note.ghost').count()) < 2) fail('Piano Roll: Akkord-Zusatztöne fehlen');
  await page.keyboard.press('Delete');
  if ((await page.locator('.rollgrid .note:not(.ghost)').count()) !== nBefore) fail('Piano Roll: Entf löscht Note nicht');

  // (c) Sample Studio: Import, Bounce, Analyse, Bearbeitung, Chop → Pads
  const { writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const sr = 44100, n = sr * 2, pcm = Buffer.alloc(44 + n * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + n * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(sr, 24); pcm.writeUInt32LE(sr * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / sr) * 12000), 44 + i * 2);
  const wavPath = `${tmpdir()}/nb-smoke-tone.wav`;
  writeFileSync(wavPath, pcm);
  await page.getByRole('tab', { name: 'Sample Studio' }).click();
  await page.locator('.studio input[type=file]').setInputFiles(wavPath);
  await page.waitForSelector('.library li .nm:has-text("nb-smoke-tone")', { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('.editor .hint')?.textContent?.includes('Tonart'), null, { timeout: 15000 });
  const toneInfo = await page.locator('.editor .hint').first().textContent();
  console.log('Import-Analyse:', toneInfo.trim());
  if (!/Tonart ≈ A /.test(toneInfo)) fail('Tonart-Erkennung (440 Hz Sinus) ergibt nicht A');
  const lenBefore = toneInfo.match(/(\d+\.\d+) s/)[1];
  await page.getByRole('button', { name: 'Normalize' }).click();
  await page.getByRole('button', { name: 'Reverse' }).click();
  await page.locator('.editor .field', { hasText: 'Pitch' }).locator('input').fill('3');
  await page.getByRole('button', { name: 'Pitch Shift' }).click();
  await page.waitForFunction(() => document.querySelector('.status')?.textContent?.includes('Pitch'), null, { timeout: 15000 });
  const lenAfter = (await page.locator('.editor .hint').first().textContent()).match(/(\d+\.\d+) s/)[1];
  if (Math.abs(+lenAfter - +lenBefore) > 0.01) fail(`Pitch Shift ändert Länge (${lenBefore}→${lenAfter})`);
  await page.getByRole('button', { name: 'Als Kopie', exact: true }).click();
  await page.waitForSelector('.library li .nm:has-text("(Kopie)")');
  await page.getByRole('button', { name: 'Beat als Sample rendern' }).click();
  await page.waitForSelector('.library li .nm:has-text("Takte")', { timeout: 20000 });
  await page.locator('.library li .nm:has-text("Takte")').first().click();
  await page.getByRole('button', { name: 'In gleiche Teile' }).click();
  await page.getByRole('button', { name: /Chop → Pads/ }).click();
  await page.waitForSelector('.padgrid');
  const padLabel = await page.getByLabel(/^Pad 1:/).getAttribute('aria-label');
  console.log('Pad 1 nach Chop:', padLabel);
  if (!/Takte|Trap|Sample/i.test(padLabel)) fail('Chop hat Pad 1 nicht belegt');
  const stepsBefore = await (async () => { await page.getByRole('tab', { name: 'Step Sequencer' }).click(); const c = await page.locator('.row', { hasText: 'Takte' }).locator('.cell.on').count(); await page.getByRole('tab', { name: 'MPC Pads' }).click(); return c; })();
  // Aufnahme: Pad 1 per Taste bei laufender Wiedergabe
  await page.getByRole('button', { name: /Aufnahme/ }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyZ');
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyX');
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('tab', { name: 'Step Sequencer' }).click();
  const stepsAfter = await page.locator('.row', { hasText: 'Takte' }).locator('.cell.on').count();
  console.log('Aufgenommene Steps auf Sample-Spur:', stepsBefore, '→', stepsAfter);
  if (stepsAfter <= stepsBefore) fail('Echtzeitaufnahme schreibt keine Steps');

  // (d) Mixer-Ansicht live
  await page.getByRole('tab', { name: 'Mixer' }).click();
  await page.getByRole('button', { name: 'Play' }).click();
  const meterH = await page.locator('.strip').first().locator('.meter i').evaluate(async (e) => { let mx = 0; for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 40)); mx = Math.max(mx, parseFloat(e.style.height || '0')); } return mx; });
  const minfo = await page.locator('.strip.master small').textContent();
  console.log('Mixer live: Kick-Meter', meterH.toFixed(1), '% ·', minfo);
  if (!(meterH > 0)) fail('Mixer: Kanalpegel bewegt sich nicht');
  if (!/Peak/.test(minfo)) fail('Mixer: Master-Messwerte fehlen');
  await page.locator('.mixgrid').getByRole('button', { name: 'Aus' }).first().click().catch(() => {});
  await page.getByRole('button', { name: 'Stop' }).click();

  if (errors.length) fail('Konsolenfehler: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  backend.kill();
  fake.close();
}
console.log(failed ? 'AUDIO SMOKE: FEHLER' : 'AUDIO SMOKE: OK');
process.exit(failed ? 1 : 0);
