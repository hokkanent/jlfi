import test from 'node:test'; import assert from 'node:assert';
import { encodeRails, decodeRails } from '../src/railcodec.js';
import { RailGraph } from '../src/railgraph.js'; import { Motion } from '../src/motion.js';
import { dist } from '../src/geo.js';
const la = m => 62 + m / 111195, lo = m => 25 + m / (111195 * Math.cos(62 * Math.PI / 180));
const P = (x, y) => [+lo(x).toFixed(6), +la(y).toFixed(6)];
// Kaksoisraide pohjoiseen, vaihdeyhteys ja haara itään
const edges = decodeRails(encodeRails([
  { pts: [P(0, 0), P(0, 2000)] }, { pts: [P(0, 2000), P(0, 2100), P(0, 6000)] },
  { pts: [P(4.5, 0), P(4.5, 2100)] }, { pts: [P(4.5, 2100), P(4.5, 6000)] },
  { pts: [P(0, 2000), P(4.5, 2100)] }, { pts: [P(0, 6000), P(100, 6600), P(900, 9000)] }, { pts: [P(0, 6000), P(0, 9000)] },
]));
const g = new RailGraph(edges);
const run = (fn, n, m = new Motion(g), v = 25) => { for (let i = 0; i < n; i++) { const [x, y] = fn(i); const [lon, lat] = P(x, y); m.addFix({ lon, lat, t: i * 6000, speed: v * 3.6 }, P(0, 9000)); } return m; };
test('koodaus säilyttää pisteet', () => { assert.equal(edges.length, 7); assert.ok(dist(...edges[0].pts[1], ...P(0, 2000)) < 0.2); });
test('juna pysyy raiteellaan kohinasta huolimatta ja liikkuu tasaisesti', () => {
  const m = run(i => [((i * 7) % 11) - 5, 500 + i * 150], 30);
  let prev = 0, maxJump = 0; m.fixes[0].t;
  for (let t = m.fixes[0].t; t < m.fixes.at(-1).t; t += 100) { const s = m.step(t, .1); if (prev) { assert.ok(s >= prev); maxJump = Math.max(maxJump, s - prev); } prev = s; }
  assert.ok(maxJump < 5, 'hyppy ' + maxJump);
  for (const p of m.path) assert.ok(Math.abs((p[0] - 25) * 111195 * Math.cos(62 * Math.PI / 180)) < 0.6, 'vaihtoi raidetta');
});
test('haara valitaan havaintojen mukaan', () => { const m = run(i => { const y = 5400 + i * 150; return [y < 6000 ? 0 : y < 6600 ? (y - 6000) / 6 : 100 + (y - 6600) / 3, y]; }, 14); const [x] = m.at(m.fixes.at(-1).s); assert.ok(x > lo(150)); });
test('kääntyminen takaisin', () => { const m = run(i => [0, i < 8 ? 1000 + i * 150 : 2050 - (i - 7) * 150], 14); const a = m.at(m.fixes.at(-1).s); assert.ok(Math.abs(a[2] - 180) < 5, a[2]); });
test('seisova juna ei vaella', () => { const m = run(i => [i % 3 * 5, 1000 + (i % 4) * 8], 10, new Motion(g), 0); assert.equal(m.fixes[0].s, m.fixes.at(-1).s); });
test('radan ulkopuolella', () => { const m = run(i => [3000, 1000 + i * 150], 5); assert.ok(m.offRail && m.step(20000, .1) > 0); });
