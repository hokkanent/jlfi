// Ohjaamon ja matkustamon ikkunan reunat. Piirretään kartan päälle omalla kameralla, joka vain kääntyy katseen mukana.
import * as THREE from 'three';
import { Wipers } from './wipers.js';

// w, h: aukon koko (m), d: etäisyys silmästä, y: aukon keskikohta silmään nähden
const VIEWS = {
  cab: { w: 1.24, h: .84, d: .9, y: -.02, r: .1, wall: '#2b3034', side: '#1b1f22', seal: '#0b0d0e' },
  window: { w: 1.04, h: .74, d: .72, y: 0, r: .1, wall: '#d3d0c8', side: '#a9a79f', seal: '#1a1d1e' },
};
// Ohjaamon sivuseinät (m): x = etäisyys silmästä sivulle, back = seinän takareuna, z = ikkunan keskikohta silmästä taaksepäin.
const SIDE = { x: 1.05, back: 1.25, z: -.3, w: .9, h: .74, r: .09 };
const rounded = (P, w, h, r) => {
  const p = new P(), x = w / 2, y = h / 2;
  p.moveTo(-x + r, -y); p.lineTo(x - r, -y); p.quadraticCurveTo(x, -y, x, -y + r); p.lineTo(x, y - r); p.quadraticCurveTo(x, y, x - r, y);
  p.lineTo(-x + r, y); p.quadraticCurveTo(-x, y, -x, y - r); p.lineTo(-x, -y + r); p.quadraticCurveTo(-x, -y, -x + r, -y); return p;
};
const shifted = (path, dx) => new THREE.Path().setFromPoints(path.getPoints(8).map(p => p.setX(p.x + dx)));
/** Seinä, jossa on aukko; reunus on paksuudeltaan depth. */
const panel = (w, h, hole, depth, face, side) => {
  const s = rounded(THREE.Shape, w, h, .02); s.holes.push(hole);
  return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }), [face, side]);
};

export class Interior {
  constructor() {
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(50, 1, .05, 20); this.camera.rotation.order = 'YXZ';
    this.mats = []; this.view = null; this.groups = {};
    const mat = c => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); this.mats.push([m, new THREE.Color(c)]); return m; };
    for (const [k, v] of Object.entries(VIEWS)) {
      const g = this.groups[k] = new THREE.Group(), side = mat(v.side);
      const wall = panel(k === 'cab' ? SIDE.x * 2 : 9, 6, rounded(THREE.Path, v.w + .05, v.h + .05, v.r + .02), .09, mat(v.wall), side);
      const seal = panel(v.w + .06, v.h + .06, rounded(THREE.Path, v.w, v.h, v.r), .03, mat(v.seal), mat(v.seal));
      wall.position.set(0, v.y, -v.d); seal.position.set(0, v.y, -v.d - .03); g.add(wall, seal);
      if (k === 'cab') { const desk = new THREE.Mesh(new THREE.BoxGeometry(SIDE.x * 2, .05, .5), side); desk.position.set(0, v.y - v.h / 2 - .06, -v.d + .22); this.wipers = new Wipers(v, mat('#14181a')); g.add(desk, this.wipers.group); this.addSides(g, v, mat, side); }
      g.visible = false; this.scene.add(g);
    }
  }
  /** Ohjaamon sivuseinät ikkunoineen kummallekin puolelle. */
  addSides(g, v, mat, edge) {
    const face = mat('#23282c'), seal = mat(v.seal), len = v.d + SIDE.back, mid = (SIDE.back - v.d) / 2, { x, z, w, h, r } = SIDE;
    for (const s of [1, -1]) { // 1 = oikea; vasemmalla seinän oma x-akseli osoittaa eteenpäin
      const wall = panel(len, 6, shifted(rounded(THREE.Path, w + .05, h + .05, r + .02), (z - mid) * s), .06, face, edge);
      const rim = panel(w + .06, h + .06, rounded(THREE.Path, w, h, r), .03, seal, seal);
      wall.position.set(x * s, v.y, mid); rim.position.set((x + .03) * s, v.y, z); wall.rotation.y = rim.rotation.y = -s * Math.PI / 2; g.add(wall, rim);
    }
  }
  /** Sisätila hämärtyy illalla mutta jää erottumaan. */
  setLamp(lamp) { for (const [m, c] of this.mats) m.color.copy(c).multiplyScalar(1 - .72 * lamp); }
  /** @param look { yaw, pitch } asteina aukon keskeltä; yaw oikealle ja pitch ylös positiivinen */
  set(view, look) {
    this.view = this.groups[view] ? view : null; for (const [k, g] of Object.entries(this.groups)) g.visible = k === view;
    if (this.view) this.camera.rotation.set(look.pitch * Math.PI / 180, -look.yaw * Math.PI / 180, 0);
  }
  render(renderer, fov, aspect, height) {
    if (!this.view) return; if (this.view === 'cab') this.wipers.update(performance.now(), height / 2 / Math.tan(fov * Math.PI / 360));
    this.camera.fov = fov; this.camera.aspect = aspect; this.camera.updateProjectionMatrix();
    renderer.clearDepth(); renderer.render(this.scene, this.camera);
  }
}
