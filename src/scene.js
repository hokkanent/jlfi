// Kolmiulotteinen kerros kartan päällä: junat, rata, ajolanka ja puut.
import * as THREE from 'three';
import { MercatorCoordinate } from 'maplibre-gl';
import { carModel, setWindowLight, treeGeometries } from './models.js';
import { WindowSpill } from './spill.js';
import { Interior } from './interior.js';
import { Sky } from './sky.js';
import { Precipitation } from './precip.js';
import { edgesNear } from './railgraph.js';
import { dist } from './geo.js';

const GAP = .6, MAX_CARS = 420, TREES = 6500, R_TRACK = 1100, R_TREES = 620, AREA_ZOOM = 14;

export class Scene3D {
  constructor(map) {
    this.map = map; this.id = 'trains'; this.type = 'custom'; this.renderingMode = '3d';
    this.scene = new THREE.Scene(); this.camera = new THREE.Camera();
    this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.cars = []; this.matrix = null; this.showTrees = true; this.graph = null; this.lamp = 0;
    this.setOrigin(25, 61); this.probe = []; this.areasUntil = Infinity; this.asked = 0;
    this.scenery = new THREE.Group(); this.scene.add(this.scenery); this.interior = new Interior();
    this.sky = new Sky(); this.precip = new Precipitation(); this.scene.add(this.sky.group, this.precip.group);
  }
  onAdd(map, gl) {
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    this.renderer.autoClear = false; this.spill = new WindowSpill(this);
    this.initGlow(); this.initTrack(); this.initTrees();
  }
  setOrigin(lon, lat) {
    const m = MercatorCoordinate.fromLngLat([lon, lat], 0);
    this.o = { lon, lat, x: m.x, y: m.y, k: m.meterInMercatorCoordinateUnits() };
  }
  /** Maantieteellinen paikka paikallisiksi metreiksi. */
  local(lon, lat, z = 0) {
    const x = (180 + lon) / 360, y = (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
    return [(x - this.o.x) / this.o.k, -(y - this.o.y) / this.o.k, z];
  }
  ground(lon, lat) { return this.map.queryTerrainElevation?.([lon, lat]) || 0; }

  setEnvironment(e) {
    const az = e.az * Math.PI / 180, al = Math.max(4, e.alt) * Math.PI / 180;
    const moon = e.lamp > .9; if (moon) { // oikea kuu, jos se on käytössä ja näkyvissä; muuten himmeä yleisvalo samasta suunnasta kuin ennen
      const m = e.moon, up = m && m.alt > 1; this.sun.position.set(...(up ? m.dir : [-.5, -.4, .75])); if (up) this.sun.position.z = Math.max(.15, this.sun.position.z);
      this.sun.color.set('#9db8ee'); this.sun.intensity = up ? .5 + 1.1 * m.lit * m.clear : m ? .5 : 1.1;
    }
    else this.sun.position.set(Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)); if (!moon) { this.sun.color.set(e.sun); this.sun.intensity = e.sunI; }
    this.hemi.position.set(0, 0, 1); this.hemi.color.set(e.hemiSky); this.hemi.groundColor.set(e.hemiGround); this.hemi.intensity = e.hemiI * (1 + .9 * e.lamp);
    if (this.spill) { this.spill.snow.value = e.snow || 0; this.spill.snowTint.value.setScalar(1.2 - .98 * Math.max(0, (e.lamp - .3) / .7)); } // yöllä lumi ei saa hohtaa kuunvalossa
    this.lamp = e.lamp; setWindowLight(e.lamp); this.interior.setLamp(e.lamp);
  }

