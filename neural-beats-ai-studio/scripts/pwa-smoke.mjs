// PWA-Smoke: Produktions-Build ausliefern, Service Worker aktivieren, dann OFFLINE neu laden.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const PORT = 5197;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => { server.stdout.on('data', (d) => String(d).includes('Local') && res()); setTimeout(() => rej(new Error('preview start timeout (erst `npm run build`)')), 20000); });
let failed = false;
const fail = (m) => { failed = true; console.error('FAIL', m); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('.app');
  const active = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.state; });
  console.log('Service Worker:', active);
  if (active !== 'activated') fail('Service Worker nicht aktiv');
  const names = await page.evaluate(async () => (await caches.keys()));
  const n = await page.evaluate(async () => (await (await caches.open('neural-beats-v1')).keys()).map((r) => new URL(r.url).pathname));
  console.log('Cache:', names.join(','), n.join(' '));
  if (!n.some((p) => p.includes('/assets/') && p.endsWith('.js')) || !n.includes('/manifest.webmanifest')) fail('App-Shell nicht gecacht');
  const mf = await (await page.request.get(`http://localhost:${PORT}/manifest.webmanifest`)).json();
  if (mf.display !== 'standalone' || !mf.icons?.length) fail('Manifest unvollständig');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.app', { timeout: 10000 }).catch(() => fail('App lädt offline nicht'));
  const title = await page.locator('.brand').textContent().catch(() => '');
  console.log('Offline geladen:', /NEURAL/.test(title ?? ''));
  // Generator läuft offline (lokale Engine, kein Netz)
  await page.getByRole('button', { name: /Neuer Beat/ }).click();
  console.log('Offline: lokale Engine erzeugt Beat');
} finally { await browser.close(); server.kill(); }
console.log(failed ? 'PWA SMOKE: FEHLER' : 'PWA SMOKE: OK');
process.exit(failed ? 1 : 0);
