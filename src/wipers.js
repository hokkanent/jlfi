// Tuulilasin pyyhkijät ja lasille osuvat pisarat ohjaamossa.
import * as THREE from 'three';
const CYCLE = 1.5, PARK = 3, FAR = 112, IN = .1, OUT = .64, DROPS = 420, R = Math.PI / 180; // s, astetta, m
/** Pyyhkijän kulma asteina, kun kierroksesta on kulunut osuus p (0–1). */
export const sweep = p => PARK + (FAR - PARK) * (1 - Math.cos(2 * Math.PI * p)) / 2;
/** Kierroksen seuraava vaihe. Sammutettu pyyhkijä ajaa kierroksen loppuun ja jää lepoasentoon. */
export const advance = (p, dt, on) => { const q = p + dt / CYCLE; return !on && (p === 0 || q >= 1) ? 0 : q % 1; };

export class Wipers {
  /** @param v aukon mitat  @param black pyyhkijöiden materiaali */
  constructor(v, black) {
    this.group = new THREE.Group(); this.on = false; this.p = 0; this.at = null; this.k = 0; this.v = v; this.deg = sweep(0);
    this.pivots = [[-.5, v.y - v.h / 2 - .01], [.06, v.y - v.h / 2 - .01]];
    this.arms = this.pivots.map(([x, y]) => {
      const g = new THREE.Group(), box = (l, h, at, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, .008), black); m.position.set(at, 0, z); g.add(m); };
      box(.4, .012, .2, .01); box(OUT - IN, .009, (OUT + IN) / 2, 0); g.position.set(x, y, -v.d - .05); this.group.add(g); return g;
    });
    this.drops = Array.from({ length: DROPS }, () => ({ size: 0, full: 0 }));
    const g = this.geo = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['size', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(DROPS * n), n).setUsage(THREE.DynamicDrawUsage));
    this.glass = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 }, tint: { value: new THREE.Color() }, snow: { value: 0 } },
      vertexShader: 'attribute float size; uniform float px; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*px/gl_Position.w; if(size<=0.) gl_Position=vec4(2.,2.,2.,1.); }',
      // Pisara kääntää maiseman: yläreuna on tumma ja alareuna vaalea. Lumihiutale on pehmeä ja vaalea.
      fragmentShader: 'uniform vec3 tint; uniform float snow; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=length(q), e=smoothstep(1.,.8,d), up=smoothstep(-.8,.9,q.y); vec4 w=vec4(tint*mix(.35,1.15,up),e*mix(.3,.6,smoothstep(.2,.95,d))); gl_FragColor=mix(w,vec4(mix(tint,vec3(1.),.35),.85*smoothstep(1.,.25,d)),snow); }' }));
    this.glass.frustumCulled = false; this.glass.visible = false; this.group.add(this.glass);
  }
  setWeather(w, env) {
    this.k = Math.max(w.rain, w.snow); const u = this.glass.material.uniforms; u.snow.value = w.snow > w.rain ? 1 : 0; u.tint.value.setStyle(env.fog, THREE.LinearSRGBColorSpace).lerp(new THREE.Color(1, 1, 1), .3 * (1 - env.lamp));
  }
  /** @param px pikseliä radiaania kohti */
  update(now, px) {
    const dt = Math.min(.1, (now - (this.at ?? now)) / 1000), was = this.deg; this.at = now; this.p = advance(this.p, dt, this.on); this.deg = sweep(this.p);
    for (const a of this.arms) a.rotation.z = this.deg * R;
    this.glass.visible = this.k > 0; if (!this.k) { for (const d of this.drops) d.size = d.full = 0; return; }
    this.glass.material.uniforms.px.value = px;
    const { w, h, y, d: far } = this.v, n = Math.round(DROPS * (.35 + .65 * this.k)), lo = Math.min(was, this.deg) - 1, hi = Math.max(was, this.deg) + 1, born = dt * (.12 + .5 * this.k), pos = this.geo.attributes.position, size = this.geo.attributes.size;
    this.drops.forEach((d, i) => {
      if (i < n && !d.full && Math.random() < born) {
        const x = (Math.random() - .5) * w, z = y + (Math.random() - .5) * h; d.full = .004 + .011 * Math.random() ** 2.5; d.size = d.full * .6; pos.setXYZ(i, x, z, -far - .06);
        d.polar = this.pivots.map(([a, b]) => [Math.hypot(x - a, z - b), Math.atan2(z - b, x - a) / R]).filter(([r]) => r > IN && r < OUT);
      } else if (d.full) {
        d.size = Math.min(d.full, d.size + dt * .02);
        if (Math.random() < dt * .04 || (was !== this.deg && d.polar.some(([, a]) => a > lo && a < hi))) d.size = d.full = 0;
      }
      size.setX(i, d.size);
    });
    pos.needsUpdate = size.needsUpdate = true;
  }
}
