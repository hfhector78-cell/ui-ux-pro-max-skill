/** Minimaler ZIP-Writer (nur „stored“, keine Kompression – WAVs komprimieren kaum, spart eine Abhängigkeit). */
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; data: Uint8Array }[], date = new Date(2026, 0, 1)): Uint8Array {
  const enc = new TextEncoder();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const w = (n: number, bytes: number) => { const o: number[] = []; for (let i = 0; i < bytes; i++) o.push((n >>> (8 * i)) & 255); return o; };
  for (const f of files) {
    const name = enc.encode(f.name.replace(/[\\/:*?"<>|]/g, '_'));
    const crc = crc32(f.data);
    const local = Uint8Array.from([
      ...w(0x04034b50, 4), ...w(20, 2), ...w(0x0800, 2), ...w(0, 2), ...w(dosTime, 2), ...w(dosDate, 2),
      ...w(crc, 4), ...w(f.data.length, 4), ...w(f.data.length, 4), ...w(name.length, 2), ...w(0, 2), ...name,
    ]);
    central.push(Uint8Array.from([
      ...w(0x02014b50, 4), ...w(20, 2), ...w(20, 2), ...w(0x0800, 2), ...w(0, 2), ...w(dosTime, 2), ...w(dosDate, 2),
      ...w(crc, 4), ...w(f.data.length, 4), ...w(f.data.length, 4), ...w(name.length, 2), ...w(0, 2), ...w(0, 2),
      ...w(0, 2), ...w(0, 2), ...w(0, 4), ...w(offset, 4), ...name,
    ]));
    parts.push(local, f.data);
    offset += local.length + f.data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = Uint8Array.from([...w(0x06054b50, 4), ...w(0, 2), ...w(0, 2), ...w(files.length, 2), ...w(files.length, 2), ...w(cdSize, 4), ...w(offset, 4), ...w(0, 2)]);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
