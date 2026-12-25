import { dist, bearing, clamp } from './geo.js';

const SNAP = 90;        // m, GPS-pisteen suurin etäisyys raiteesta
const TAIL = 1500;      // m, junan taakse säilytettävä reitti
const AHEAD = 700;      // m, ennakointi viimeisen havainnon ohi

/** Yhden junan liike: GPS-havainnot sovitetaan raiteille ja paikka lasketaan niiden väliin. */
export class Motion {
  constructor(graph) { this.g = graph; this.pos = null; this.fixes = []; this.path = []; this.disp = null; this.offRail = false; }

  reset() { this.pos = null; this.fixes = []; this.path = []; this.disp = null; }

  /** @param f {lon, lat, t (ms), speed (km/h)}  @param toward [lon, lat] seuraava asema */
  addFix(f, toward) {
    const last = this.fixes[this.fixes.length - 1];
    if (last && f.t <= last.t) return;
    const near = this.g.nearest(f.lon, f.lat, SNAP);
    if (!near.length) return this.free(f, last);
    if (this.offRail) { this.reset(); this.offRail = false; }
    if (!this.pos || !last) return this.start(f, near, toward);

    const straight = dist(last.lon, last.lat, f.lon, f.lat);
    if (f.speed < 4 && straight < 35) return this.push(f, last.s); // seisova juna: ohita GPS-kohina
    const targets = [];
    for (const c of near) for (const dir of [0, 1]) {
      const L = this.g.edges[c.e].len;
      targets.push({ h: c.e * 2 + dir, s: dir ? L - c.s : c.s, cost: (c.d / 4) ** 2 * 10 });
    }
    const r = this.g.route(this.pos, targets, straight * 1.6 + 400);
    if (!r || r.len > straight * 1.6 + 250) {
      if (straight < 60) return this.push(f, last.s);
      // Ei jatku eteenpäin: juna on kääntynyt tai havaintojen väli on pitkä.
      return this.start(f, near, null, bearing(last.lon, last.lat, f.lon, f.lat));
    }
    this.cut(last.s);
    let s = last.s;
    for (const [h, a, b] of r.steps) if (b > a) for (const p of this.g.slice(h, a, b).slice(1)) s = this.append(p);
    this.pos = { h: r.target.h, s: r.target.s };
    this.push(f, s);
    this.extend(s);
    this.trim();
  }

  start(f, near, toward, brg) {
    const c = near[0], e = this.g.edges[c.e];
    let h = c.e * 2;
    if (brg === undefined && toward && dist(f.lon, f.lat, ...toward) > 40) {
      // Kumpi suunta vie lähemmäs seuraavaa asemaa?
      const end = k => { const w = this.g.walk(k, k & 1 ? e.len - c.s : c.s, 1500); return dist(...w[w.length - 1], ...toward); };
      if (end(h ^ 1) < end(h)) h ^= 1;
    } else if (brg !== undefined) {
      const w = this.g.walk(h, c.s, 60), b = bearing(...w[0], ...w[w.length - 1]);
      if (Math.cos((b - brg) * Math.PI / 180) < 0) h ^= 1;
    }
    const s = h & 1 ? e.len - c.s : c.s;
    const back = this.g.walk(h ^ 1, e.len - s, TAIL).reverse();
    this.path = []; this.fixes = []; this.disp = null;
    for (const p of back) this.append(p);
    this.pos = { h, s };
    const S = this.path[this.path.length - 1][2];
    this.push(f, S);
    this.extend(S);
  }

  /** Ei rataa lähellä: kuljetaan suoraan havaintojen välillä. */
  free(f, last) {
    if (!this.offRail) { this.reset(); this.offRail = true; last = null; }
    if (last && dist(last.lon, last.lat, f.lon, f.lat) < 25) return this.push(f, last.s);
    this.push(f, this.append([f.lon, f.lat]));
    this.trim();
  }

  push(f, s) { this.fixes.push({ lon: f.lon, lat: f.lat, t: f.t, v: f.speed / 3.6, s }); if (this.fixes.length > 12) this.fixes.shift(); }
  append(p) {
    const q = this.path[this.path.length - 1];
    if (!q) { this.path.push([p[0], p[1], 0]); return 0; }
    const d = dist(q[0], q[1], p[0], p[1]);
    if (d > 0.05) this.path.push([p[0], p[1], q[2] + d]);
    return this.path[this.path.length - 1][2];
  }
  cut(s) { // poista ennakoitu osa
    const p = this.path; if (p[p.length - 1][2] <= s) return;
    const at = this.at(s); while (p.length && p[p.length - 1][2] >= s - 0.01) p.pop();
    p.push([at[0], at[1], s]);
  }
  extend() { const w = this.g.walk(this.pos.h, this.pos.s, AHEAD); for (let i = 1; i < w.length; i++) this.append(w[i]); }
  trim() {
    const min = (this.fixes[0]?.s ?? 0) - TAIL; let i = 0;
    while (i < this.path.length - 2 && this.path[i + 1][2] < min) i++;
    if (i) this.path.splice(0, i);
  }

  /** Paikka radalla matkalla s: [lon, lat, suunta]. */
  at(s) {
    const p = this.path, n = p.length;
    if (n < 2) return n ? [p[0][0], p[0][1], 0] : null;
    let a = 1, b = n - 1;
    while (a < b) { const m = (a + b) >> 1; if (p[m][2] < s) a = m + 1; else b = m; }
    const u = p[a - 1], v = p[a], t = (s - u[2]) / (v[2] - u[2]);
    return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, bearing(u[0], u[1], v[0], v[1])];
  }

  /** Tavoitepaikka hetkellä t (ms). */
  target(t) {
    const f = this.fixes, n = f.length;
    if (!n) return null;
    if (t <= f[0].t) return f[0].s;
    for (let i = n - 1; i > 0; i--) if (t >= f[i - 1].t && t < f[i].t) {
      const a = f[i - 1], b = f[i], T = (b.t - a.t) / 1000, u = (t - a.t) / 1000 / T, ds = b.s - a.s;
      // Monotoninen Hermite: nopeudet rajataan, ettei juna peruuta.
      const m0 = clamp(a.v * T, 0, 3 * ds), m1 = clamp(b.v * T, 0, 3 * ds), u2 = u * u, u3 = u2 * u;
      return a.s + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * ds + (u3 - u2) * m1;
    }
    const l = f[n - 1], dt = (t - l.t) / 1000, end = this.path[this.path.length - 1][2];
    const run = Math.min(dt, 10) + (dt > 10 ? 10 * (1 - Math.exp(-(dt - 10) / 10)) : 0);
    return Math.min(l.s + l.v * run, Math.max(l.s, end - 5));
  }

  /** Junan ilmoittama nopeus (m/s) hetkellä t, havaintojen väliin laskettuna. */
  speedAt(t) {
    const f = this.fixes; if (!f.length) return 0;
    for (let i = f.length - 1; i > 0; i--) if (t >= f[i - 1].t && t < f[i].t) return f[i - 1].v + (f[i].v - f[i - 1].v) * (t - f[i - 1].t) / (f[i].t - f[i - 1].t);
    return t < f[0].t ? f[0].v : f[f.length - 1].v;
  }

  /** Edistä näytettävää paikkaa pehmeästi. dt sekunteina. */
  step(t, dt) {
    const s = this.target(t);
    if (s === null) return null;
    const prev = this.disp;
    if (prev === null || Math.abs(s - prev) > 1500) this.disp = s;
    else if (s > prev) this.disp = prev + (s - prev) * (1 - Math.exp(-dt * 1.5));
    return this.disp;
  }
}
