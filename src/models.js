// Proseduraaliset junamallit. Paikalliset akselit: +Y eteenpäin, +X oikealle, +Z ylös, yksikkö metri.
import * as THREE from 'three';

const VR = '#00a651', VRD = '#007a3d', WHITE = '#eef1ee', GLASS = '#141b1f', GREY = '#8b9294', DARK = '#2a2f31';
const PURPLE = '#7b3f98';

/**
 * len: pituus, w/h: leveys/korkeus, nose: {l, h, w} keulan pituus ja kärjen korkeus/leveys osuutena,
 * rows: ikkunarivit [alku, loppu] osuutena kyljestä, doors: ovien paikat, paint: kyljen maalaus.
 */
const S = {
  sm3end: { len: 27.65, w: 3.2, h: 3.95, nose: { l: 5.2, h: .42, w: .55 }, rows: [[.5, .76]], doors: [.07, .7], paint: 'pendolino', head: true },
  sm3mid: { len: 25.9, w: 3.2, h: 3.95, rows: [[.5, .76]], doors: [.07, .93], paint: 'pendolino', panto: true },
  sm6end: { len: 27.2, w: 3.2, h: 4.25, nose: { l: 5.6, h: .4, w: .5 }, rows: [[.5, .74]], doors: [.07, .7], paint: 'stripes', head: true },
  sm6mid: { len: 25, w: 3.2, h: 4.25, rows: [[.5, .74]], doors: [.07, .93], paint: 'stripes', panto: true },
  sm5end: { len: 20.2, w: 3.2, h: 4.35, nose: { l: 2.6, h: .6, w: .72 }, rows: [[.42, .78]], doors: [.36, .74], paint: 'hsl', head: true, wide: true },
  sm5mid: { len: 17.4, w: 3.2, h: 4.35, rows: [[.42, .78]], doors: [.27, .73], paint: 'hsl', panto: true, wide: true },
  sm7end: { len: 20.2, w: 3.2, h: 4.35, nose: { l: 2.6, h: .6, w: .72 }, rows: [[.42, .78]], doors: [.36, .74], paint: 'stripes', head: true, wide: true },
  sm7mid: { len: 17.4, w: 3.2, h: 4.35, rows: [[.42, .78]], doors: [.27, .73], paint: 'stripes', panto: true, wide: true },
  sm4: { len: 27.2, w: 3.2, h: 4.2, nose: { l: 1.8, h: .72, w: .84 }, rows: [[.48, .76]], doors: [.3, .7], paint: 'sm4', head: true, panto: true, wide: true },
  sm2: { len: 26.6, w: 3.2, h: 4.1, nose: { l: .7, h: .9, w: .94 }, rows: [[.5, .74]], doors: [.3, .7], paint: 'sm4', head: true, panto: true },
  dm12: { len: 25, w: 3.1, h: 3.9, nose: { l: 1.4, h: .75, w: .84 }, rows: [[.48, .76]], doors: [.5], paint: 'sm4', head: true, both: true },
  sr1: { len: 18.96, w: 3.1, h: 4.5, nose: { l: .6, h: .92, w: .94 }, rows: [], doors: [.1, .9], paint: 'sr1', head: true, both: true, panto: true, loco: true },
  sr2: { len: 18.5, w: 3, h: 4.3, nose: { l: 2.4, h: .55, w: .82 }, rows: [], doors: [.14, .86], paint: 'sr2', head: true, both: true, panto: true, loco: true },
  sr3: { len: 18.98, w: 3.01, h: 4.25, nose: { l: 1.6, h: .62, w: .88 }, rows: [], doors: [.12, .88], paint: 'sr3', head: true, both: true, panto: true, loco: true },
  diesel: { len: 16, w: 3.1, h: 4.4, nose: { l: .5, h: .92, w: .95 }, rows: [], doors: [.5], paint: 'sr1', head: true, both: true, loco: true },
  ic2: { len: 26.4, w: 3.2, h: 5.2, rows: [[.2, .42], [.66, .88]], doors: [.09, .91], paint: 'ic' },
  ic2cab: { len: 26.4, w: 3.2, h: 5.2, nose: { l: 1.9, h: .74, w: .84 }, rows: [[.2, .42], [.66, .88]], doors: [.13, .91], paint: 'ic', head: true },
  ic1: { len: 26.4, w: 3.2, h: 4.3, rows: [[.48, .74]], doors: [.06, .94], paint: 'ic' },
  sleeper: { len: 26.4, w: 3.2, h: 5.2, rows: [[.22, .4], [.68, .86]], doors: [.09, .91], paint: 'night' },
  car: { len: 26, w: 2.9, h: 4.4, rows: [], doors: [], paint: 'car' },
  freight: { len: 15, w: 3, h: 4, rows: [], doors: [.5], paint: 'freight' },
};

