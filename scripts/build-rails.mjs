// Rakentaa public/data/rails.bin -tiedoston Väyläviraston avoimesta aineistosta (CC BY 4.0).
// Käyttö: node scripts/build-rails.mjs [välimuistikansio]
import fs from 'node:fs'; import path from 'node:path';
import { encodeRails } from '../src/railcodec.js'; import { dist, mLon, M_LAT } from '../src/geo.js';
const dir = process.argv[2] || '.cache'; fs.mkdirSync(dir, { recursive: true });
const WFS = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/wfs?service=WFS&request=GetFeature&version=2.0.0&outputFormat=application/json&srsName=EPSG:4326&typeNames=';
const load = async t => { const f = path.join(dir, t.split(':')[1] + '.json'); if (!fs.existsSync(f)) { const r = await fetch(WFS + t); if (!r.ok) throw new Error(t + ' ' + r.status); fs.writeFileSync(f, await r.text()); } return JSON.parse(fs.readFileSync(f)).features; };
const [tracks, wires, tunnels] = await Promise.all(['ratatiedot:sijaintiraiteet', 'ratatiedot:contact_line', 'taitorakenteet:tunneli'].map(load));
const JOIN = 1.6, C = 0.0005, key = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C);
const parts = g => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

let lines = [];
for (const f of tracks) if (f.properties.tila !== 'käytöstä poistettu' && f.geometry) for (const c of parts(f.geometry)) { const p = c.map(q => [q[0], q[1]]).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]); if (p.length > 1) lines.push(p); }

const grid = new Map(), put = (g, k, v) => { let l = g.get(k); if (!l) g.set(k, l = []); l.push(v); };
const cells = (p, q) => { const n = Math.ceil(Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) / (C / 2)) + 1, s = new Set(); for (let i = 0; i <= n; i++) s.add(key(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)); return s; };
lines.forEach((p, l) => { for (let i = 1; i < p.length; i++) for (const k of cells(p[i - 1], p[i])) put(grid, k, [l, i]); });
const project = (x, p, q) => { const k = mLon(x[1]), ax = (p[0] - x[0]) * k, ay = (p[1] - x[1]) * M_LAT, dx = (q[0] - p[0]) * k, dy = (q[1] - p[1]) * M_LAT, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))); return [Math.hypot(ax + dx * t, ay + dy * t), t]; };
const near = (g, x) => { const o = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const l = g.get(key(x[0] + a * C, x[1] + b * C)); if (l) o.push(...l); } return o; };

// Vaihteet: raiteen pää liittyy toisen raiteen keskelle, joten toinen raide katkaistaan siitä.
const cuts = lines.map(() => []); let joined = 0;
lines.forEach((p, l) => { for (const e of [0, p.length - 1]) { const best = new Map(); for (const [m, i] of near(grid, p[e])) { if (m === l) continue; const [d, t] = project(p[e], lines[m][i - 1], lines[m][i]); if (d < JOIN && !(best.get(m)?.d <= d)) best.set(m, { d, i, t }); } for (const [m, b] of best) { cuts[m].push(b); joined++; } } });
let pieces = [];
lines.forEach((p, l) => { const c = cuts[l].map(b => ({ s: b.i - 1 + b.t, p: [p[b.i - 1][0] + (p[b.i][0] - p[b.i - 1][0]) * b.t, p[b.i - 1][1] + (p[b.i][1] - p[b.i - 1][1]) * b.t] })).sort((a, b) => a.s - b.s); let cur = [p[0]], j = 0; for (let i = 1; i < p.length; i++) { while (j < c.length && c[j].s <= i) { cur.push(c[j].p); pieces.push(cur); cur = [c[j].p]; j++; } cur.push(p[i]); } pieces.push(cur); });
const length = p => { let s = 0; for (let i = 1; i < p.length; i++) s += dist(...p[i - 1], ...p[i]); return s; };

// Ratatunnelit: katkaise suuaukoilta
const T = tunnels.filter(f => f.properties.tila === 'kaytossa' && /[Rr]autatie|[Rr]ata/.test(f.properties.kayttotarkoitukset_nimi || '')).map(f => ({ c: f.geometry.coordinates, r: (+(f.properties.kokonaispituus || '').match(/arvo:([\d.]+)/)?.[1] || 0) / 2, n: f.properties.nimi }));
const inT = q => T.some(t => Math.abs(q[1] - t.c[1]) < .1 && dist(...q, ...t.c) < t.r);
pieces = pieces.flatMap(p => { const o = []; let cur = [p[0]], s = inT(p[0]); for (let i = 1; i < p.length; i++) { cur.push(p[i]); const n = inT(p[i]); if (n !== s) { o.push({ pts: cur, t: s }); cur = [p[i]]; s = n; } } if (cur.length > 1) o.push({ pts: cur, t: s }); return o; });

// Yhdistä päätepisteet solmuiksi
const nodes = new Map(), all = [];
const snap = q => { let b = null, bd = JOIN; for (const n of near(nodes, q)) { const d = dist(...q, ...n); if (d < bd) { bd = d; b = n; } } if (b) return b; put(nodes, key(...q), q); all.push(q); return q; };
pieces = pieces.filter(p => p.pts.length > 1 && length(p.pts) > .5);
for (const p of pieces) { p.pts = [snap(p.pts[0]), ...p.pts.slice(1, -1), snap(p.pts[p.pts.length - 1])]; }
pieces = pieces.filter(p => p.pts.length > 2 || p.pts[0] !== p.pts[1]);

const simplify = (p, tol) => { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const [d] = project(p[i], p[a], p[b]); if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); };
const wg = new Map(); for (const f of wires) if (f.geometry) for (const c of parts(f.geometry)) for (let i = 1; i < c.length; i++) for (const k of cells(c[i - 1], c[i])) put(wg, k, [c[i - 1], c[i]]);
const electric = p => { const q = p[p.length >> 1], r = p.length === 2 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : q; return near(wg, r).some(([a, b]) => project(r, a, b)[0] < 3); };
const edges = pieces.map(p => ({ flags: (electric(p.pts) ? 1 : 0) | (p.t ? 2 : 0), pts: simplify(p.pts, .3) })).sort((a, b) => Math.floor(a.pts[0][1] * 4) - Math.floor(b.pts[0][1] * 4) || a.pts[0][0] - b.pts[0][0]);
const bin = encodeRails(edges); fs.mkdirSync('public/data', { recursive: true }); fs.writeFileSync('public/data/rails.bin', bin);
const km = f => Math.round(edges.filter(f).reduce((a, e) => a + length(e.pts), 0) / 1000);
console.log({ raiteita: lines.length, liitoksia: joined, reunoja: edges.length, pisteita: edges.reduce((a, e) => a + e.pts.length, 0), km: km(() => 1), sahkoistetty: km(e => e.flags & 1), tunnelia: km(e => e.flags & 2), tunnelit: T.length, kt: bin.length >> 10 });
