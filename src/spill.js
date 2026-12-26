// Matkustamon ikkunoiden valo pimeällä: vaimea kajo maahan ja radan lähellä oleviin puihin ja pylväisiin.
// Ei oikeita valonlähteitä: maahan piirretään yksi läpikuultava kaistale, ja puut sävytetään etäisyyden mukaan.
import * as THREE from 'three';
import { BEAM, REACH } from './headlight.js';

const STEP = 9, OUT = [1.7, 6, 17], MAX = 64; // m radan suunnassa, m keskilinjasta, poikkileikkauksia
const WARM = new THREE.Color('#ffd09a');

export class WindowSpill {
  constructor(scene3d, head) {
    this.s3 = scene3d; this.head = head; this.rows = new Map(); this.key = '';
    this.tint = { pts: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, k: { value: 0 }, warm: { value: WARM } }; this.snow = { value: 0 }; this.snowTint = { value: new THREE.Color(.8, .8, .8) }; // lumen peittävyys 0–1 ja sävy
    const g = this.geometry = new THREE.BufferGeometry(), n = MAX * OUT.length * 2;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('at', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)); // matka radalla, etäisyys keskilinjasta
    const idx = [], w = OUT.length;
    for (let i = 0; i < MAX - 1; i++) for (const side of [0, w]) for (let j = 0; j < w - 1; j++) { const a = (i * w * 2) + side + j, b = a + w * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { head: { value: 0 }, len: { value: 0 }, k: { value: 0 }, warm: { value: new THREE.Vector3(1, .82, .58) } }, // suoraan näytön väreinä
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      vertexShader: 'attribute vec2 at; uniform float head; varying vec2 p; void main(){ p=vec2(head-at.x,at.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // Ikkunoiden välit erottuvat vaunun vieressä ja sulautuvat yhteen kauempana.
      fragmentShader: `varying vec2 p; uniform float len,k; uniform vec3 warm; void main(){
        float d=p.y-1.7, soft=.5+d*.45, ends=smoothstep(-soft,soft,p.x)*smoothstep(-soft,soft,len-p.x);
        float win=1.+.4*sin(p.x*3.5)*exp(-d*.5), fall=exp(-d*.17)*smoothstep(15.3,7.,d);
        gl_FragColor=vec4(warm,ends*win*fall*k); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene3d.scene.add(this.mesh);
  }
  /** Maaston korkeudet tai origo muuttuivat. */
  reset() { this.rows.clear(); this.key = ''; }
  hide() { this.mesh.visible = false; this.tint.k.value = 0; }

  /** @param path Motion  @param head,tail valaistujen vaunujen alku ja loppu radalla (m) */
  update(path, head, tail, lamp) {
    const k = Math.min(1, Math.max(0, (lamp - .25) / .6)); if (!k || head - tail < 5) return this.hide();
    const { s3 } = this, a = Math.floor(tail / STEP) - 1, b = Math.min(a + MAX - 1, Math.ceil(head / STEP) + 1);
    if (path !== this.path) { this.path = path; this.reset(); }
    const key = a + ':' + b;
    if (key !== this.key) { // korkeudet kysytään vain uusille poikkileikkauksille
      this.key = key; const P = this.geometry.attributes.position, A = this.geometry.attributes.at; let i = 0;
      for (const q of this.rows.keys()) if (q < a || q > b) this.rows.delete(q);
      for (let q = a; q <= b; q++) {
        if (!this.rows.has(q)) this.rows.set(q, this.section(path, q * STEP));
        for (const [x, y, z, o] of this.rows.get(q)) { P.setXYZ(i, x, y, z); A.setXY(i++, q * STEP, o); }
      }
      P.needsUpdate = A.needsUpdate = true; this.geometry.setDrawRange(0, Math.max(0, b - a) * (OUT.length - 1) * 12);
    }
    const u = this.mesh.material.uniforms; u.head.value = head; u.len.value = head - tail; u.k.value = .36 * k; this.mesh.visible = true;
    this.tint.pts.value.forEach((v, i) => { const p = path.at(head + (tail - head) * i / 3); v.set(...s3.local(p[0], p[1], s3.ground(p[0], p[1]))); }); this.tint.k.value = k;
  }
  section(path, s) {
    const { s3 } = this, p = path.at(s), [x, y] = s3.local(p[0], p[1]), r = p[2] * Math.PI / 180, nx = Math.cos(r), ny = -Math.sin(r);
    return [1, -1].flatMap(side => OUT.map(o => { const X = x + nx * o * side, Y = y + ny * o * side, q = s3.unlocal(X, Y); return [X, Y, s3.ground(q[0], q[1]) + .2, o]; }));
  }

  /** Ratapenkka lumen alla: sepeli peittyy lähes kokonaan, pölkyt jäävät kuultamaan. */
  snowy(mat) {
    mat.onBeforeCompile = sh => { sh.uniforms.snow = this.snow; sh.uniforms.snowTint = this.snowTint; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float snow; uniform vec3 snowTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, snowTint, snow * .72);'); };
    return mat;
  }
  /** Lisää materiaaliin lämmin kajo junan suunnasta ja etuvalojen keila. */
  tinted(mat) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.spillPts = this.tint.pts; sh.uniforms.spillK = this.tint.k; sh.uniforms.spillWarm = this.tint.warm; sh.uniforms.headPos = this.head.uniforms.pos; sh.uniforms.headDir = this.head.uniforms.dir; sh.uniforms.headK = this.head.lit; sh.uniforms.headLow = this.head.uniforms.low; sh.uniforms.snow = this.snow; sh.uniforms.snowTint = this.snowTint;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform vec3 spillPts[4]; uniform float spillK, snow; varying float vSpill, vSnow, vHead; uniform vec3 headPos, headDir; uniform float headK, headLow; ${BEAM}`).replace('#include <project_vertex>', `#include <project_vertex>
        vSnow = snow * .9 * smoothstep(.05, .85, normalize(mat3(instanceMatrix) * objectNormal).z); // lumi kertyy ylöspäin osoittaville pinnoille
        vSpill = 0.;
        if (spillK > 0.) {
          vec3 w = (instanceMatrix * vec4(transformed, 1.)).xyz, near = spillPts[0]; float best = 1e9;
          for (int i = 0; i < 3; i++) { vec3 a = spillPts[i], ab = spillPts[i + 1] - a, q = a + ab * clamp(dot(w - a, ab) / max(dot(ab, ab), .01), 0., 1.); float d = distance(w.xy, q.xy); if (d < best) { best = d; near = q; } }
          float up = w.z - near.z - 2.; vec3 n = normalize(mat3(instanceMatrix) * objectNormal), to = normalize(near + vec3(0., 0., 2.) - w);
          vSpill = spillK * (.35 + .65 * max(dot(n, to), 0.)) / (1. + best * best / 45. + up * up / 30.) * smoothstep(34., 14., best);
        }
        vHead = 0.;
        if (headK > 0.) {
          vec3 w = (instanceMatrix * vec4(transformed, 1.)).xyz, v = w - headPos; float a = dot(v.xy, headDir.xy);
          if (a > 0. && a < ${REACH}.) {
            float up = max(v.z - 1., 0.) / (3. + a * .13); vec3 n = normalize(mat3(instanceMatrix) * objectNormal);
            vHead = headK * beam(a, abs(v.x * headDir.y - v.y * headDir.x), headLow) * exp(-up * up) * (.3 + .7 * max(dot(n, -normalize(v)), 0.));
          }
        }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 spillWarm, snowTint; varying float vSpill, vSnow, vHead;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, snowTint, vSnow);')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * (spillWarm * vSpill * 2.6 + vec3(1., .9, .72) * vHead * 8.);\n#include <opaque_fragment>');
    };
    return mat;
  }
}
