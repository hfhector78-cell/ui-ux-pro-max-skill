import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const lib = createRequire(import.meta.url)('../desktop/lib.cjs');

describe('desktop/lib.cjs', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-dist-'));
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'index.html'), '<html></html>');
  fs.writeFileSync(path.join(root, 'assets', 'a.js'), 'x');
  fs.writeFileSync(path.join(path.dirname(root), 'secret.txt'), 's');

  it('löst Dateien auf und fällt für Pfade ohne Endung auf index.html zurück', () => {
    expect(lib.resolveStatic(root, '/')).toBe(path.join(root, 'index.html'));
    expect(lib.resolveStatic(root, '/assets/a.js?v=1')).toBe(path.join(root, 'assets', 'a.js'));
    expect(lib.resolveStatic(root, '/irgendwas')).toBe(path.join(root, 'index.html'));
    expect(lib.resolveStatic(root, '/assets/fehlt.js')).toBeNull();
  });
  it('blockiert Pfad-Traversal in allen Schreibweisen', () => {
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt', '/..\\secret.txt', '/a%00.js', '/%zz'])
      expect(lib.resolveStatic(root, p), p).toBeNull();
  });
  it('MIME-Typen', () => {
    expect(lib.mimeOf('x.js')).toMatch(/javascript/);
    expect(lib.mimeOf('x.webmanifest')).toMatch(/manifest/);
    expect(lib.mimeOf('x.unbekannt')).toBe('application/octet-stream');
  });
  it('CSP erlaubt nur eigene Herkunft', () => {
    expect(lib.CSP).toMatch(/default-src 'self'/);
    expect(lib.CSP).toMatch(/object-src 'none'/);
    expect(lib.CSP).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
  it('classifyUrl', () => {
    expect(lib.classifyUrl('nb://app/x', 'nb://app')).toBe('allow');
    expect(lib.classifyUrl('https://example.com', 'nb://app')).toBe('external');
    expect(lib.classifyUrl('http://example.com', 'nb://app')).toBe('deny');
    expect(lib.classifyUrl('file:///etc/passwd', 'nb://app')).toBe('deny');
    expect(lib.classifyUrl('müll', 'nb://app')).toBe('deny');
  });
  describe('KeyStore', () => {
    const crypto = (avail: boolean) => ({ isAvailable: () => avail, encrypt: (s: string) => Buffer.from(s.split('').reverse().join('')), decrypt: (b: Buffer) => b.toString().split('').reverse().join('') });
    it('speichert nur verschlüsselt und liest zurück', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-ks-'));
      const ks = new lib.KeyStore(dir, crypto(true));
      expect(ks.get()).toBeUndefined();
      expect(ks.set('sk-ant-geheim-123').ok).toBe(true);
      expect(fs.readFileSync(path.join(dir, 'api-key.bin'), 'utf8')).not.toContain('sk-ant-geheim-123');
      expect(ks.get()).toBe('sk-ant-geheim-123');
      ks.clear();
      expect(ks.has()).toBe(false);
    });
    it('speichert ohne OS-Verschlüsselung nichts und lehnt ungültige Schlüssel ab', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-ks-'));
      expect(new lib.KeyStore(dir, crypto(false)).set('sk-ant-geheim-123').ok).toBe(false);
      expect(fs.existsSync(path.join(dir, 'api-key.bin'))).toBe(false);
      expect(new lib.KeyStore(dir, crypto(true)).set('kurz').ok).toBe(false);
      expect(new lib.KeyStore(dir, crypto(true)).set('mit leerzeichen und mehr').ok).toBe(false);
    });
  });
});
