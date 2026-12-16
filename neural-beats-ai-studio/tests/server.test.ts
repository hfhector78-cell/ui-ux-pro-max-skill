import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error – reines JS-Modul
import { createApp, extractJson } from '../server/index.mjs';

const listen = (s: http.Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));
let upstreamMode = 'ok';
let lastUpstream: { headers: http.IncomingHttpHeaders; body: any } | null = null;
let fake: http.Server, app: http.Server, noKey: http.Server, limited: http.Server;
let base = '', baseNoKey = '', baseLimited = '';

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      lastUpstream = { headers: req.headers, body: JSON.parse(b) };
      if (upstreamMode === 'fail') { res.writeHead(500); return res.end('boom SECRET-DETAIL'); }
      const text = upstreamMode === 'garbage' ? 'keine ahnung' : 'Klar!\n' + JSON.stringify({ reply: 'Düsterer Trap.', actions: [{ type: 'generate', genre: 'trap' }, { type: 'rm_rf' }] });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ content: [{ type: 'text', text }] }));
    });
  });
  const fp = await listen(fake);
  const mk = (extra = {}) => createApp({ apiKey: 'sk-test-123', baseUrl: `http://127.0.0.1:${fp}`, ...extra });
  app = mk(); noKey = createApp({}); limited = mk({ rateLimitPerMin: 2 });
  base = `http://127.0.0.1:${await listen(app)}`; baseNoKey = `http://127.0.0.1:${await listen(noKey)}`; baseLimited = `http://127.0.0.1:${await listen(limited)}`;
});
afterAll(() => { [fake, app, noKey, limited].forEach((s) => s.close()); });

const post = (b: string, body: unknown) => fetch(`${b}/api/producer`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ok = { message: 'Erstelle einen Trap Beat', summary: { bpm: 140 } };

describe('Backend', () => {
  it('health meldet KI-Verfügbarkeit ohne Schlüssel preiszugeben', async () => {
    const h = await (await fetch(`${base}/api/health`)).json();
    expect(h.ai).toBe(true);
    expect(JSON.stringify(h)).not.toContain('sk-test');
    expect((await (await fetch(`${baseNoKey}/api/health`)).json()).ai).toBe(false);
  });
  it('ohne Schlüssel: 503 no_key', async () => {
    const r = await post(baseNoKey, ok);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe('no_key');
  });
  it('leitet an Upstream weiter (Schlüssel nur im Header), filtert Aktionen', async () => {
    upstreamMode = 'ok';
    const r = await post(base, { ...ok, history: [{ role: 'user', content: 'hi' }, { role: 'system', content: 'evil' }] });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.reply).toBe('Düsterer Trap.');
    expect(j.actions).toEqual([{ type: 'generate', genre: 'trap' }]);
    expect(JSON.stringify(j)).not.toContain('sk-test');
    expect(lastUpstream!.headers['x-api-key']).toBe('sk-test-123');
    expect(lastUpstream!.body.system).toContain('locked');
    expect(lastUpstream!.body.messages).toHaveLength(2); // system-Rolle aus History verworfen
  });
  it('Fehler des Upstreams werden generisch gemeldet (keine Details)', async () => {
    upstreamMode = 'fail';
    const r = await post(base, ok);
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain('SECRET-DETAIL');
    upstreamMode = 'garbage';
    const g = await post(base, ok);
    expect(g.status).toBe(502);
    expect((await g.json()).error).toBe('bad_model_output');
  });
  it('validiert Eingaben', async () => {
    expect((await post(base, 'kein json')).status).toBe(400);
    expect((await post(base, { message: '', summary: {} })).status).toBe(400);
    expect((await post(base, { message: 'x'.repeat(2001), summary: {} })).status).toBe(400);
    expect((await post(base, { message: 'x', summary: { pad: 'y'.repeat(250_000) } })).status).toBe(413);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
  it('Rate-Limit', async () => {
    upstreamMode = 'ok';
    const s = [];
    for (let i = 0; i < 3; i++) s.push((await post(baseLimited, ok)).status);
    expect(s).toEqual([200, 200, 429]);
  });
  it('extractJson', () => {
    expect(extractJson('x {"a":1} y')).toEqual({ a: 1 });
    expect(extractJson('nix')).toBeNull();
  });
});