const TW = 1024, TH = 256, ROOF = .74; // v < ROOF = kylki, yli = katto

function paintSide(g, em, s) {
  const y = v => TH * (1 - v), rect = (c, u0, u1, v0, v1, ctx = g) => { ctx.fillStyle = c; ctx.fillRect(u0 * TW, y(v1), (u1 - u0) * TW, (v1 - v0) * TH); };
  const side = (c, a, b, u0 = 0, u1 = 1) => rect(c, u0, u1, a * ROOF, b * ROOF);
  em.fillStyle = '#000'; em.fillRect(0, 0, TW, TH);
  rect('#6d7577', 0, 1, ROOF, 1);
  switch (s.paint) {
    case 'pendolino': side(WHITE, 0, 1); side(VR, .12, .24); side(VR, .3, .34); break;
    case 'stripes': side(VR, 0, 1); side(VRD, .08, .2); side(WHITE, .24, .28); side(WHITE, .33, .35); rect(VRD, 0, 1, ROOF, ROOF + .05); break;
    case 'hsl': side(PURPLE, 0, 1); side('#5d2d75', 0, .12); break;
    case 'sm4': side(WHITE, 0, 1); side(VR, .06, .3); side(VRD, 0, .06); break;
    case 'sr1': side(VR, 0, 1); side(WHITE, .55, 1); break;
    case 'sr2': side(WHITE, 0, 1); side(VR, 0, .42); break;
    case 'sr3': side(VR, 0, 1); side(WHITE, .2, .27); side(WHITE, .33, .36); break;
    case 'ic': side(WHITE, 0, 1); side(VR, 0, .14); side(VR, .46, .6); break;
    case 'night': side(VR, 0, 1); side('#045c34', .42, .66); side(WHITE, .5, .52); break;
    case 'car': side('#3c5a4a', 0, 1); for (let i = 0; i < 26; i++) rect('#2f493b', i / 26, i / 26 + .012, 0, ROOF); break;
    case 'freight': side('#7a4a34', 0, 1); for (let i = 0; i < 14; i++) rect('#63392a', i / 14, i / 14 + .02, 0, ROOF); break;
  }
  const nu = s.nose ? s.nose.l / s.len : 0, u1 = 1 - (s.head ? nu + .035 : .02), u0 = s.both ? nu + .035 : .02;
  for (const [a, b] of s.rows) {
    side(GLASS, a - .03, b + .03, u0, u1);
    const step = (s.wide ? 2.1 : 1.75) / s.len;
    for (let u = u0 + step * .3; u + step * .8 < u1; u += step) {
      side('#26343a', a, b, u, u + step * .8);
      em.fillStyle = ['#ffd9a0', '#ffe2b4', '#ffcf8c'][Math.floor(u * 97) % 3];
      em.fillRect(u * TW, y(b * ROOF), step * .8 * TW, (b - a) * ROOF * TH);
    }
  }
  for (const d of s.doors) {
    const hw = (s.wide ? .8 : .5) / s.len, col = s.paint === 'hsl' ? '#e9e4ec' : s.loco ? DARK : s.paint === 'stripes' || s.paint === 'night' ? '#d9e4dc' : '#5d6a66';
    side(s.loco ? DARK : col, .06, .8, d - hw, d + hw);
    if (!s.loco && s.paint !== 'freight') {
      side(GLASS, .42, .72, d - hw * .75, d - hw * .1); side(GLASS, .42, .72, d + hw * .1, d + hw * .75);
      em.fillStyle = '#ffe2b4'; em.fillRect((d - hw * .75) * TW, y(.72 * ROOF), hw * 1.5 * TW, .3 * ROOF * TH);
    }
  }
  if (s.loco) for (let i = 0; i < 4; i++) side('#4b5557', .62, .82, .27 + i * .125, .35 + i * .125);
  // Tuulilasi ja keula: tekstuurin päät osuvat keulan kaarelle.
  const front = (a, b) => {
    const U = (p, q) => [Math.min(a + (b - a) * p, a + (b - a) * q), Math.max(a + (b - a) * p, a + (b - a) * q)];
    if (s.paint === 'hsl') { const [p, q] = U(0, .9); rect('#e9e4ec', p, q, 0, ROOF); }
    if (s.nose.l > 4) { const [p, q] = U(0, .9), body = s.paint === 'pendolino' ? WHITE : VR; rect(body, p, q, ROOF, 1); }
    if (s.paint === 'pendolino') { const [p, q] = U(0, .5); rect(VR, p, q, .03, .16); }
    const [p, q] = U(s.nose.l > 4 ? .3 : 0, s.nose.l > 4 ? .78 : .72);
    rect(GLASS, p, q, .5 * ROOF, 1);
    if (s.nose.l > 4) { const [r, t] = U(.8, 1); rect(GLASS, r, t, .52 * ROOF, .78 * ROOF); }
  };
  if (s.head) front(1, 1 - nu);
  if (s.both) front(0, nu);
  rect('#1b1e1f', 0, 1, 0, .018); // tumma reuna: telit ja alusta käyttävät tätä
}