  initGlow() {
    const g = new THREE.BufferGeometry(), n = 600;
    for (const [k, s] of [['position', 3], ['color', 3], ['size', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage));
    this.glow = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; attribute float size; uniform float px; varying vec3 c; void main(){ c=color; gl_Position=projectionMatrix*vec4(position,1.); gl_PointSize=clamp(size*px/gl_Position.w,3.,220.); }',
      fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float a=pow(1.-d,2.5)+smoothstep(.22,.1,d); gl_FragColor=vec4(c*a,a); }',
    }));
    this.glow.frustumCulled = false; this.scene.add(this.glow);
    // Valokiila radalla veturin edessä
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute([-1.2, 0, 0, 1.2, 0, 0, 7, 75, 0, -7, 75, 0], 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute([.42, 0, .58, 0, 1, 1, 0, 1], 2)); b.setIndex([0, 1, 2, 0, 2, 3]);
    this.beamMat = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u; uniform float k; void main(){ float w=mix(.08,.5,u.y); float a=smoothstep(w,0.,abs(u.x-.5))*pow(1.-u.y,1.4)*smoothstep(0.,.05,u.y)*.5*k; gl_FragColor=vec4(vec3(1.,.92,.74)*a,a);}' });
    this.beamGeo = b; this.beams = [];
  }

  /** list: [{ path, s, cars:[[malli, käännetty]], scale, lit }]; lit = ikkunoiden valo lankeaa maastoon */
  placeTrains(list) {
    let n = 0, g = 0, bm = 0; const ga = this.glow?.geometry.attributes; if (!ga) return;
    const light = (p, c, size) => { if (g >= 600) return; ga.position.setXYZ(g, ...p); ga.color.setXYZ(g, ...c); ga.size.setX(g, size); g++; };
    const up = new THREE.Vector3(0, 0, 1), F = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
    let lit = false;
    for (const t of list) {
      let s = t.s; const k = t.scale;
      if (t.lit && this.lamp > .25) { // valaistut vaunut ensimmäisestä viimeiseen; veturit ja tavaravaunut eivät valaise
        let q = t.s, head = null, tail = 0; for (const [type] of t.cars) { const m = carModel(type); if (m.spec.rows.length) { head ??= q; tail = q - m.len; } q -= m.len + GAP; }
        if (head !== null) { this.spill.update(t.path, head - .8, tail + .8, this.lamp); lit = true; }
      }
      for (let i = 0; i < t.cars.length && n < MAX_CARS; i++) {
        const [type, flip] = t.cars[i], m = carModel(type), L = m.len * k;
        const inset = L * .18, a = t.path.at(s - inset), b = t.path.at(s - L + inset);
        s -= L + GAP * k; if (!a || !b) continue;
        const A = this.local(a[0], a[1], this.ground(a[0], a[1])), B = this.local(b[0], b[1], this.ground(b[0], b[1]));
        F.set(A[0] - B[0], A[1] - B[1], A[2] - B[2]); if (F.lengthSq() < 1) continue; F.normalize();
        X.crossVectors(F, up).normalize(); Z.crossVectors(X, F);
        const o = this.cars[n] || (this.scene.add(this.cars[n] = new THREE.Mesh()), this.cars[n]); n++;
        o.geometry = m.geometry; o.material = m.material; o.visible = true; o.matrixAutoUpdate = false; o.frustumCulled = false;
        const cx = (A[0] + B[0]) / 2, cy = (A[1] + B[1]) / 2, cz = (A[2] + B[2]) / 2 + .35 * k, d = flip ? -k : k;
        o.matrix.makeBasis(X.clone().multiplyScalar(d), F.clone().multiplyScalar(d), Z.clone().multiplyScalar(k)).setPosition(cx, cy, cz);
        o.userData.train = t.id;
        const end = i === 0 ? 1 : i === t.cars.length - 1 ? -1 : 0;
        for (const e of t.cars.length === 1 ? [1, -1] : [end]) if (e) {
          const h = L / 2 + .15 * k, col = e > 0 ? [1, .95, .8] : [1, .08, .04], w = .75 * k;
          for (const q of [-w, w]) light([cx + F.x * h * e + X.x * q, cy + F.y * h * e + X.y * q, cz + F.z * h * e + 1.35 * k], col, (e > 0 ? 1.5 + 2.5 * this.lamp : .7 + .9 * this.lamp) * k);
          if (e > 0 && this.lamp > .2) {
            const q = this.beams[bm] || (this.beams[bm] = new THREE.Mesh(this.beamGeo, this.beamMat)); if (!q.parent) this.scene.add(q); bm++;
            q.visible = true; q.matrixAutoUpdate = false; q.frustumCulled = false; M.makeBasis(X.clone().multiplyScalar(k), F.clone().multiplyScalar(k), Z).setPosition(cx + F.x * h, cy + F.y * h, cz + F.z * h + .35); q.matrix.copy(M);
          }
        }
      }
    }
    if (!lit) this.spill.hide();
    for (let i = n; i < this.cars.length; i++) this.cars[i].visible = false;
    for (let i = bm; i < this.beams.length; i++) this.beams[i].visible = false;
    this.beamMat.uniforms.k.value = this.lamp; this.glow.geometry.setDrawRange(0, g); for (const a of Object.values(ga)) a.needsUpdate = true;
  }

  initTrack() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#6f6a63'; x.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 900; i++) { const v = 80 + Math.random() * 60 | 0; x.fillStyle = `rgb(${v},${v - 4},${v - 10})`; x.fillRect(Math.random() * 128, Math.random() * 64, 2.5, 2.5); }
    for (const y of [6, 38]) { x.fillStyle = '#a19d94'; x.fillRect(22, y, 84, 15); x.fillStyle = '#5b574f'; x.fillRect(22, y + 15, 84, 2); }
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    this.track = new THREE.Mesh(new THREE.BufferGeometry(), this.spill.snowy(new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    this.rails = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: '#b9c2c6', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.wire = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#30383b', transparent: true, opacity: .75 }));
    const pole = new THREE.CylinderGeometry(.11, .15, 7.6, 6); pole.rotateX(Math.PI / 2); pole.translate(0, 0, 3.8);
    const arm = new THREE.BoxGeometry(2.9, .08, .08); arm.translate(-1.45, 0, 6.3);
    const mat = this.spill.tinted(new THREE.MeshLambertMaterial({ color: '#7e888b' }));
    this.poles = new THREE.InstancedMesh(pole, mat, 900); this.arms = new THREE.InstancedMesh(arm, mat, 900);
    for (const o of [this.track, this.rails, this.wire, this.poles, this.arms]) { o.frustumCulled = false; this.scenery.add(o); }
  }

  buildTrack(lon, lat) {
    const g = this.graph, all = [];
    const pos = [], uv = [], idx = [], wire = [], rp = [], ri = [], M = new THREE.Matrix4(); let np = 0;
    for (const id of edgesNear(g, lon, lat, R_TRACK)) {
      const e = g.edges[id]; if (e.flags & 2) continue; // tunneli
      const steps = new Set(e.cum); for (let s = 0; s < e.len; s += 15) steps.add(s);
      const ss = [...steps].sort((a, b) => a - b), P = ss.map(s => { const p = g.at(e, s); return Math.abs(p[0] - lon) * 52000 < R_TRACK && Math.abs(p[1] - lat) * 111195 < R_TRACK ? [...this.local(p[0], p[1], this.ground(p[0], p[1]) + .3), s, p] : null; });
      let prev = -1, rprev = 0, wp = null, next = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i]; if (!p) { prev = -1; wp = null; continue; }
        all.push([p[4][0], p[4][1], p[2] - .3]);
        const q = P[i + 1] || p, r = P[i - 1] || p, dx = q[0] - r[0], dy = q[1] - r[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, b = pos.length / 3;
        pos.push(p[0] - nx * 1.95, p[1] - ny * 1.95, p[2], p[0] + nx * 1.95, p[1] + ny * 1.95, p[2]); uv.push(0, p[3] / 1.22, 1, p[3] / 1.22);
        if (prev >= 0) idx.push(prev, prev + 1, b, b, prev + 1, b + 1);
        const rb = rp.length / 3; // kiskot: pinta ja kylki kummallekin
        for (const o of [-.8, -.72, .72, .8]) rp.push(p[0] + nx * o, p[1] + ny * o, p[2] + .13, p[0] + nx * o, p[1] + ny * o, p[2]);
        if (prev >= 0) for (const [m, n] of [[0, 2], [0, 1], [2, 3], [4, 6], [4, 5], [6, 7]]) ri.push(rprev + m, rprev + n, rb + m, rb + m, rprev + n, rb + n);
        rprev = rb; prev = b;
        if (e.flags & 1) {
          const w = [p[0], p[1], p[2] + 5.9]; if (wp) wire.push(...wp, ...w, wp[0], wp[1], wp[2] + 1, w[0], w[1], w[2] + 1); wp = w;
          if (p[3] >= next && np < 900 && e.len > 40) {
            next = p[3] + 58;
            for (const sd of [1, -1]) {
              const o = this.unlocal(p[0] + nx * 3.1 * sd, p[1] + ny * 3.1 * sd); if (g.nearest(o[0], o[1], 2.4).length) continue;
              M.makeRotationZ(Math.atan2(ny * sd, nx * sd)).setPosition(p[0] + nx * 3.1 * sd, p[1] + ny * 3.1 * sd, p[2] - .2); this.poles.setMatrixAt(np, M); this.arms.setMatrixAt(np++, M); break;
            }
          }
        }
      }
    }
    const set = (o, a, i, t) => { o.geometry.dispose(); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); if (i) { q.setIndex(i); const nn = new Float32Array(a.length); for (let j = 2; j < nn.length; j += 3) nn[j] = 1; q.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); if (t) q.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); } o.geometry = q; };
    const gap = Math.ceil(all.length / 40); this.probe = all.filter((_, i) => i % gap === 0);
    set(this.track, pos, idx, uv); set(this.rails, rp, ri); set(this.wire, wire);
    this.poles.count = this.arms.count = np; this.poles.instanceMatrix.needsUpdate = this.arms.instanceMatrix.needsUpdate = true;
  }
  unlocal(x, y) {
    const mx = this.o.x + x * this.o.k, my = this.o.y - y * this.o.k;
    return [mx * 360 - 180, (360 / Math.PI) * Math.atan(Math.exp((180 - my * 360) * Math.PI / 180)) - 90];
  }

  initTrees() {
    const g = treeGeometries(), mat = this.spill.tinted(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.trees = Object.values(g).map(q => { const m = new THREE.InstancedMesh(q, mat, TREES); m.count = 0; m.frustumCulled = false; this.scenery.add(m); return m; });
    this.areas = new Map(); this.mask = document.createElement('canvas'); this.mask.width = this.mask.height = 512;
  }
  /** Kerää kartan aineisto talteen ruuduittain: kartta antaa vain juuri nyt näkyvät ruudut, ja metsä katoaisi kameran kääntyessä. Palauttaa, tuliko uutta. */
  collectAreas() {
    const fresh = new Map();
    for (const layer of ['landuse', 'landcover', 'water', 'waterway', 'building', 'transportation']) for (const f of this.map.querySourceFeatures('omt', { sourceLayer: layer })) {
      // Läheltä katsottaessa kartta pilkkoo ruudut osiin (z 15–); osat kelpaavat, kunnes kokonainen ruutu on saatu.
      const d = f._z - AREA_ZOOM; if (d < 0) continue; const k = f._z + '/' + f._x + '/' + f._y; if (this.areas.has(k) || (d && this.areas.has(`${AREA_ZOOM}/${f._x >> d}/${f._y >> d}`))) continue;
      if (!fresh.has(k)) fresh.set(k, {}); (fresh.get(k)[layer] ||= []).push({ cls: f.properties.class, type: f.geometry.type, coordinates: f.geometry.coordinates });
    }
    for (const [k, v] of fresh) this.areas.set(k, v);
    for (const k of this.areas.keys()) { if (this.areas.size <= 200) break; this.areas.delete(k); }
    return fresh.size > 0;
  }
  /** Puut kylvetään karttatiilien metsäalueille maskin avulla; tiet, radat, vedet ja talot jäävät vapaiksi. */
  buildTrees(lon, lat) {
    if (!this.showTrees) { this.trees.forEach(t => (t.count = 0)); return; }
    const S = 512, R = R_TREES, k = S / (2 * R), [cx, cy] = this.local(lon, lat), x = this.mask.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.lineCap = 'round'; x.lineJoin = 'round';
    const P = c => { const p = this.local(c[0], c[1]); return [(p[0] - cx + R) * k, (R - (p[1] - cy)) * k]; };
    const mid = MercatorCoordinate.fromLngLat([lon, lat]), tiles = [];
    for (const [q, v] of this.areas) { const [z, tx, ty] = q.split('/').map(Number), n = 2 ** z, fx = mid.x * n, fy = mid.y * n, pad = R * this.o.k * n; if (fx > tx - pad && fx < tx + 1 + pad && fy > ty - pad && fy < ty + 1 + pad) tiles.push(v); }
    const draw = (layer, filter, color, width) => {
      for (const v of tiles) for (const f of v[layer] || []) {
        if (filter && !filter(f.cls)) continue;
        const t = f.type, c = f.coordinates, rings = t === 'Polygon' ? c : t === 'MultiPolygon' ? c.flat() : t === 'LineString' ? [c] : t === 'MultiLineString' ? c : [];
        x.beginPath(); for (const r of rings) { r.forEach((q, i) => { const [a, b] = P(q); i ? x.lineTo(a, b) : x.moveTo(a, b); }); }
        if (width) { x.strokeStyle = color; x.lineWidth = width * k; x.stroke(); } else { x.fillStyle = color; x.fill('evenodd'); }
      }
    };
    draw('landuse', c => c === 'residential' || c === 'cemetery', '#260000');
    draw('landcover', c => c === 'grass' , '#140000'); draw('landcover', c => c === 'wood', '#ff0000'); draw('landcover', c => c === 'farmland', '#000');
    draw('water', null, '#000'); draw('waterway', null, '#000', 8); draw('building', null, '#000'); draw('building', null, '#000', 5);
    draw('transportation', c => c !== 'path' && c !== 'rail', '#000', 15); draw('transportation', c => c === 'path', '#000', 5); draw('transportation', c => c === 'rail', '#000', 19);
    const d = x.getImageData(0, 0, S, S).data, step = 8.5, n = [0, 0, 0], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), Sc = new THREE.Vector3();
    const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
    // Ruudukko on sidottu maailmaan, joten puut eivät siirry kun alue rakennetaan uudelleen.
    const wx = Math.round(this.o.x / this.o.k), wy = Math.round(this.o.y / this.o.k);
    for (let gy = Math.floor((cy - R + wy) / step); gy < (cy + R + wy) / step; gy++) for (let gx = Math.floor((cx - R + wx) / step); gx < (cx + R + wx) / step; gx++) {
      const h = hash(gx, gy), h2 = hash(gy, gx + 7), X = gx * step - wx + h * 7, Y = gy * step - wy + h2 * 7, r = Math.hypot(X - cx, Y - cy);
      if (r > R) continue;
      const px = ((X - cx + R) * k) | 0, py = ((R - (Y - cy)) * k) | 0, v = d[(py * S + px) * 4]; if (!v || hash(gx + 3, gy + 5) * 255 > v * (r > 350 ? .7 : 1)) continue;
      const kind = v < 90 ? (h > .4 ? 2 : 1) : h < .5 ? 0 : h < .82 ? 1 : 2; if (n[kind] >= TREES) continue;
      const q = this.unlocal(X, Y), s = .75 + h2 * .6; M.compose(V.set(X, Y, this.ground(q[0], q[1]) - .2), Q.setFromAxisAngle(up, h * 6.28), Sc.set(s, s, s * (.9 + h * .35))); this.trees[kind].setMatrixAt(n[kind]++, M);
    }
    this.trees.forEach((t, i) => { t.count = n[i]; t.instanceMatrix.needsUpdate = true; });
  }

  /** Siirrä paikallista origoa ja rakenna lähiympäristö tarvittaessa. */
  updateScenery(lon, lat, zoom, force) {
    const moved = dist(lon, lat, this.o.lon, this.o.lat) > 4000; if (moved) this.setOrigin(lon, lat);
    const on = zoom > 15; this.scenery.visible = on; if (!on || !this.trees) { if (moved) this.at = null; return; }
    if (!this.graph) return; // rataverkko on vielä latautumassa
    // Juuri ladattu ruutu ei ole aina heti luettavissa, joten sitä kysytään hetken ajan uudelleen.
    const now = performance.now(), fresh = now < this.areasUntil && now - this.asked > 400 && (this.asked = now, this.collectAreas());
    if (moved || force || !this.at || dist(lon, lat, ...this.at) > 220) { this.at = [lon, lat]; this.spill.reset(); this.buildTrack(lon, lat); this.buildTrees(lon, lat); }
    else if (fresh) this.buildTrees(...this.at);
    if (fresh && this.areasUntil === Infinity) this.areasUntil = now + 2000;
  }
  /** Nosta rata ja puut maanpinnan mukaan heti, kun tarkemmat korkeudet latautuvat. Muuten ne jäisivät hetkeksi maan alle. */
  settle() {
    if (!this.at || !this.scenery.visible) return; const d = this.sink(); if (d < .1) return;
    this.spill.reset(); this.buildTrack(...this.at); if (d < .4) return;
    for (const t of this.trees) { const m = t.instanceMatrix.array; for (let i = 0; i < t.count; i++) { const q = this.unlocal(m[i * 16 + 12], m[i * 16 + 13]); m[i * 16 + 14] = this.ground(q[0], q[1]) - .2; } t.instanceMatrix.needsUpdate = true; }
  }
  /** Paljonko maanpinta on siirtynyt radan rakentamisen jälkeen (m). */
  sink() { let d = 0; for (const [lon, lat, z] of this.probe) d = Math.max(d, Math.abs(this.ground(lon, lat) - z)); return d; }

  render(gl, args) {
    const m = args.defaultProjectionData?.mainMatrix || args.modelViewProjectionMatrix, { x, y, k } = this.o;
    const P = new THREE.Matrix4().fromArray(m).multiply(new THREE.Matrix4().makeTranslation(x, y, 0)).multiply(new THREE.Matrix4().makeScale(k, -k, k));
    this.matrix = P; this.camera.projectionMatrix.copy(P); this.camera.projectionMatrixInverse.copy(P).invert();
    const h = this.map.getCanvas().height, z = this.map.getZoom(), lat = this.map.getCenter().lat;
    const ppm = 512 * 2 ** z / (40075016.7 * Math.cos(lat * Math.PI / 180));
    this.glow.material.uniforms.px.value = ppm * (h / 2) / Math.tan(args.fov / 2);
    const cv = this.map.getCanvas(), dpr = cv.width / (cv.clientWidth || cv.width); this.sky.starMat.uniforms.dpr.value = dpr;
    this.precip.render(P, this.camera.projectionMatrixInverse, this.glow.material.uniforms.px.value, dpr, z > 15 || !!this.interior.view, performance.now());
    this.renderer.resetState(); this.renderer.render(this.scene, this.camera);
    const c = this.map.getCanvas(); this.interior.render(this.renderer, this.map.getVerticalFieldOfView(), c.width / c.height, c.height);
  }
  /** Projisoi näytölle: [x, y, w] tai null, jos kameran takana. */
  project(lon, lat, z, W, H) {
    if (!this.matrix) return null;
    const p = this.local(lon, lat, z), e = this.matrix.elements, w = e[3] * p[0] + e[7] * p[1] + e[11] * p[2] + e[15];
    if (w <= 0) return null;
    return [((e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12]) / w + 1) / 2 * W, (1 - (e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13]) / w) / 2 * H, w];
  }
}
