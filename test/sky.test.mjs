import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { skyRotation, decodeStars, moonAt, faintest } from '../src/sky.js';
import { parseWeather, weatherAt, fromCode, describe, snowCover } from '../src/weather.js';
const D = Math.PI / 180, look = (r, ra, dec) => { const v = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)], [e, n, u] = [0, 3, 6].map(i => r[i] * v[0] + r[i + 1] * v[1] + r[i + 2] * v[2]); return { alt: Math.asin(u) / D, az: (Math.atan2(e, n) / D + 360) % 360 }; };

test('Pohjantähti on aina pohjoisessa leveysasteen korkeudella', () => {
  for (const h of [0, 7, 15]) { const p = look(skyRotation(new Date(Date.UTC(2026, 11, 25, h)), 60.17, 24.94), 45.6, 89.37); assert.ok(Math.abs(p.alt - 60.17) < .8, String(p.alt)); assert.ok(Math.min(p.az, 360 - p.az) < 1.5); }
});
test('Tähtikartta kiertyy oikein: Meeusin esimerkki 13.b (Venus, Washington 1987)', () => {
  const p = look(skyRotation(new Date(Date.UTC(1987, 3, 10, 19, 21)), 38.921389, -77.065556), 347.3193, -6.71989);
  assert.ok(Math.abs(p.alt - 15.125) < .02, String(p.alt)); assert.ok(Math.abs(p.az - 248.034) < .02, String(p.az));
});
test('Tähtitiedosto: kirkkain on Sirius', () => {
  const b = fs.readFileSync('public/data/stars.bin'), s = decodeStars(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.ok(s.n > 1000); assert.ok(Math.abs(s.mag[0] + 1.44) < .05); assert.ok(Math.abs(Math.asin(s.dir[2]) / D + 16.75) < .1);
});
test('Kuun vaihe: täysikuu 24.12.2026, uusikuu 9.12.2026', () => {
  assert.ok(moonAt(new Date('2026-12-24T01:28Z'), 60, 25).lit > .99); assert.ok(moonAt(new Date('2026-12-09T00:52Z'), 60, 25).lit < .01);
});
test('Päivällä tähdet eivät näy, pimeässä näkyvät himmeimmätkin', () => { assert.ok(faintest(5, 0) < -1.5); assert.ok(faintest(-14, 0) > 5); });

const XML = `<gmlcov:positions>
 60.0 25.0 1000 60.0 25.0 1600 61.0 25.0 1600</gmlcov:positions><gml:doubleOrNilReasonTupleList>
 -2.0 8.0 71.0 4000.0 0.2 5.0 270.0 12.0
 -3.0 NaN NaN NaN NaN 4.0 270.0 NaN
 1.0 0.0 0.0 50000.0 0.0 2.0 180.0 -1.0 </gml:doubleOrNilReasonTupleList>`;
test('Säähavainnot: tuorein arvo, puuttuvat edellisestä havainnosta', () => {
  const s = parseWeather(XML); assert.equal(s.length, 2); assert.equal(s[0].t2m, -3); assert.equal(s[0].n_man, 8);
  const w = weatherAt(s, 25, 60); assert.ok(w.snow > 0 && !w.rain && w.cloud > .8); assert.ok(w.wind[0] > 3, 'länsituuli puhaltaa itään'); assert.match(describe(w), /^pilvistä, lumisadetta, −3 °C, lunta 12 cm$/);
  assert.equal(weatherAt(s, 25, 61).snow, 0); assert.equal(weatherAt(s, 25, 69).known, false); assert.throws(() => parseWeather('<x/>'));
});
test('Lumipeite: paljas maa ilman lunta, täysi peite kymmenessä sentissä', () => { assert.equal(weatherAt(parseWeather(XML), 25, 61.9).depth < 1, true); assert.equal(snowCover(0), 0); assert.ok(snowCover(2) > .3 && snowCover(2) < .6); assert.equal(snowCover(12), 1); });
test('Säähavaintokoodit', () => { assert.deepEqual(fromCode(0), {}); assert.equal(fromCode(63).rain, 1); assert.ok(fromCode(86).snow > fromCode(85).snow); assert.ok(fromCode(68).rain && fromCode(68).snow); });
