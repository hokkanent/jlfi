// Oikea taivas: aurinko, kuu ja tähdet oikeilla paikoillaan hetken ja paikan mukaan sekä pilvet sään mukaan.
// Kaikki lasketaan laitteella. Verkosta haetaan vain tähtiluettelo (7 kt), ja sekin vasta hämärässä.
import * as THREE from 'three';
import { getPosition, getMoonPosition } from 'suncalc';
import { clamp } from './geo.js';

const D = Math.PI / 180;
/** Ilmansuunta ja korkeus asteina -> yksikkövektori: x itään, y pohjoiseen, z ylös. */
export const direction = (az, alt) => [Math.sin(az * D) * Math.cos(alt * D), Math.cos(az * D) * Math.cos(alt * D), Math.sin(alt * D)];
/** Paikallinen tähtiaika asteina. */
export const siderealTime = (date, lon) => (((280.46061837 + 360.98564736629 * (date / 864e5 - 10957.5) + lon) % 360) + 360) % 360;
/** Kierto tähtikartan suunnista (kevättasaus, taivaannapa) paikallisiin; rivit itä, pohjoinen, ylös. */
export function skyRotation(date, lat, lon) {
  const t = siderealTime(date, lon) * D, f = lat * D, s = Math.sin(t), c = Math.cos(t), S = Math.sin(f), C = Math.cos(f);
  return [-s, c, 0, -S * c, -S * s, C, C * c, C * s, S];
}
/** Tähtitiedosto: 6 tavua tähteä kohti (scripts/build-stars.mjs). */
export function decodeStars(buf) {
  const v = new DataView(buf), n = buf.byteLength / 6 | 0, dir = new Float32Array(n * 3), mag = new Float32Array(n), bv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const ra = v.getUint16(i * 6, true) / 65536 * 2 * Math.PI, dec = v.getInt16(i * 6 + 2, true) / 32767 * Math.PI / 2;
    dir.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3); mag[i] = v.getUint8(i * 6 + 4) / 30 - 2; bv[i] = (v.getUint8(i * 6 + 5) - 40) / 100;
  }
  return { n, dir, mag, bv };
}
/** Himmein näkyvä tähti: hämärä ja kirkas kuu peittävät himmeät. */
export const faintest = (sunAlt, moonLight) => clamp(-1.5 + (-sunAlt - 4) * .75, -3, 5.4) - moonLight * 1.2;
/** Kuun paikka ja valaistu osuus (0–1). */
export function moonAt(date, lat, lon) {
  const m = getMoonPosition(date, lat, lon), s = getPosition(date, lat, lon), a = direction(m.azimuth, m.altitude), b = direction(s.azimuth, s.altitude);
  return { az: m.azimuth, alt: m.altitude, dir: a, lit: (1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / 2 };
}

const MOON = 1.15; // kuun säde asteina: noin nelinkertainen oikeaan nähden, jotta vaihe erottuu ruudulla
const SUN = .55, GLOW = 15; // auringon kiekon ja hehkun säde asteina
// Taivas piirretään äärettömän kauas: z = w jää kaiken maaston, talojen ja puiden taakse.
const FAR = 'vec4 far(vec3 d){ vec4 p=projectionMatrix*vec4(d,0.); return vec4(p.xy,p.w,p.w); }';

export class Sky {
  constructor() {
    this.group = new THREE.Group(); this.group.visible = false; this.on = true; this.base = import.meta.env?.BASE_URL || './'; this.rot = new THREE.Matrix3();
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.starMat = new THREE.ShaderMaterial({ ...add, uniforms: { rot: { value: this.rot }, faint: { value: -3 }, dpr: { value: 1 }, k: { value: 1 } },
      vertexShader: `attribute float mag; attribute vec3 tint; uniform mat3 rot; uniform float faint,dpr,k; varying vec4 c; ${FAR}
        void main(){ vec3 d=rot*position; float over=faint-mag, a=clamp(over*.45,0.,1.)*smoothstep(.0,.22,d.z)*k;
          c=vec4(tint,a*clamp(1.3-mag*.15,.45,1.)); gl_Position=a>.01?far(d):vec4(2.,2.,2.,1.); gl_PointSize=dpr*clamp(5.2-mag*.66,2.,6.); }`,
      fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,d); gl_FragColor=vec4(c.rgb,c.a*a); }' });
    // Levy, jonka keskipiste on taivaankappaleen suunnassa; u ja v ovat asteina säteestä.
    const quad = (size, uniforms, fragmentShader) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { dir: { value: new THREE.Vector3(0, 0, 1) }, right: { value: new THREE.Vector3(1, 0, 0) }, up: { value: new THREE.Vector3(0, 1, 0) }, size: { value: Math.tan(size * D) }, k: { value: 1 }, ...uniforms },
        vertexShader: `uniform vec3 dir,right,up; uniform float size; varying vec2 q; varying float h; ${FAR} void main(){ q=position.xy; vec3 d=dir+(right*q.x+up*q.y)*size; h=d.z; gl_Position=far(d); }`, fragmentShader }));
      m.frustumCulled = false; this.group.add(m); return m;
    };
    this.sun = quad(GLOW, { tint: { value: new THREE.Color() }, disc: { value: 1 } }, `varying vec2 q; varying float h; uniform vec3 tint; uniform float k,disc; void main(){
      if(h<0.) discard; float d=length(q); if(d>1.) discard; float r=d*${GLOW.toFixed(1)}, e=1.-d;
      float body=smoothstep(${(SUN * 1.12).toFixed(3)},${(SUN * .9).toFixed(3)},r)*disc; float halo=(.55*exp(-r*.75)+.3*exp(-r*.2))*e; gl_FragColor=vec4(mix(tint,vec3(1.,.98,.92),body*.8),(body+halo)*k); }`);
    // Vaihe syntyy pallon valaisemisesta auringon oikeasta suunnasta, joten sirppi osoittaa aina oikein päin.
    this.moon = quad(MOON * 3, { light: { value: new THREE.Vector3() }, disc: { value: MOON }, day: { value: 0 } }, `varying vec2 q; varying float h; uniform vec3 dir,right,up,light; uniform float k,day;
      float spot(vec2 p,vec2 c,float r){ return smoothstep(r,r*.45,length(p-c)); }
      void main(){ if(h<0.) discard; vec2 p=q*3.; float d=length(p), lit=clamp((1.-dot(dir,light))*.5,0.,1.); float glow=.16*lit*exp(-max(d-1.,0.)*2.2)*(1.-day)*smoothstep(3.,2.,d);
        if(d>1.){ gl_FragColor=vec4(.75,.82,1.,glow*k); return; }
        vec3 n=normalize(right*p.x+up*p.y)*d; if(d<.001) n=vec3(0.); n-=dir*sqrt(max(0.,1.-d*d));
        float sea=.30*spot(p,vec2(-.3,.42),.42)+.26*spot(p,vec2(.28,.35),.3)+.28*spot(p,vec2(.42,.05),.32)+.24*spot(p,vec2(-.55,0.),.45)+.2*spot(p,vec2(-.25,-.38),.3)+.22*spot(p,vec2(.72,.28),.16)-.18*spot(p,vec2(-.1,-.72),.14);
        float b=smoothstep(-.06,.22,dot(n,light))*(1.-sea)+.035*(1.-day); float edge=smoothstep(1.,.94,d);
        gl_FragColor=vec4(vec3(1.,.97,.9)*b,edge*k*mix(1.,.55,day)); }`);
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { noise: { value: null }, cover: { value: 0 }, drift: { value: new THREE.Vector2() }, bright: { value: new THREE.Color() }, shade: { value: new THREE.Color() } },
      vertexShader: `varying vec3 d; ${FAR} void main(){ d=position; gl_Position=far(position); }`,
      fragmentShader: `varying vec3 d; uniform sampler2D noise; uniform float cover; uniform vec2 drift; uniform vec3 bright,shade; void main(){
        vec3 e=normalize(d); if(e.z<.015) discard; vec2 p=e.xy/(e.z+.16)*.16+drift; float n=texture2D(noise,p).r*.68+texture2D(noise,p*2.7+drift*.6).r*.32;
        float cut=mix(.8,.2,cover), a=smoothstep(cut,cut+.2,n)*smoothstep(.015,.2,e.z); gl_FragColor=vec4(mix(bright,shade,smoothstep(cut,cut+.42,n)),a*min(1.,cover*3.)*.92); }` }));
    this.clouds.frustumCulled = false; this.clouds.visible = false; this.group.add(this.clouds);
    // Tähdet ensin, sitten kuu ja aurinko, pilvet kaiken päälle; puut ja junat piirtyvät omassa järjestyksessään syvyyden mukaan.
    this.sun.renderOrder = -9; this.moon.renderOrder = -8; this.clouds.renderOrder = -7;
  }
  loadStars() {
    if (this.asked) return; this.asked = true;
    fetch(this.base + 'data/stars.bin').then(r => { if (!r.ok) throw new Error('Tähdet ' + r.status); return r.arrayBuffer(); }).then(b => {
      const s = decodeStars(b), tint = new Float32Array(s.n * 3), g = new THREE.BufferGeometry();
      for (let i = 0; i < s.n; i++) { const t = clamp((s.bv[i] + .2) / 1.8, 0, 1); tint.set([.72 + .28 * Math.min(1, t * 2.2), .82 + .12 * Math.sin(t * 3), 1 - .38 * t], i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(s.dir, 3)); g.setAttribute('mag', new THREE.BufferAttribute(s.mag, 1)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
      this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.stars.renderOrder = -10; this.group.add(this.stars); this.onload?.();
    }).catch(e => { console.warn(e); setTimeout(() => (this.asked = false), 6e4); });
  }
  /** @param env valaistus (env.js)  @param cloud pilvisyys 0–1  @param bodies näytetäänkö aurinko, kuu ja tähdet */
  update(date, lat, lon, env, cloud, bodies) {
    this.group.visible = bodies || cloud > .05; const clear = Math.max(0, 1 - cloud * 1.05);
    const sun = getPosition(date, lat, lon), sd = direction(sun.azimuth, sun.altitude), moon = moonAt(date, lat, lon);
    this.sun.visible = bodies && sun.altitude > -5 && clear > 0; this.moon.visible = bodies && moon.alt > -1 && moon.lit > .01 && clear > 0;
    const place = (m, d, north) => { // levyn pystyakseli kohti taivaannapaa, jotta kuun kuvio on oikein päin
      const u = m.material.uniforms, v = u.dir.value.set(...d), n = new THREE.Vector3(...north); u.right.value.crossVectors(v, n).normalize(); u.up.value.crossVectors(u.right.value, v).normalize(); return u;
    };
    const pole = [0, Math.cos(lat * D), Math.sin(lat * D)];
    if (this.sun.visible) { const u = place(this.sun, sd, [0, 0, 1]); u.tint.value.setStyle(sun.altitude < 0 ? '#ff9a5a' : env.sun, THREE.LinearSRGBColorSpace); u.k.value = clamp((sun.altitude + 5) / 5, 0, 1) * clear; u.disc.value = clamp(sun.altitude + 1.2, 0, 1); }
    if (this.moon.visible) { const u = place(this.moon, moon.dir, pole); u.light.value.set(...sd); u.day.value = clamp((sun.altitude + 6) / 8, 0, 1); u.k.value = clear * clamp((moon.alt + 1) / 4, .25, 1); }
    const faint = faintest(sun.altitude, moon.alt > 0 ? moon.lit * clear : 0), stars = bodies && faint > -1.5 && clear > 0;
    if (stars) this.loadStars(); if (this.stars) this.stars.visible = stars;
    if (stars) { this.rot.set(...skyRotation(date, lat, lon)); this.starMat.uniforms.faint.value = faint; this.starMat.uniforms.k.value = clear; }
    this.clouds.visible = cloud > .05;
    if (this.clouds.visible) {
      const u = this.clouds.material.uniforms; u.noise.value ??= cloudNoise(); u.cover.value = cloud;
      const h = new THREE.Color().setStyle(env.horizon, THREE.LinearSRGBColorSpace), s = new THREE.Color().setStyle(env.sky, THREE.LinearSRGBColorSpace), day = 1 - env.lamp;
      u.bright.value.copy(h).lerp(new THREE.Color(1, 1, 1), .65 * day * (1 - .55 * cloud)); u.shade.value.copy(s).lerp(h, .55).multiplyScalar(.8 + .12 * day);
    }
  }
  /** Pilvet ajelehtivat tuulen mukana. wind = [itään, pohjoiseen] m/s */
  drift(dt, wind) { if (this.clouds.visible) { const d = this.clouds.material.uniforms.drift.value; d.x = (d.x - wind[0] * dt * 6e-5) % 10; d.y = (d.y - wind[1] * dt * 6e-5) % 10; } }
}

/** Saumaton pilvikuvio: arvokohinaa viidessä tarkkuudessa. */
function cloudNoise() {
  const S = 256, out = new Float32Array(S * S), hash = (x, y, o) => { const h = Math.sin(x * 127.1 + y * 311.7 + o * 74.7) * 43758.5453; return h - Math.floor(h); }, ease = t => t * t * (3 - 2 * t);
  for (let o = 0, n = 4, a = .5; o < 5; o++, n *= 2, a /= 2) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S * n, fy = y / S * n, ix = fx | 0, iy = fy | 0, u = ease(fx - ix), v = ease(fy - iy), jx = (ix + 1) % n, jy = (iy + 1) % n;
    out[y * S + x] += a * ((hash(ix, iy, o) * (1 - u) + hash(jx, iy, o) * u) * (1 - v) + (hash(ix, jy, o) * (1 - u) + hash(jx, jy, o) * u) * v);
  }
  let lo = 1, hi = 0; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const t = new THREE.DataTexture(Uint8Array.from(out, v => (v - lo) / (hi - lo) * 255), S, S, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
