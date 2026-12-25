// Tiivis binäärimuoto rataverkolle: jokainen reuna on murtoviiva, pisteet
// 1e-6 asteen kokonaislukuina, delta + zigzag + varint.
export function encodeRails(edges) {
  const out = [];
  const varint = n => { while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); };
  const zig = n => varint(n < 0 ? -n * 2 - 1 : n * 2);
  varint(edges.length);
  let px = 0, py = 0;
  for (const e of edges) {
    varint(e.flags || 0);
    varint(e.pts.length);
    for (const [lon, lat] of e.pts) {
      const x = Math.round(lon * 1e6), y = Math.round(lat * 1e6);
      zig(x - px); zig(y - py); px = x; py = y;
    }
  }
  return Uint8Array.from(out);
}
export function decodeRails(buf) {
  let i = 0;
  const varint = () => { let r = 0, m = 1, b; do { b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
  const zig = () => { const n = varint(); return n % 2 ? -(n + 1) / 2 : n / 2; };
  const n = varint(), edges = [];
  let x = 0, y = 0;
  for (let k = 0; k < n; k++) {
    const flags = varint(), c = varint(), pts = new Array(c);
    for (let j = 0; j < c; j++) { x += zig(); y += zig(); pts[j] = [x / 1e6, y / 1e6]; }
    edges.push({ flags, pts });
  }
  return edges;
}