function profile(s) {
  const w = s.w / 2, top = s.h, z0 = .42, sideTop = top - .85, p = [];
  p.push([w * .9, z0, .02], [w * .985, z0 + .35, .02 + .3 / (sideTop - z0) * (ROOF - .02)], [w, z0 + 1.1], [w * .985, z0 + (sideTop - z0) * .62], [w * .93, sideTop, ROOF]);
  for (const q of p) if (q[2] === undefined) q[2] = .02 + (q[1] - z0) / (sideTop - z0) * (ROOF - .02);
  p.push([w * .82, top - .38, .82], [w * .58, top - .12, .89], [w * .25, top, .95], [0, top + .02, 1]);
  return { p, z0 };
}

function buildGeometry(s) {
  const { p, z0 } = profile(s), pos = [], uv = [], idx = [], L = s.len;
  const ring = [...p.map(q => [q[0], q[1], q[2]]), ...p.slice(0, -1).reverse().map(q => [-q[0], q[1], q[2]])], n = ring.length;
  const ys = [];
  const nl = s.nose?.l || 0, N = 9;
  if (s.both) for (let i = 0; i < N; i++) ys.push(nl * (i / N) ** 1.5); else ys.push(0);
  const e = s.head ? L - nl : L;
  ys.push(s.both ? nl : L * .33, L * .5, e);
  if (s.head) for (let i = N - 1; i >= 0; i--) ys.push(L - nl * (i / N) ** 1.5);
  for (const y of ys) {
    let k = 1; const d = Math.min(s.both ? y : 1e9, s.head ? L - y : 1e9);
    if (nl && d < nl) k = Math.sqrt(1 - (1 - d / nl) ** 2) ** .85;
    const kh = s.nose ? s.nose.h + (1 - s.nose.h) * k : 1, kw = s.nose ? s.nose.w + (1 - s.nose.w) * k : 1;
    for (const [x, z, v] of ring) { pos.push(x * kw, y - L / 2, z0 + (z - z0) * kh); uv.push(y / L, v); }
  }
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  // Päädyt
  for (const j of [0, ys.length - 1]) {
    const b = pos.length / 3, flat = j === 0 ? !s.both : !s.head;
    for (let i = 0; i < n; i++) { const o = (j * n + i) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); uv.push(flat ? .5 : uv[(j * n + i) * 2], flat ? .005 : ring[i][2]); }
    for (let i = 1; i < n - 1; i++) j === 0 ? idx.push(b, b + i, b + i + 1) : idx.push(b, b + i + 1, b + i);
  }
  const box = (cx, cy, cz, sx, sy, sz, v = .005) => {
    for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const b = pos.length / 3, u = (ax + 1) % 3, w = (ax + 2) % 3, h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
      for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [...c]; q[ax] += sg * h[ax]; q[u] += i * h[u]; q[w] += k * h[w]; pos.push(...q); uv.push(.5, v); }
      sg > 0 ? idx.push(b, b + 1, b + 2, b, b + 2, b + 3) : idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  };
  const bog = s.loco ? L * .27 : L * .36;
  for (const y of [-bog, bog]) {
    box(0, y, .5, 2.5, 3, .45);
    for (const d of [-1.2, 1.2]) for (const x of [-.78, .78]) box(x, y + d, .44, .14, .86, .86);
  }
  box(0, 0, .55, 2.6, L * .4, .55);
  if (s.panto) {
    const h = s.h, py = s.loco ? L * .28 : L * .2;
    box(0, py, h + .12, 1.4, 1.8, .16); box(0, py - .4, h + .55, .07, 1.5, .07); box(0, py + .1, h + .95, .06, 1.3, .06); box(0, py + .6, h + 1.15, 1.7, .22, .06);
  }
  if (s.rows.length) { box(0, L * .12, s.h + .06, 1.7, 3.4, .22, .9); box(0, -L * .22, s.h + .06, 1.7, 2.6, .2, .9); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const cache = new Map(); let glow = 0;
export function carModel(type) {
  if (cache.has(type)) return cache.get(type);
  const s = S[type], cv = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; };
  const c = cv(), e = cv(); paintSide(c.getContext('2d'), e.getContext('2d'), s);
  const tex = x => { const t = new THREE.CanvasTexture(x); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const material = new THREE.MeshLambertMaterial({ map: tex(c), emissiveMap: tex(e), emissive: '#ffffff', emissiveIntensity: glow, side: THREE.DoubleSide });
  const m = { geometry: buildGeometry(s), material, len: s.len, spec: s };
  cache.set(type, m); return m;
}
export const setWindowLight = k => { glow = k; for (const m of cache.values()) m.material.emissiveIntensity = k; };
export const carLength = t => S[t].len;
export const CAR_TYPES = Object.keys(S);

const unit = (end, mid, n) => [[end, 0], ...Array(n - 2).fill([mid, 0]), [end, 1]];
const UNITS = {
  Sm1: () => [['sm2', 0], ['sm2', 1]], Sm2: () => [['sm2', 0], ['sm2', 1]], Sm4: () => [['sm4', 0], ['sm4', 1]],
  Sm3: () => unit('sm3end', 'sm3mid', 6), Sm5: () => unit('sm5end', 'sm5mid', 4), Sm6: () => unit('sm6end', 'sm6mid', 7), Sm7: () => unit('sm7end', 'sm7mid', 4),
  Dm12: () => [['dm12', 0]],
};
const LOCO = { Sr1: 'sr1', Sr2: 'sr2', Sr3: 'sr3' };

/**
 * Junan vaunut keulasta perään: [mallityyppi, käännetty 0/1].
 * comp: { locos: ['Sr2'], order: ['Sr2', 'Ed', ...] } tai null, jolloin arvataan junatyypistä.
 */
export function consist(train) {
  const c = train.comp, out = [];
  if (c && c.order.length) {
    const emu = c.locos.find(t => UNITS[t]);
    if (emu) { for (const t of c.locos.slice(0, 4)) if (UNITS[t]) out.push(...UNITS[t]()); return out; }
    c.order.forEach((t, i) => {
      if (LOCO[t] || /^(Dr|Dv|Sr|Tve)/.test(t)) out.push([LOCO[t] || 'diesel', 0]);
      else { const m = wagon(t); out.push([m, m === 'ic2cab' && i ? 1 : 0]); }
    });
    return out;
  }
  const n = train.type;
  if (n === 'S') return UNITS.Sm3();
  if (n === 'HL') return 'DRTZGM'.includes(train.line || '-') ? UNITS.Sm4() : UNITS.Sm5();
  if (n === 'HDM') return UNITS.Dm12();
  if (n === 'IC' || n === 'P' || n === 'HV') return [['sr2', 0], ...Array(5).fill(['ic2', 0]), ['ic2cab', 1]];
  if (n === 'PYO') return [['sr2', 0], ...Array(4).fill(['ic1', 0]), ...Array(6).fill(['sleeper', 0]), ['car', 0]];
  if (train.cat === 'Cargo') return [['sr3', 0], ...Array(16).fill(['freight', 0])];
  return [['diesel', 0]];
}
function wagon(t) {
  if (/^Edo/.test(t)) return 'ic2cab';
  if (/^(CEm|Edm|Edg|WLm)/.test(t)) return 'sleeper';
  if (/^(Gfot|G|MGot)/.test(t)) return 'car';
  if (/^(Ed|ERd|CEd)/.test(t)) return 'ic2';
  return 'ic1';
}

export function treeGeometries() {
  const merge = parts => {
    const pos = [], col = [], idx = [];
    for (const [g, c, y] of parts) {
      const b = pos.length / 3, p = g.attributes.position, k = new THREE.Color(c);
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), -p.getZ(i), p.getY(i) + y); const f = .82 + .18 * Math.random(); col.push(k.r * f, k.g * f, k.b * f); }
      for (const i of g.index.array) idx.push(i + b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  return {
    spruce: merge([[new THREE.CylinderGeometry(.18, .25, 2, 5), '#4a3a2c', 1], [new THREE.ConeGeometry(2.3, 6, 7), '#1f4a30', 4.4], [new THREE.ConeGeometry(1.75, 5.4, 7), '#265637', 7.8], [new THREE.ConeGeometry(1.1, 4.6, 7), '#2e6240', 11]]),
    pine: merge([[new THREE.CylinderGeometry(.16, .28, 9, 5), '#8a5a3c', 4.5], [new THREE.SphereGeometry(2.1, 7, 5), '#35613f', 10.3], [new THREE.SphereGeometry(1.4, 6, 4), '#3f6d47', 12.2]]),
    birch: merge([[new THREE.CylinderGeometry(.12, .2, 6, 5), '#d9d9d2', 3], [new THREE.SphereGeometry(2, 7, 5), '#5e8a45', 7.4], [new THREE.SphereGeometry(1.5, 6, 5), '#6c9950', 9.7]]),
  };
}
