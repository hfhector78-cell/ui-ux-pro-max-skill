/** MP3-Export (LAME via @breezystack/lamejs, LGPL-3.0) – wird erst beim Export nachgeladen (eigener Chunk). */
export async function encodeMp3(ch: Float32Array[], sampleRate: number, kbps = 192): Promise<Uint8Array> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const toI16 = (f: Float32Array) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767))); return o; };
  const l = toI16(ch[0]), r = ch.length > 1 ? toI16(ch[1]) : l;
  const enc = new Mp3Encoder(ch.length > 1 ? 2 : 1, sampleRate, kbps);
  const parts: Uint8Array[] = [];
  const block = 1152 * 10;
  for (let i = 0; i < l.length; i += block) {
    const out = ch.length > 1 ? enc.encodeBuffer(l.subarray(i, i + block), r.subarray(i, i + block)) : enc.encodeBuffer(l.subarray(i, i + block));
    if (out.length) parts.push(new Uint8Array(out));
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const res = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { res.set(p, o); o += p.length; }
  return res;
}
