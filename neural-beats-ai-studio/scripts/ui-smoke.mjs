// UI-Smoke: Beginner-/Pro-Modus und Preset-Verwaltung in echtem Chromium (Vite-Dev-Server, kein Backend nötig).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 5198;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => { server.stdout.on('data', (d) => String(d).includes('Local') && res()); setTimeout(() => rej(new Error('vite start timeout')), 20000); });
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) failed++; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const APP_URL = `http://localhost:${PORT}/`;
const autosave = async (page) => {
  for (let i = 0; i < 20; i++) {
    const raw = await page.evaluate(() => new Promise((res) => {
      const r = indexedDB.open('neural-beats');
      r.onerror = () => res(null);
      r.onsuccess = () => { const g = r.result.transaction('projects').objectStore('projects').get('autosave'); g.onsuccess = () => { r.result.close(); res(g.result ?? null); }; g.onerror = () => res(null); };
    }));
    if (typeof raw === 'string') return JSON.parse(raw);
    await page.waitForTimeout(500);
  }
  throw new Error('kein Autosave gefunden');
};
const tabs = (page) => page.$$eval('nav.views [role=tab]', (els) => els.map((e) => e.textContent));
try {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const bad500 = [];
  page.on('response', (r) => { if (r.status() >= 400) bad500.push(new URL(r.url()).pathname); });
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto(APP_URL);
  await page.waitForSelector('button:has-text("Neuer Beat")');

  // ---- Modus
  ok((await tabs(page)).join() === 'Step Sequencer,MPC Pads,Arrangement,Export', `Beginner (Standard): reduzierte Ansichten (${(await tabs(page)).join(', ')})`);
  ok(await page.locator('label.field:has-text("Seed")').count() === 0, 'Beginner: Seed/Länge ausgeblendet');
  ok(await page.locator('.tip').count() === 1, 'Beginner: Hilfetext sichtbar');
  ok(await page.locator('button[aria-pressed="true"]:has-text("Beginner")').count() === 1, 'Modus-Schalter zeigt Beginner');
  await page.click('.modeswitch button:has-text("Professional")');
  ok((await tabs(page)).length === 9, 'Pro: alle 9 Ansichten');
  ok(await page.locator('label.field:has-text("Seed")').count() === 1 && await page.locator('.tip').count() === 0, 'Pro: Seed sichtbar, kein Hilfetext');
  await page.click('nav.views [role=tab]:has-text("Mixer")');
  await page.click('.modeswitch button:has-text("Beginner")');
  ok(await page.locator('nav.views [role=tab][aria-selected=true]').innerText() === 'Step Sequencer', 'Wechsel zu Beginner in versteckter Ansicht → Sequencer');
  await page.click('.modeswitch button:has-text("Professional")');
  await page.reload();
  await page.waitForSelector('button:has-text("Neuer Beat")');
  ok((await tabs(page)).length === 9, 'Modus bleibt nach Reload erhalten (localStorage)');

  // ---- Presets
  await page.click('[role=tab]:has-text("Presets")');
  const names = () => page.$$eval('.presetlist li .pname', (els) => els.map((e) => e.firstChild.textContent));
  const all = await names();
  ok(all.length === 18 && all.includes('Lo-Fi Wärme') && all.includes('Dunkler Trap'), `Werks-Presets gelistet (${all.length})`);
  await page.selectOption('select[aria-label="Preset-Art filtern"]', 'dna');
  ok((await names()).every((n) => ['Dunkler Trap', 'Chill & Emotional', 'Club-Banger', 'Minimal & Hypnotisch', 'Experimentell'].includes(n)), 'Filter nach Art');
  await page.selectOption('select[aria-label="Preset-Art filtern"]', '');
  await page.fill('input[aria-label="Presets suchen"]', 'lo-fi');
  ok((await names()).join() === 'Lo-Fi Wärme', 'Suche');
  await page.waitForTimeout(2500);
  const before = await autosave(page);
  await page.click('.presetlist li:has-text("Lo-Fi Wärme") button:has-text("Anwenden")');
  await page.waitForTimeout(2500);
  const after = await autosave(page);
  const tid = 'kick';
  const cb = before.tracks.find((t) => t.id === tid).mixer, ca = after.tracks.find((t) => t.id === tid).mixer;
  ok(cb.filter.type === 'off' && ca.filter.type === 'lp' && ca.dist === 0.2, 'Werks-Mixer-Preset ändert die aktive Spur (Autosave geprüft)');
  ok(JSON.stringify(before.tracks.find((t) => t.id === 'hatC').mixer) === JSON.stringify(after.tracks.find((t) => t.id === 'hatC').mixer), 'andere Spuren unverändert');
  // Undo macht es rückgängig
  await page.click('button[title^="Rückgängig"]');
  await page.waitForTimeout(2500);
  ok((await autosave(page)).tracks.find((t) => t.id === tid).mixer.filter.type === 'off', 'Undo nimmt das Preset zurück');
  // Eigenes Preset speichern
  await page.fill('input[aria-label="Presets suchen"]', '');
  await page.selectOption('select[aria-label="Preset-Art speichern"]', 'dna');
  await page.fill('input[aria-label="Preset-Name"]', 'Mein DNA');
  await page.click('.presets button.accent');
  await page.waitForSelector('.presetlist li:has-text("Mein DNA")');
  await page.reload();
  await page.waitForSelector('button:has-text("Neuer Beat")');
  await page.click('[role=tab]:has-text("Presets")');
  ok((await names()).includes('Mein DNA'), 'Eigenes Preset überlebt Reload (IndexedDB)');
  // Umbenennen
  await page.click('button[aria-label="Mein DNA umbenennen"]');
  await page.fill('input[aria-label="Neuer Name"]', 'Umbenannt');
  await page.press('input[aria-label="Neuer Name"]', 'Enter');
  await page.waitForSelector('.presetlist li:has-text("Umbenannt")');
  ok(!(await names()).includes('Mein DNA'), 'Umbenennen');
  ok(await page.locator('.presetlist li:has-text("Lo-Fi Wärme") button[aria-label$="löschen"]').count() === 0, 'Werks-Presets nicht löschbar');
  // Export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Eigene exportieren")')]);
  const file = '/tmp/nb-presets-smoke.json';
  await dl.saveAs(file);
  const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(exp.format === 'nb-presets' && exp.presets.length === 1 && exp.presets[0].name === 'Umbenannt', 'Export: gültige Datei mit nur eigenen Presets');
  // Löschen, dann Import
  await page.click('button[aria-label="Umbenannt löschen"]');
  await page.waitForFunction(() => !document.querySelector('.presetlist')?.textContent?.includes('Umbenannt'));
  const bad = '/tmp/nb-presets-bad.json';
  fs.writeFileSync(bad, JSON.stringify({ format: 'nb-presets', version: 1, presets: [exp.presets[0], { kind: 'mixer', id: 'x y', name: 'kaputt', data: {} }, { ...exp.presets[0], id: 'evil', kind: 'mixer', name: 'Extrem', data: { gain: 1e9, dist: 99 } }] }));
  await page.locator('.presets input[type=file]').setInputFiles(bad);
  await page.waitForSelector('.presetlist li:has-text("Extrem")');
  ok((await names()).includes('Umbenannt') && !(await names()).includes('kaputt'), 'Import: gültige übernommen, ungültige verworfen');
  const msg = await page.locator('.presets [role=status]').innerText();
  ok(/2 Presets importiert, 1 ungültig/.test(msg), `Import-Meldung (${msg})`);
  await page.click('.presetlist li:has-text("Extrem") button:has-text("Anwenden")');
  await page.waitForTimeout(2500);
  const ex = (await autosave(page)).tracks.find((t) => t.id === 'kick').mixer;
  ok(ex.gain === 24 && ex.dist === 1, `Extreme Importwerte werden beim Anwenden geklemmt (gain ${ex.gain}, dist ${ex.dist})`);
  // ---- Beat-Finder
  await page.reload();
  await page.waitForSelector('.finder');
  const seedOf = () => page.inputValue('label.field:has-text("Seed") input');
  const genreOn = () => page.$eval('.finder .genres button.on', (b) => b.textContent);
  const s0 = await seedOf();
  await page.click('.finder .genres button:has-text("Techno")');
  await page.waitForTimeout(400);
  ok((await genreOn()) === 'Techno' && (await seedOf()) !== s0, 'Beat-Finder: Genre-Kachel erzeugt neuen Beat im Genre');
  ok(await page.locator('.finder-nav .big:has-text("Nächster Beat")').count() === 1, 'Beat-Finder: Wiedergabe startet automatisch');
  const sT = await seedOf();
  await page.click('.finder-nav .big');
  await page.waitForTimeout(300);
  const sN = await seedOf();
  ok(sN !== sT, 'Beat-Finder: Nächster Beat → neuer Seed');
  await page.click('button[aria-label="Vorheriger Beat"]');
  await page.waitForTimeout(300);
  ok((await seedOf()) === sT, 'Beat-Finder: ◀ kehrt zum vorherigen Beat zurück');
  const macro = page.locator('input[aria-label="Härte (Beat DNA)"]');
  const box = await macro.boundingBox();
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2);
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(600);
  const dnaNow = await page.inputValue('input[aria-label="Härte (Beat DNA)"]');
  ok(Number(dnaNow) >= 80, `Beat-Finder: Makro-Regler setzt DNA (Härte ${dnaNow})`);
  ok((await seedOf()) === sT, 'Beat-Finder: Makro-Anpassung behält den Seed');
  await page.click('button:has-text("Behalten")');
  await page.waitForTimeout(500);
  await page.click('[role=tab]:has-text("Presets")');
  await page.selectOption('select[aria-label="Preset-Art filtern"]', 'project');
  const kept = await page.$$eval('.presetlist li .pname', (els) => els.map((e) => e.firstChild.textContent));
  ok(kept.some((n) => /Techno #/.test(n)), `Beat-Finder: ⭐ Behalten legt den Beat als Projekt-Preset ab (${kept.join(', ')})`);
  await page.click('.presetlist li:has-text("Techno #") button:has-text("Anwenden")');
  await page.waitForTimeout(400);
  ok((await genreOn()) === 'Techno' && (await seedOf()) === sT, 'Gemerkter Beat lässt sich über das Preset wieder laden');

  // Ohne Backend liefert der Vite-Proxy für /api/health 500 – erwartet, alles andere nicht.
  ok(bad500.every((u) => u === '/api/health'), `Nur /api/health ohne Backend schlägt fehl (${[...new Set(bad500)].join(', ')})`);
  ok(errors.length === 0, `Keine Konsolenfehler (${errors.slice(0, 2).join(' | ')})`);
} catch (e) {
  console.log('FAIL Ausnahme:', e?.stack ?? e);
  failed++;
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? `UI SMOKE: ${failed} FEHLER` : 'UI SMOKE: OK');
process.exit(failed ? 1 : 0);
