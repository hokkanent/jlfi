import { M_LAT, mLon, dist, bearing, angleDiff } from './geo.js';

const CELL = 0.01;
const key = (cx, cy) => cx * 100000 + cy;

/** Rataverkko suunnattuina puolireunoina: h = reuna * 2 + suunta. */
export class RailGraph {
  constructor(edges) {
    this.edges = [];
    this.nodes = [];
    this.grid = new Map();
    const ids = new Map();
    const node = p => {
      const k = p[0].toFixed(6) + ',' + p[1].toFixed(6);
      let id = ids.get(k);
      if (id === undefined) { id = this.nodes.length; ids.set(k, id); this.nodes.push([]); }
      return id;
    };
    for (const e of edges) {
      const p = e.pts, cum = new Float64Array(p.length);
      for (let i = 1; i < p.length; i++) cum[i] = cum[i - 1] + dist(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]);
      const len = cum[p.length - 1];
      if (!(len > 0)) continue;
      const id = this.edges.length, n = p.length;
      const a = node(p[0]), b = node(p[n - 1]);
      this.edges.push({
        pts: p, cum, len, a, b, flags: e.flags,
        startBrg: bearing(...p[0], ...p[1]), endBrg: bearing(...p[n - 2], ...p[n - 1]),
      });
      this.nodes[a].push(id * 2); this.nodes[b].push(id * 2 + 1);
      for (let i = 1; i < n; i++) {
        const x0 = Math.floor(Math.min(p[i - 1][0], p[i][0]) / CELL), x1 = Math.floor(Math.max(p[i - 1][0], p[i][0]) / CELL);
        const y0 = Math.floor(Math.min(p[i - 1][1], p[i][1]) / CELL), y1 = Math.floor(Math.max(p[i - 1][1], p[i][1]) / CELL);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
          const k = key(x, y); let c = this.grid.get(k);
          if (!c) this.grid.set(k, c = []);
          c.push(id, i);
        }
      }
    }
  }
  len(h) { return this.edges[h >> 1].len; }
  startBrg(h) { const e = this.edges[h >> 1]; return h & 1 ? (e.endBrg + 180) % 360 : e.startBrg; }
  endBrg(h) { const e = this.edges[h >> 1]; return h & 1 ? (e.startBrg + 180) % 360 : e.endBrg; }
  /** Jatkot puolireunan päästä, suorin ensin. Juna ei voi kääntyä jyrkästi. */
  next(h) {
    const e = this.edges[h >> 1], n = h & 1 ? e.a : e.b, out = this.endBrg(h), r = [];
    for (const g of this.nodes[n]) {
      if (g === (h ^ 1)) continue;
      const t = Math.abs(angleDiff(out, this.startBrg(g)));
      if (t < 50) r.push([t, g]);
    }
    return r.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  /** Lähimmät reunat, enintään yksi osuma reunaa kohti: { e, s, d, brg }. */
  nearest(lon, lat, radius) {
    const kx = mLon(lat), best = new Map();
    const cx = Math.floor(lon / CELL), cy = Math.floor(lat / CELL);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) {
      const c = this.grid.get(key(x, y));
      if (!c) continue;
      for (let j = 0; j < c.length; j += 2) {
        const e = this.edges[c[j]], i = c[j + 1], p = e.pts[i - 1], q = e.pts[i];
        const ax = (p[0] - lon) * kx, ay = (p[1] - lat) * M_LAT, dx = (q[0] - p[0]) * kx, dy = (q[1] - p[1]) * M_LAT;
        const L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
        const d = Math.hypot(ax + dx * t, ay + dy * t);
        if (d > radius) continue;
        const o = best.get(c[j]);
        if (!o || d < o.d) best.set(c[j], { e: c[j], s: e.cum[i - 1] + (e.cum[i] - e.cum[i - 1]) * t, d });
      }
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }
  /** Puolireunan pisteet välillä s0..s1 (matka puolireunan alusta), päätepisteet mukana. */
  slice(h, s0, s1) {
    const e = this.edges[h >> 1], rev = h & 1, L = e.len;
    const a = rev ? L - s1 : s0, b = rev ? L - s0 : s1, r = [this.at(e, a)];
    for (let i = 0; i < e.pts.length; i++) if (e.cum[i] > a + 0.01 && e.cum[i] < b - 0.01) r.push(e.pts[i]);
    r.push(this.at(e, b));
    return rev ? r.reverse() : r;
  }
  at(e, s) {
    const c = e.cum;
    let i = 1; while (i < c.length - 1 && c[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - c[i - 1]) / (c[i] - c[i - 1] || 1))), p = e.pts[i - 1], q = e.pts[i];
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  /**
   * Reitti paikasta {h, s} jollekin kohteista [{h, s, cost}]. Palauttaa halvimman
   * { target, steps:[[h, s0, s1]], len } tai null. Vaihteessa poikkeaminen maksaa vähän,
   * jotta juna pysyy omalla raiteellaan GPS-kohinasta huolimatta.
   */
  route(from, targets, maxLen) {
    const byEdge = new Map();
    for (const t of targets) { let l = byEdge.get(t.h); if (!l) byEdge.set(t.h, l = []); l.push(t); }
    let best = null;
    const seen = new Map(), q = [{ h: from.h, base: -from.s, cost: -from.s, prev: null }];
    while (q.length) {
      let m = 0; for (let i = 1; i < q.length; i++) if (q[i].cost < q[m].cost) m = i;
      const c = q[m]; q[m] = q[q.length - 1]; q.pop();
      if (seen.has(c.h) || (best && c.cost > best.cost)) continue;
      if (c.prev) seen.set(c.h, 1);
      for (const t of byEdge.get(c.h) || []) {
        if (!c.prev && t.s < from.s) continue;
        const cost = c.cost + t.s + t.cost;
        if (c.base + t.s <= maxLen && (!best || cost < best.cost)) best = { cost, c, t };
      }
      const end = c.base + this.len(c.h);
      if (end > maxLen) continue;
      this.next(c.h).forEach((g, i) => { if (!seen.has(g)) q.push({ h: g, base: end, cost: c.cost + this.len(c.h) + (i ? 40 : 0), prev: c }); });
    }
    if (!best) return null;
    const chain = []; for (let c = best.c; c; c = c.prev) chain.unshift(c);
    const steps = chain.map((c, i) => [c.h, i ? 0 : from.s, i === chain.length - 1 ? best.t.s : this.len(c.h)]);
    return { target: best.t, steps, len: best.c.base + best.t.s };
  }
  /** Kulje suorinta reittiä eteenpäin; palauttaa pisteet lähtöpisteestä alkaen. */
  walk(h, s, length) {
    const pts = []; let left = length;
    for (let guard = 0; guard < 400; guard++) {
      const L = this.len(h), e = Math.min(L, s + left), sl = this.slice(h, s, e);
      for (const p of pts.length ? sl.slice(1) : sl) pts.push(p);
      left -= e - s;
      if (left <= 0.01) break;
      const n = this.next(h); if (!n.length) break;
      h = n[0]; s = 0;
    }
    return pts;
  }
}

/** Reunojen tunnukset, jotka osuvat laatikkoon keskipisteen ympärillä. */
export function edgesNear(g, lon, lat, radius) {
  const dx = radius / mLon(lat), dy = radius / M_LAT, ids = new Set();
  for (let x = Math.floor((lon - dx) / CELL); x <= Math.floor((lon + dx) / CELL); x++)
    for (let y = Math.floor((lat - dy) / CELL); y <= Math.floor((lat + dy) / CELL); y++) {
      const c = g.grid.get(key(x, y)); if (c) for (let i = 0; i < c.length; i += 2) ids.add(c[i]);
    }
  return ids;
}
