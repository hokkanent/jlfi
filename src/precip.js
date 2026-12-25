// Sade, lumi ja sumu kameran ympärillä. Hiukkaset pysyvät paikoillaan maailmassa, joten juna ajaa niiden läpi.
import * as THREE from 'three';
const BOX = 26, RAIN = 3500, SNOW = 3800, SHELLS = 12;
const mod = (v, m) => ((v % m) + m) % m;

export class Precipitation {
  constructor() {
    this.group = new THREE.Group(); this.fall = { rain: [0, 0, 0], snow: [0, 0, 0] }; this.cam = null; this.speed = new THREE.Vector3(); this.w = null;
    const seeds = (n, each) => { const a = new Float32Array(n * each * 4); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const q = [r(), r(), r()]; for (let j = 0; j < each; j++) a.set([...q, j], (i * each + j) * 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * each * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 4)); return g; };
    const common = () => ({ cam: { value: new THREE.Vector3() }, off: { value: new THREE.Vector3() }, tint: { value: new THREE.Color() }, k: { value: 1 } });
    const WRAP = `attribute vec4 seed; uniform vec3 cam,off,tint; uniform float k; varying float a; vec3 rel(){ return mod(seed.xyz*${BOX}.+off,${BOX}.)-${BOX / 2}.; }`;
    this.rain = new THREE.LineSegments(seeds(RAIN, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...common(), streak: { value: new THREE.Vector3() } },
      vertexShader: `${WRAP} uniform vec3 streak; void main(){ vec3 p=rel(); float d=length(p); a=k*smoothstep(1.5,4.,d)*smoothstep(${BOX / 2}.,6.,d)*(1.-.7*seed.w); gl_Position=projectionMatrix*vec4(cam+p+streak*seed.w,1.); }`,
      fragmentShader: 'uniform vec3 tint; varying float a; void main(){ gl_FragColor=vec4(tint,a); }' }));
    this.snow = new THREE.Points(seeds(SNOW, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...common(), px: { value: 1 }, t: { value: 0 }, dpr: { value: 1 } },
      vertexShader: `${WRAP} uniform float px,t,dpr; void main(){ vec3 p=rel(); p.xy+=vec2(sin(t+seed.x*40.),cos(t*.8+seed.y*40.))*.35; float d=length(p); a=k*smoothstep(1.2,3.,d)*smoothstep(${BOX / 2}.,8.,d);
        gl_Position=projectionMatrix*vec4(cam+p,1.); gl_PointSize=clamp((.03+.03*seed.x)*px/gl_Position.w,1.3*dpr,9.*dpr); }`,
      fragmentShader: 'uniform vec3 tint; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(tint,a*smoothstep(1.,.3,d)); }' }));
    // Sumu: läpikuultavia tasoja eri etäisyyksillä. Etäisyyttä hajautetaan pikseleittäin, jotta tasojen rajat eivät näy.
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('n', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS }, (_, i) => i), 1)); g.instanceCount = SHELLS;
    this.fog = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color() }, vis: { value: 1e4 }, z: { value: new THREE.Vector4() }, inv: { value: new THREE.Matrix4() }, k: { value: 0 } },
      vertexShader: 'attribute float n; uniform mat4 inv; varying float i; varying vec3 ray; void main(){ i=n; vec4 a=inv*vec4(position.xy,1.,1.), b=inv*vec4(position.xy,-1.,1.); ray=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(position.xy,0.,1.); }',
      // Tason i takana on optista matkaa 0,27 yksikköä lisää; näkyvyys on noin kolme yksikköä.
      fragmentShader: `varying float i; varying vec3 ray; uniform vec3 tint; uniform float vis,k; uniform vec4 z; void main(){
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+i*.618), d=(i+j+.05)*.27*vis/3.;
        float depth=((z.x*d+z.y)/(z.z*d))*.5+.5; if(depth>=1.) depth=.999999; gl_FragDepth=max(depth,0.);
        float up=normalize(ray).z; gl_FragColor=vec4(tint,k*.237*(1.-.55*smoothstep(.05,.7,up))); }` }));
    this.rain.renderOrder = this.snow.renderOrder = 20; this.fog.renderOrder = 10;
    for (const o of [this.fog, this.rain, this.snow]) { o.frustumCulled = false; o.visible = false; this.group.add(o); }
  }
  set(w, env, lit) {
    this.w = w; const c = (o, hex, mix) => o.material.uniforms.tint.value.setStyle(hex, THREE.LinearSRGBColorSpace).lerp(new THREE.Color(1, 1, 1), mix), day = 1 - env.lamp;
    c(this.rain, env.fog, .35 + .2 * day); c(this.snow, env.fog, .35 + .6 * day); c(this.fog, env.fog, 0); this.lit = lit;
  }
  get active() { return !!this.w && this.near && (this.w.rain > 0 || this.w.snow > 0); }
  /** @param P kartan matriisi paikallisista metreistä  @param px pikseliä radiaania kohti kerrottuna mittakaavalla  @param near ollaanko maan lähellä */
  render(P, inv, px, dpr, near, now) {
    this.near = near; const w = this.w, real = (now - (this.at ?? now)) / 1000, dt = Math.min(.1, real); this.at = now;
    this.rain.visible = near && w?.rain > 0; this.snow.visible = near && w?.snow > 0; this.fog.visible = near && w?.fog > .02; if (!this.rain.visible && !this.snow.visible && !this.fog.visible) { this.cam = null; return; }
    const e = P.elements, q = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(inv), cam = new THREE.Vector3(q.x / q.w, q.y / q.w, q.z / q.w); // kameran paikka on se piste, jonka kaikki kuvat ovat nollia
    const v = this.cam && real > .001 ? cam.clone().sub(this.cam).divideScalar(real) : null; if (v && v.length() < 120) this.speed.lerp(v, .2); else this.speed.multiplyScalar(.5); this.cam = cam;
    const step = (o, f, fall, gust) => { // paikat lasketaan täällä tarkoilla luvuilla, varjostimeen menee vain pieni erotus
      const s = [w.wind[0] * gust, w.wind[1] * gust, -fall], u = o.material.uniforms; s.forEach((x, i) => (f[i] = mod(f[i] + x * dt, BOX))); u.cam.value.copy(cam); u.off.value.set(mod(f[0] - cam.x, BOX), mod(f[1] - cam.y, BOX), mod(f[2] - cam.z, BOX)); return s;
    };
    if (this.rain.visible) { const s = step(this.rain, this.fall.rain, 7.5, .8), u = this.rain.material.uniforms; u.streak.value.set(s[0] - this.speed.x, s[1] - this.speed.y, s[2] - this.speed.z).multiplyScalar(-1 / 28); u.k.value = .8; this.rain.geometry.setDrawRange(0, 2 * Math.round(RAIN * (.25 + .75 * w.rain))); }
    if (this.snow.visible) { step(this.snow, this.fall.snow, 1.3, .7); const u = this.snow.material.uniforms; u.px.value = px; u.dpr.value = dpr; u.t.value = now / 1000 % 628; u.k.value = .9; this.snow.geometry.setDrawRange(0, Math.round(SNOW * (.2 + .8 * w.snow))); }
    if (this.fog.visible) {
      const s = Math.hypot(e[3], e[7], e[11]), f = [e[3] / s, e[7] / s, e[11] / s], u = this.fog.material.uniforms; // syvyys katseen suunnassa: z = x·d + y, w = z·d
      u.z.value.set(e[2] * f[0] + e[6] * f[1] + e[10] * f[2], e[2] * cam.x + e[6] * cam.y + e[10] * cam.z + e[14], s, 0); u.inv.value.copy(inv); u.vis.value = Math.max(w.vis, 150); u.k.value = Math.min(1, w.fog * 2);
    }
  }
}
