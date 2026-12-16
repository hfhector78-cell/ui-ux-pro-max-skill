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
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (raw.includes('Sound-Designer')) return res.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ name: 'Fake Bell', kind: 'melody', reply: 'Fake-Patch.', patch: { osc1: { wave: 'fm' }, fm: { ratio: 3.5, index: 99 }, gain: 50 } }) }] }));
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
  // Der Smoke-Test steuert alle Ansichten → Professional-Modus vorbelegen (Standard ist Beginner); Modus-Test: scripts/ui-smoke.mjs
  await page.addInitScript(() => { if (!localStorage.getItem('nb-mode')) localStorage.setItem('nb-mode', 'pro'); });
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
    const mk = (ids, tweak) => { const p = generateProject({ genre: 'trap', seed: 808, steps: 16, mix: false }); p.tracks.forEach((t) => { t.pan = 0; t.mute = !ids.includes(t.id); }); tweak?.(p); return p; };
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

  // ===== Phase 4 =====
  page.on('dialog', (d) => d.accept());
  const p4 = await page.evaluate(async () => {
    const { generateProject } = await import('/src/core/generator.ts');
    const { buildArrangement } = await import('/src/core/evolve.ts');
    const { songSteps } = await import('/src/core/arrangement.ts');
    const { renderProject, renderLoop } = await import('/src/audio/offline.ts');
    const { encodeMp3 } = await import('/src/audio/mp3.ts');
    const { exportMidi } = await import('/src/core/midiExport.ts');
    const { measure, adviseMix, applySuggestions } = await import('/src/core/mixAnalysis.ts');
    const { stepDuration } = await import('/src/core/sequencer.ts');
    const rms = (ch, a, b) => { let s = 0, n = 0; for (const c of ch) for (let i = a; i < b; i++) { s += c[i] * c[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };
    const chans = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    const out = {};
    const base = generateProject({ genre: 'trap', seed: 21, steps: 16, mix: false });
    const full = buildArrangement(base, 'edm', 21);
    const cut = (s, bars, name) => ({ ...s, name, bars, patterns: Object.fromEntries(Object.entries(s.patterns).map(([k, v]) => [k, v.slice(0, bars * 16)])) });
    // kurzer Song (Render-Zeit!): 2 Takte Breakdown, 2 Takte Drop, 1 Takt Outro
    const proj = { ...base, arrangement: [cut(full.find((s) => s.kind === 'breakdown'), 2, 'Breakdown'), cut(full.find((s) => s.kind === 'drop'), 2, 'Drop 1'), cut(full.find((s) => s.kind === 'outro'), 1, 'Outro')] };
    // 1) Song-Render: Länge, Pegel, NaN, Abschnittsdynamik
    const sd = stepDuration(proj.bpm), total = songSteps(proj);
    const buf = await renderProject(proj, { song: true, sampleRate: 44100 });
    const ch = chans(buf);
    let peak = 0, nan = 0;
    for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a !== a) nan++; else if (a > peak) peak = a; }
    out.song = { seconds: +(buf.length / buf.sampleRate).toFixed(2), expected: +(total * sd).toFixed(2), peak: +peak.toFixed(3), nan };
    let at = 0; const secRms = {};
    for (const sec of proj.arrangement) { const n = sec.bars * 16 * sd * 44100; secRms[sec.name] = +rms(ch, Math.round(at), Math.round(at + n)).toFixed(4); at += n; }
    out.secRms = secRms;
    // 2) Automation: Master-Lane 0 → 1 über die ersten 4 Takte
    const fade = { ...proj, automation: [{ id: 'l1', param: 'master', trackId: '', points: [{ t: 0, v: 0 }, { t: 48, v: 1 }] }] };
    const fb = chans(await renderProject(fade, { song: true, sampleRate: 44100 }));
    const bar = Math.round(16 * sd * 44100);
    out.fade = { first: +rms(fb, 0, bar).toFixed(5), fourth: +rms(fb, 2 * bar, 3 * bar).toFixed(5) };
    // Filter-Lane auf Hats: Tiefpass 300 Hz → 16 kHz
    const hat = proj.tracks.find((t) => t.voice === 'hatC').id;
    const allOn = { ...proj, arrangement: [{ id: 's1', kind: 'drop', name: 'D', bars: 3, tracks: proj.tracks.map((t) => t.id), patterns: {}, vel: 1 }] };
    const sweep = { ...allOn, tracks: allOn.tracks.map((t) => (t.id === hat ? { ...t, mixer: { ...t.mixer, filter: { type: 'lp', freq: 8000 } } } : t)), automation: [{ id: 'l1', param: 'filter', trackId: hat, points: [{ t: 0, v: 300 }, { t: 48, v: 16000 }] }] };
    const sb = chans(await renderProject(sweep, { song: true, sampleRate: 44100, only: [hat] }));
    out.sweep = { first: +rms(sb, 0, bar).toFixed(5), fourth: +rms(sb, 2 * bar, 3 * bar).toFixed(5) };
    // 3) Stems erhalten Sidechain-Ducking
    const bass = proj.tracks.find((t) => t.kind === 'bass').id;
    const sc = (v) => ({ ...allOn, tracks: allOn.tracks.map((t) => (t.id === bass ? { ...t, mixer: { ...t.mixer, sidechain: v } } : t)) });
    const s0 = chans(await renderProject(sc(0), { song: true, sampleRate: 44100, only: [bass] }));
    const s1 = chans(await renderProject(sc(1), { song: true, sampleRate: 44100, only: [bass] }));
    out.stemSidechain = +(rms(s1, 0, s1[0].length) / rms(s0, 0, s0[0].length)).toFixed(3);
    out.stemSolo = +rms(s0, 0, s0[0].length).toFixed(4);
    // 4) Nahtloser Loop: exakte Länge + Ausklang gefaltet (Energie am Anfang steigt gegenüber ungefaltet)
    const loop = await renderLoop(base, 2, 44100);
    out.loop = { len: loop[0].length, expected: Math.round(2 * 16 * stepDuration(base.bpm) * 44100) };
    // 5) MP3
    const sec2 = chans(await renderProject(base, { bars: 2, sampleRate: 44100, tail: 0.5 }));
    const mp3 = await encodeMp3(sec2, 44100, 192);
    out.mp3 = { bytes: mp3.length, sync: mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0, expected: Math.round((sec2[0].length / 44100) * 192000 / 8) };
    // 6) MIDI
    const mid = exportMidi(proj, { song: true });
    out.midi = { head: String.fromCharCode(...mid.slice(0, 4)), bytes: mid.length };
    // 7) Mix-Assistent im geschlossenen Kreis: heißer Mix → Vorschlag → Peak sinkt
    const hot = { ...base, masterVolume: 1, tracks: base.tracks.map((t) => ({ ...t, mixer: { ...t.mixer, gain: 12 } })) };
    const mh = { mix: measure(chans(await renderProject(hot, { bars: 2 })), 44100), tracks: {} };
    for (const t of hot.tracks) mh.tracks[t.id] = measure(chans(await renderProject(hot, { bars: 2, only: [t.id] })), 44100);
    const adv = adviseMix(hot, mh);
    const fixed = applySuggestions(hot, adv.filter((a) => a.patch.kind === 'master'));
    const after = measure(chans(await renderProject(fixed, { bars: 2 })), 44100);
    out.mix = { peakBefore: +mh.mix.peakDb.toFixed(2), lufsBefore: mh.mix.lufs && +mh.mix.lufs.toFixed(1), suggestions: adv.map((a) => a.id), peakAfter: +after.peakDb.toFixed(2), masterBefore: hot.masterVolume, masterAfter: +fixed.masterVolume.toFixed(3) };
    return out;
  });
  console.log('Phase 4 Render:', JSON.stringify(p4));
  if (Math.abs(p4.song.seconds - p4.song.expected - 1.5) > 0.05) fail('Song-Länge falsch');
  if (p4.song.nan || p4.song.peak > 0.99) fail('Song-Render: NaN/Clipping');
  if (!(p4.secRms['Drop 1'] > p4.secRms['Breakdown'] * 1.2)) fail('Drop nicht lauter als Breakdown');
  if (!(p4.fade.fourth > p4.fade.first * 5)) fail('Master-Automation wirkt nicht');
  if (!(p4.sweep.fourth > p4.sweep.first * 1.5)) fail('Filter-Automation wirkt nicht');
  if (!(p4.stemSidechain < 0.9 && p4.stemSolo > 0.001)) fail('Stem verliert Sidechain oder ist stumm');
  if (p4.loop.len !== p4.loop.expected) fail('Loop-Länge ungenau');
  if (!p4.mp3.sync || Math.abs(p4.mp3.bytes / p4.mp3.expected - 1) > 0.25) fail('MP3 ungültig');
  if (p4.midi.head !== 'MThd') fail('MIDI-Header');
  if (!(p4.mix.peakAfter < p4.mix.peakBefore) || !p4.mix.suggestions.includes('master-peak')) fail('Mix-Assistent: Vorschlag senkt Peak nicht');

  // UI: Arrangement erstellen, Song spielen, Automation, Exporte
  await page.getByRole('tab', { name: 'Arrangement' }).click();
  await page.getByLabel('Arrangement-Vorlage').selectOption('short');
  await page.getByRole('button', { name: /Arrangement erstellen/ }).click();
  const blocks = await page.locator('.timeline .block').count();
  console.log('UI Arrangement-Blöcke:', blocks);
  if (blocks !== 4) fail('Arrangement wurde nicht erstellt');
  await page.getByRole('button', { name: /Song abspielen/ }).click();
  await page.waitForTimeout(900);
  const ph = await page.locator('.timeline .playhead').count();
  const peakSong = await page.evaluate(() => 0);
  void peakSong;
  if (!ph) fail('Song-Playhead fehlt');
  await page.getByRole('button', { name: '■ Stop' }).first().click();
  await page.locator('.timeline .block').nth(2).click();
  await page.getByRole('button', { name: 'Diesen Abschnitt weiterentwickeln' }).click();
  await page.getByRole('button', { name: '+ Lane' }).click();
  const svg = page.locator('svg.laneplot');
  await svg.waitFor();
  await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  const ptsBefore = await svg.locator('circle').count();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3);
  const ptsAfter = await svg.locator('circle').count();
  console.log('Automation-Punkte:', ptsBefore, '→', ptsAfter);
  if (ptsAfter !== ptsBefore + 1) fail('Automation: Punkt setzen funktioniert nicht');

  await page.getByRole('tab', { name: 'Export' }).click();
  await page.locator('.export label', { hasText: 'Umfang' }).locator('select').selectOption('loop');
  await page.locator('.export label', { hasText: /^Takte/ }).locator('select').selectOption('1');
  const grab = async (label) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.getByRole('button', { name: label }).click()]);
    const path = await dl.path();
    const fs = await import('node:fs');
    return { name: dl.suggestedFilename(), data: fs.readFileSync(path) };
  };
  const wav = await grab(/^WAV \(16 Bit\)/);
  const mp3f = await grab(/^MP3/);
  const midf = await grab(/^Komplett/);
  const stems = await grab(/^Stems/);
  const drumMid = await grab(/Nur Drum-Pattern/);
  const loopF = await grab(/Nahtloser Loop/);
  const bak = await grab(/^Backup inkl/);
  console.log('Downloads:', [wav, mp3f, midf, stems, drumMid, loopF, bak].map((d) => `${d.name} ${d.data.length}B`).join(' · '));
  if (wav.data.subarray(0, 4).toString() !== 'RIFF' || wav.data.length < 500000) fail('WAV-Download ungültig');
  if (!(mp3f.data[0] === 0xff && (mp3f.data[1] & 0xe0) === 0xe0) && mp3f.data.subarray(0, 3).toString() !== 'ID3') fail('MP3-Download ungültig');
  if (midf.data.subarray(0, 4).toString() !== 'MThd') fail('MIDI-Download ungültig');
  if (stems.data.subarray(0, 2).toString() !== 'PK') fail('ZIP-Download ungültig');
  const { execFileSync } = await import('node:child_process');
  const fs2 = await import('node:fs');
  fs2.writeFileSync('/tmp/stems-smoke.zip', stems.data);
  try { const t = execFileSync('python3', ['-c', "import zipfile;z=zipfile.ZipFile('/tmp/stems-smoke.zip');assert z.testzip() is None;print(len(z.namelist()), 'Dateien OK')"]).toString().trim(); console.log('ZIP-Test (python zipfile):', t); } catch (e) { fail('ZIP-Struktur ungültig: ' + e.message); }
  if (drumMid.data.subarray(0, 4).toString() !== 'MThd' || drumMid.data.length >= midf.data.length) fail('Drum-MIDI ungültig');
  if (JSON.parse(bak.data.toString()).format !== 'neural-beats-backup') fail('Backup-Format');

  await page.getByRole('tab', { name: 'KI Mix' }).click();
  await page.locator('.mixai label', { hasText: 'Messen' }).locator('select').selectOption('loop');
  await page.getByRole('button', { name: 'Mix messen' }).click();
  await page.locator('.mixai .stats').waitFor({ timeout: 120000 });
  const lufsTxt = await page.locator('.mixai .stats b').first().textContent();
  const nSug = await page.locator('.sugs li').count();
  console.log('KI-Mix UI:', lufsTxt, '· Vorschläge:', nSug);
  if (!/LUFS/.test(lufsTxt)) fail('KI-Mix: keine Lautheit');

  // ===== Phase 5 =====
  const p5 = await page.evaluate(async () => {
    const { designFromText, cleanPatch } = await import('/src/core/synthPatch.ts');
    const { renderPatch } = await import('/src/audio/soundRender.ts');
    const { generateProject } = await import('/src/core/generator.ts');
    const { renderProject } = await import('/src/audio/offline.ts');
    const { bandEnergy } = await import('/src/core/mixAnalysis.ts');
    const stat = (ch) => { let pk = 0, s = 0, n = 0, nan = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const v = c[i]; if (v !== v || !isFinite(v)) { nan++; continue; } pk = Math.max(pk, Math.abs(v)); s += v * v; n++; } return { peak: pk, rms: Math.sqrt(s / n), nan }; };
    const rmsAt = (c, a, b) => { let s = 0; for (let i = a; i < b; i++) s += c[i] * c[i]; return Math.sqrt(s / Math.max(1, b - a)); };
    const texts = ['Tiefe verzerrte 808', 'Warme analoge Bassline', 'Harte Techno-Kick', 'Metallische Snare', 'Atmosphärischer Synthesizer', 'Düsterer Bell-Sound', 'Cinematic Pad', 'Kurze aggressive Percussion'];
    const out = { sounds: [] };
    for (const t of texts) {
      const d = designFromText(t);
      const ch = await renderPatch(d.patch, { note: d.kind === 'bass' ? 36 : 60, drum: d.kind === 'drum' });
      const again = await renderPatch(d.patch, { note: d.kind === 'bass' ? 36 : 60, drum: d.kind === 'drum' });
      const s = stat(ch);
      let diff = 0; for (let i = 0; i < ch[0].length; i++) diff = Math.max(diff, Math.abs(ch[0][i] - again[0][i]));
      const n = ch[0].length;
      out.sounds.push({ t, kind: d.kind, peak: +s.peak.toFixed(3), rms: +s.rms.toFixed(4), nan: s.nan, repro: diff < 1e-6, tailRatio: +(rmsAt(ch[0], Math.floor(n * 0.9), n) / Math.max(1e-9, rmsAt(ch[0], 0, Math.floor(n * 0.2)))).toFixed(3) });
    }
    // Klang folgt den Parametern: dunkel vs. hell (Höhenanteil), Tonhöhe der 808, Pitch-Envelope der Kick
    const hi = async (txt) => { const d = designFromText(txt); const c = await renderPatch(d.patch, { note: 48, seconds: 1.2 }); const b = bandEnergy(c, 44100); return b.highmid; };
    out.darkVsBright = { dark: +(await hi('dunkle Bassline')).toFixed(1), bright: +(await hi('helle Bassline')).toFixed(1) };
    const f808 = await renderPatch(designFromText('808').patch, { note: 36, seconds: 1.5 });
    const b8 = bandEnergy(f808, 44100); out.f808 = { sub: +b8.sub.toFixed(1), bass: +b8.bass.toFixed(1), mid: +b8.mid.toFixed(1) };
    const kickP = designFromText('kick').patch; const k0 = await renderPatch(kickP, { drum: true, seconds: 0.5 }); const flat = await renderPatch({ ...kickP, pitchEnv: { amount: 0, decay: 0.05 } }, { drum: true, seconds: 0.5 });
    const zc = (c, a, b) => { let z = 0; for (let i = a + 1; i < b; i++) if ((c[i - 1] < 0) !== (c[i] < 0)) z++; return z / ((b - a) / 44100) / 2; };
    out.kickPitch = { early: Math.round(zc(k0[0], 0, 1200)), late: Math.round(zc(k0[0], 5000, 7000)), flatEarly: Math.round(zc(flat[0], 0, 1200)) };
    // Extreme Eingaben bleiben endlich und begrenzt
    const crazy = cleanPatch({ osc1: { wave: 'fm', octave: 99 }, fm: { ratio: 1e9, index: 1e9 }, filter: { cutoff: 1e9, res: 1e9, env: 99 }, amp: { a: 1e9, d: 1e9, r: 1e9 }, dist: 9, sat: 9, gain: 9, lfo: { target: 'filter', rate: 1e9, depth: 9 } });
    const cs = stat(await renderPatch(crazy, { seconds: 1.5 }));
    out.crazy = { peak: +cs.peak.toFixed(3), nan: cs.nan };
    // Synth-Spur im echten Mixer-Graph (Offline) → Stem
    const base = generateProject({ genre: 'trap', seed: 3, steps: 16 });
    const d = designFromText('Warme analoge Bassline');
    const q = { ...base, tracks: [...base.tracks, { ...base.tracks[0], id: 'syn1', name: 'Synth', kind: 'bass', voice: 'synth', patch: d.patch, steps: base.tracks[0].steps.map((s, i) => ({ ...s, on: i % 4 === 0, note: 36 })) }] };
    const stem = await renderProject(q, { bars: 1, only: ['syn1'] });
    out.synthStem = +stat([stem.getChannelData(0), stem.getChannelData(1)]).rms.toFixed(4);
    return out;
  });
  console.log('Phase 5 Klang:', JSON.stringify(p5));
  for (const s of p5.sounds) {
    if (s.nan || s.peak < 0.02 || s.peak > 1.2 || !s.repro) fail(`Sound „${s.t}“: peak=${s.peak} nan=${s.nan} repro=${s.repro}`);
    if (s.kind === 'drum' && !(s.tailRatio < 0.2)) fail(`Drum „${s.t}“ klingt nicht aus (${s.tailRatio})`);
  }
  if (!(p5.darkVsBright.bright > p5.darkVsBright.dark + 3)) fail('„hell“ nicht heller als „dunkel“');
  if (!(Math.max(p5.f808.sub, p5.f808.bass) > p5.f808.mid + 15)) fail('808 hat keinen Tiefbass-Schwerpunkt');
  if (!(p5.kickPitch.early > p5.kickPitch.late * 1.4 && p5.kickPitch.early > p5.kickPitch.flatEarly * 1.3)) fail('Kick-Pitch-Envelope wirkt nicht');
  if (p5.crazy.nan || p5.crazy.peak > 1.5) fail('Extreme Patch-Werte nicht begrenzt');
  if (!(p5.synthStem > 0.003)) fail('Synth-Spur im Mixer stumm');

  // UI: Sound Designer
  await page.getByRole('tab', { name: 'Sound Designer' }).click();
  await page.getByLabel('Sound beschreiben').fill('Düsterer Bell-Sound');
  await page.getByRole('button', { name: 'Lokal erzeugen' }).click();
  const rulesN = await page.locator('.sound .rules li').count();
  const typ = await page.locator('.sound .chip').first().textContent();
  console.log('Sound-UI: Regeln', rulesN, '·', typ);
  if (rulesN < 2 || !/Lokale Regel-Engine/.test(typ)) fail('Sound Designer: lokale Erzeugung nicht sichtbar gekennzeichnet');
  const cutoffBefore = await page.locator('.synthgrid .slider', { hasText: 'Cutoff' }).locator('output').textContent();
  await page.locator('.synthgrid .slider', { hasText: 'Cutoff' }).locator('input').fill('900');
  const chip2 = await page.locator('.sound .chip').first().textContent();
  if (!/Manuell/.test(chip2)) fail('Manuelle Änderung wird nicht gekennzeichnet');
  console.log('Cutoff', cutoffBefore, '→', await page.locator('.synthgrid .slider', { hasText: 'Cutoff' }).locator('output').textContent());
  await page.getByRole('button', { name: 'Mit Claude erzeugen' }).click();
  await page.waitForFunction(() => /Claude/.test(document.querySelector('.sound .chip')?.textContent ?? ''), null, { timeout: 15000 });
  const idx = await page.locator('.synthgrid .slider', { hasText: 'FM-Index' }).locator('output').textContent();
  console.log('Claude-Patch (Fake) geklemmt: FM-Index', idx);
  if (parseFloat(idx) > 12) fail('Claude-Patch nicht geklemmt');
  const nTracks0 = await page.evaluate(() => document.querySelectorAll('.strip').length);
  void nTracks0;
  await page.getByRole('button', { name: 'Als neue Spur' }).click();
  await page.getByRole('tab', { name: 'Step Sequencer' }).click();
  const hasSynthRow = await page.getByText('Fake Bell').count();
  console.log('Neue Synth-Spur im Sequencer:', hasSynthRow > 0);
  if (!hasSynthRow) fail('Neue Synth-Spur fehlt im Sequencer');
  await page.getByRole('button', { name: 'Play' }).click();
  const sPeak = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 1500)); return document.querySelector('.strip.master small')?.textContent ?? ''; });
  await page.getByRole('button', { name: 'Stop' }).click();
  void sPeak;

  if (errors.length) fail('Konsolenfehler: ' + errors.join(' | '));
} finally {
  await browser.close();
  server.kill();
  backend.kill();
  fake.close();
}
console.log(failed ? 'AUDIO SMOKE: FEHLER' : 'AUDIO SMOKE: OK');
process.exit(failed ? 1 : 0);
