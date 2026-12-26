// Auringon korkeudesta johdetut värit: taivas, maa, valot.
import { getPosition } from 'suncalc';
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const K = ['sky', 'horizon', 'fog', 'land', 'wood', 'farm', 'grass', 'town', 'water', 'road', 'major', 'casing', 'building', 'rail', 'label', 'halo', 'sun', 'hemiSky', 'hemiGround'];
const T = [
  [-14, '#070d1a #14233a #152236 #22312f #1a2b28 #2a3833 #25382f #2c3a3e #0c1a2e #2f3b42 #4a4a40 #10191f #2a3540 #7d8b92 #c9d6da #0b141b #000000 #5f7fae #1c262c'.split(' '), 0, .55, 1],
  [-6, '#16264a #5b5878 #2f3e5a #33444a #283e3c #3b4b48 #344a42 #3c4b54 #1b3a5c #40505a #67604e #18242c #3a4754 #8d9aa0 #dbe3e4 #111d26 #000000 #7c93c4 #2a343a'.split(' '), 0, .8, 1],
  [-1, '#40619a #f0a070 #8b8291 #55625f #39534b #66706110 #5a6c55 #6a7071 #54789a #8b8d8c #b09a78 #535c5c #8d8886 #5c6264 #f4f1ea #2f3b40 #ff8a4a #a4aed0 #55564f'.replace('#66706110', '#667061').split(' '), .5, 1.1, .85],
  [4, '#6fa0d4 #ffd3a0 #cfc3b6 #b0b49a #6d8a68 #c0b88f #a3b07f #c0bbaa #7fa9c4 #ece2cf #f0cf94 #a7a08e #d8c9b4 #5a5c5c #2b3a3c #f3ecdc #ffc58a #c4d0e8 #8a8468'.split(' '), 1.7, 1.25, .3],
  [15, '#5c9bdc #cfe4f1 #d2e2e8 #cdd4b8 #7ea073 #dcd5a8 #b5cb93 #d8d6cb #86b8d6 #ffffff #f7d68a #b9b7a8 #e4dfd5 #55595a #22363a #ffffff #fff0d4 #d6e4f6 #8f906f'.split(' '), 2.3, 1.4, 0],
  [55, '#4a90dc #cbe3f3 #d4e5ec #d2dabb #7ba56f #e2dbaa #b4d08f #dcdad0 #80b8dc #ffffff #f8d682 #b9b8aa #e9e5dc #55595a #1f3438 #ffffff #fffaf0 #dcebfb #94966f'.split(' '), 2.6, 1.5, 0],
].map(([a, c, sun, hemi, lamp]) => ({ a, c: c.map(hex), sun, hemi, lamp }));

export function environment(date, lat, lng) {
  const p = getPosition(date, lat, lng), alt = p.altitude;
  let i = 0; while (i < T.length - 2 && alt > T[i + 1].a) i++;
  const A = T[i], B = T[i + 1], t = Math.max(0, Math.min(1, (alt - A.a) / (B.a - A.a))), mix = (x, y) => x + (y - x) * t;
  const e = { alt, az: p.azimuth, sunI: mix(A.sun, B.sun) * 1.5, hemiI: mix(A.hemi, B.hemi) * 1.9, lamp: mix(A.lamp, B.lamp) };
  K.forEach((k, j) => { e[k] = '#' + A.c[j].map((v, n) => Math.round(mix(v, B.c[j][n])).toString(16).padStart(2, '0')).join(''); });
  return e;
}
/** Hetki samana päivänä, jolloin aurinko on halutussa vaiheessa. Pohjoisen talvessa valitaan lähin mahdollinen. */
export function sunMoment(kind, lat, lng, now = new Date()) {
  const want = { aamu: 3, paiva: 90, ilta: -2, yo: -90 }[kind], t0 = new Date(now); t0.setUTCHours(0, 0, 0, 0);
  const pts = []; for (let m = -180; m < 1260; m += 10) { const d = new Date(+t0 + m * 6e4); pts.push([d, getPosition(d, lat, lng).altitude]); }
  const top = pts.reduce((a, b) => (b[1] > a[1] ? b : a)), half = kind === 'aamu' ? pts.filter(p => p[0] <= top[0]) : kind === 'ilta' ? pts.filter(p => p[0] >= top[0]) : pts;
  return half.reduce((a, b) => (Math.abs(b[1] - want) < Math.abs(a[1] - want) ? b : a))[0];
}

const rgb = hex, str = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const blend = (a, b, t) => { const x = hex(a), y = hex(b); return str(x.map((v, i) => v + (y[i] - v) * t)); };
/** Lumi vaalentaa maan ja valon. s = peittävyys 0–1 */
export function snowy(e, s) {
  if (s < .02) return { ...e, snow: 0 }; const dark = Math.max(0, (e.lamp - .3) / .7), white = blend(blend('#eef2f8', '#3f4a5c', dark), e.fog, .22), out = { ...e, snow: s, snowTone: white };
  for (const [k, a] of Object.entries({ land: .92, farm: .95, grass: .9, town: .82, wood: .75, road: .6, major: .35, casing: .35, building: .12, hemiGround: .5 })) out[k] = blend(e[k], white, a * s);
  const v = hex(e.hemiSky), l = v[0] * .3 + v[1] * .59 + v[2] * .11; out.hemiSky = blend(e.hemiSky, str([l, l, l]), .6 * s); // muuten sininen taivas värjää lumen
  return out;
}
/** Pilvet harmaannuttavat taivaan ja himmentävät auringon, sumu tuo taivaanrannan väriin samaa harmaata. */
export function weathered(e, w) {
  const c = Math.max(w.cloud ** 2, w.fog); if (c < .02) return e; const out = { ...e, sunI: e.sunI * (1 - .85 * c), hemiI: e.hemiI * (1 + .12 * c * (1 - e.lamp)) };
  const gray = (k, dim, amount) => { const v = rgb(e[k]), l = (v[0] * .3 + v[1] * .59 + v[2] * .11) * dim; out[k] = str(v.map((x, i) => x + (l * [.98, 1, 1.03][i] - x) * amount)); };
  gray('sky', 1.12, .9 * c); gray('horizon', .93, .85 * c); gray('fog', .95, .8 * c); gray('hemiSky', 1, .6 * c); return out;
}
