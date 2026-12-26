// Veturin etuvalot pimeällä: valokeila radalla, maastossa, puissa ja pylväissä.
// Ei oikeita valonlähteitä: maahan piirretään maastoa seuraava läpikuultava kaistale, ja puut ja pylväät lasketaan samalla kaavalla.
import * as THREE from 'three';

const STEP = 6, ROWS = 64, OUT = [-44, -32, -23, -16, -10.5, -6, -2.2, 2.2, 6, 10.5, 16, 23, 32, 44]; // m radan suunnassa, poikkileikkauksia, m keskilinjasta
const WARM = new THREE.Vector3(1, .93, .78);
const POWER = .8; // valoteho
export const REACH = STEP * (ROWS - 2);

/** Valon voimakkuus 0–1. a = matka keulasta eteenpäin (m), l = etäisyys valon keskilinjasta (m), low = 0 kaukovalot, 1 lyhyet. */
export const BEAM = `float beam(float a, float l, float low) {
  if (a <= 0.) return 0.; float c = l / (2.2 + a * .075), w = l / (4. + a * .32);
  return smoothstep(1., 26., a) * (1. - smoothstep(${REACH * .55 | 0}., ${REACH}., a)) * (exp(-c * c) / (1. + a * a / 40000.) + .5 * exp(-w * w - a / 110.)) / 1.3 * mix(1., .75 * exp(-a * a / 3000.), low);
}`;

const material = (own, vertex, at, color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, ...own,
  vertexShader: `varying vec2 p; void main(){ p=${vertex}; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 p; uniform float k, low; uniform vec3 warm, pos, dir; ${BEAM} void main(){ ${at} float b=beam(q.x,abs(q.y),low)*k; gl_FragColor=${color}; }`,
});

export class Headlight {
  constructor(scene3d) {
    this.s3 = scene3d; this.rows = new Map(); this.key = '';
    const u = this.uniforms = { pos: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3(0, 1, 0) }, k: { value: 0 }, low: { value: 0 }, warm: { value: WARM } };
    const g = this.geometry = new THREE.BufferGeometry(), w = OUT.length, idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * w * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setIndex(idx);
    const at = 'vec2 v=p-pos.xy, q=vec2(dot(v,dir.xy), v.x*dir.y-v.y*dir.x);';
    // Syvyys kirjoitetaan, jotta mäen takana oleva osa ei laskeudu harjanteen päälle toiseen kertaan.
    // Ensin kirkastetaan maan omat värit, jotta kuvan yksityiskohdat näkyvät, ja sitten lisätään valon hohde.
    this.meshes = [
      material({ uniforms: u, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, depthWrite: true }, 'position.xy', at, 'vec4(warm*min(1.,b*2.2),0.)'),
      material({ uniforms: u, blending: THREE.AdditiveBlending }, 'position.xy', at, 'vec4(warm*vec3(1.,.9,.72),b*.32)'),
    ].map((m, i) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = i + 1; scene3d.scene.add(o); return o; });
    // Muiden junien keila on kevyt: yksi tasainen suorakaide keulan edessä.
    this.plane = new THREE.BufferGeometry(); this.plane.setAttribute('position', new THREE.Float32BufferAttribute([-24, 0, 0, 24, 0, 0, 24, 220, 0, -24, 220, 0], 3)); this.plane.setIndex([0, 1, 2, 0, 2, 3]);
    this.flat = material({ uniforms: { ...u, low: { value: 0 } }, blending: THREE.AdditiveBlending }, 'position.yx', 'vec2 q=p;', 'vec4(warm,b*.5*(1.-smoothstep(90.,220.,p.x)))');
    this.pool = []; this.used = 0;
  }
  /** Maaston korkeudet tai origo muuttuivat. */
  reset() { this.rows.clear(); this.key = ''; }
  begin(lamp) { this.used = 0; this.lamp = Math.max(0, (lamp - .3) / .7); this.main = false; } // päivällä valo ei erotu maasta
  end() {
    for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false;
    for (const m of this.meshes) m.visible = this.main; const k = this.lamp * POWER; this.uniforms.k.value = k; this.lit.value = this.main ? k : 0;
  }
  lit = { value: 0 }; // puiden ja pylväiden valo

  addFlat(matrix) {
    const q = this.pool[this.used] || (this.pool[this.used] = new THREE.Mesh(this.plane, this.flat)); this.used++;
    if (!q.parent) { q.matrixAutoUpdate = false; q.frustumCulled = false; this.s3.scene.add(q); } q.visible = true; q.matrix.copy(matrix);
  }
  /** Tarkka keila yhdelle junalle. @param path Motion  @param s keulan paikka radalla (m)  @param pos,dir keula ja kulkusuunta paikallisina metreinä  @param low lyhyet valot 0–1 */
  addMain(path, s, pos, dir, low) {
    this.main = true; this.uniforms.low.value = low; this.uniforms.pos.value.copy(pos); this.uniforms.dir.value.copy(dir).setZ(0).normalize();
    if (path.path !== this.path) { this.path = path.path; this.reset(); }
    const a = Math.floor(s / STEP), key = String(a); if (key === this.key) return; this.key = key; // korkeudet kysytään vain uusille poikkileikkauksille
    const P = this.geometry.attributes.position; let i = 0;
    for (const q of this.rows.keys()) if (q < a || q >= a + ROWS) this.rows.delete(q);
    for (let q = a; q < a + ROWS; q++) {
      if (!this.rows.has(q)) this.rows.set(q, this.section(path, q * STEP));
      for (const [x, y, z] of this.rows.get(q)) P.setXYZ(i++, x, y, z);
    }
    P.needsUpdate = true;
  }
  section(path, s) {
    const { s3 } = this, at = q => { const p = path.at(q); return s3.local(p[0], p[1]); }, [x, y] = at(s);
    // Suunta mitataan pidemmältä matkalta: radan pisteiden väli voi olla vain senttejä, ja silloin poikkileikkaus kääntyisi vinoon.
    const A = at(s - 6), B = at(s + 6), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = (B[1] - A[1]) / l, ny = (A[0] - B[0]) / l;
    const ground = (X, Y) => { const q = s3.unlocal(X, Y); return s3.ground(q[0], q[1]); };
    // Radan kohdalla kaistale kulkee kiskojen päällä. Rata oikaisee pienten notkojen yli, joten korkeus on lähiympäristön korkein.
    const rail = Math.max(ground(x, y), ground(...at(s - 9)), ground(...at(s + 9))) + .7;
    return OUT.map(o => { const X = x + nx * o, Y = y + ny * o; return [X, Y, Math.abs(o) < 3 ? rail : ground(X, Y) + .25]; });
  }
}
