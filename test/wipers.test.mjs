import test from 'node:test'; import assert from 'node:assert/strict';
import { advance, sweep, Wipers } from '../src/wipers.js';
const V = { w: 1.24, h: .84, d: .9, y: -.02 }, ENV = { fog: '#d4e5ec', lamp: 0 };
test('sammutettu pyyhkijä ajaa lepoasentoon ja pysyy siellä', () => {
  assert.equal(advance(0, .1, false), 0); let p = .4, n = 0; while (p && n++ < 100) p = advance(p, .05, false); assert.equal(p, 0); assert.ok(n > 5);
  assert.ok(sweep(.5) > 100); assert.equal(sweep(0), sweep(1));
});
test('pyyhkijät puhdistavat lasin, ja ilman sadetta lasilla ei ole pisaroita', () => {
  const run = on => { const w = new Wipers(V); w.setWeather({ rain: .6, snow: 0 }, ENV); for (let t = 0; t < 20000; t += 33) { w.on = on && t > 12000; w.update(t, 900); } return w; };
  const near = w => w.drops.filter(d => d.full && d.polar.length).length, off = run(false), on = run(true);
  assert.ok(near(off) > 100); assert.ok(near(on) < near(off) * .6, `${near(on)} / ${near(off)}`);
  on.setWeather({ rain: 0, snow: 0 }, ENV); on.update(20033, 900); assert.equal(on.glass.visible, false); assert.equal(near(on), 0);
});
