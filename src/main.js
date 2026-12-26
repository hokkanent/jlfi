import '@fontsource/barlow/500.css'; import '@fontsource/barlow/600.css'; import '@fontsource/barlow/700.css'; import '@fontsource/barlow-semi-condensed/500.css';
import 'maplibre-gl/dist/maplibre-gl.css'; import './style.css';
import { Map as MapGL, LngLat, AttributionControl, setWorkerUrl, addProtocol } from 'maplibre-gl';
import { photoProtocol, follow } from './photo.js';
import { followTilt, requestTilt, tiltSupported } from './tilt.js';
import { heightProtocol, prefetchHeights } from './heights.js';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { mapStyle, applyEnvironment, LABELS } from './mapstyle.js';
import { environment, sunMoment, weathered, snowy } from './env.js';
import { moonAt } from './sky.js';
import { fetchWeather, weatherAt, describe, snowCover, CLEAR } from './weather.js';
import { Scene3D } from './scene.js';
import { RailGraph } from './railgraph.js'; import { decodeRails } from './railcodec.js'; import { Motion } from './motion.js';
import { consist, carLength } from './models.js';
import { fetchLocations, fetchStations, fetchTrains, fetchTrainsById, currentUnits } from './data.js';
import { createUI, LOW } from './ui.js';
import { trainHash, parseHash, notRunning } from './share.js';
import { clamp, angleDiff, dist } from './geo.js'; import { dimForMeetings } from './meeting.js';

setWorkerUrl(workerUrl); addProtocol('photo', photoProtocol); addProtocol('maasto', heightProtocol);
const $ = q => document.querySelector(q);
const phone = matchMedia('(pointer:coarse)').matches;
const saved = JSON.parse(localStorage.getItem('raidelintu') || '{}');
export const state = {
  trains: new Map(), stations: new Map(), selected: null, ride: null, view: 'chase', graph: null, offset: 0, tilt: false, wipers: false,
  opt: { light: 'nyt', trees: true, terrain: true, buildings: true, photo: true, sky: true, weather: true, cat: 'kaikki', late: false, ...saved },
};
const opt = state.opt, save = () => localStorage.setItem('raidelintu', JSON.stringify(opt));

// Ilman WebGL 2:ta karttaa ei voi piirtää: kerrotaan se, eikä jäädä odottamaan.
if (!document.createElement('canvas').getContext('webgl2')) {
  $('#count').textContent = 'Selaimesi ei tue 3D-karttaa'; $('#tools').hidden = $('#searchBtn').hidden = true;
  $('#layersBtn').onclick = () => $('#about').showModal(); $('#layersBtn').setAttribute('aria-label', 'Tietoja'); $('#aboutX').onclick = () => $('#about').close(); $('#about').showModal();
  throw new Error('WebGL 2 puuttuu');
}
const MAX_PITCH = 85, FOV = 36.87; // kartan omat oletukset
let env = environment(new Date(), 61.5, 24.5);
const map = new MapGL({
  container: 'map', style: mapStyle(env), center: [25.2, 62.6], zoom: innerWidth < 700 ? 5.2 : 5.9, minZoom: 4, maxZoom: 21, maxPitch: MAX_PITCH, attributionControl: false,
  pixelRatio: Math.min(devicePixelRatio, 2), canvasContextAttributes: { antialias: true }, fadeDuration: 150, maxBounds: [[5, 55], [46, 73]], hash: false,
});
// Lähteet luetellaan aina kaikki, vaikka ilmakuvia tai korkeuksia ei vielä olisi ladattu. Pohjakartan lähteet tulevat kartan tiedoista.
const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
map.addControl(new AttributionControl({ compact: true, customAttribution: [
  `Junat: ${link('https://www.digitraffic.fi/', 'Fintraffic / Digitraffic')} CC BY 4.0`,
  `Rata: ${link('https://vayla.fi/vaylista/aineistot/avoindata', 'Väylävirasto')} CC BY 4.0`,
  `Ilmakuvat: ${link('https://www.maanmittauslaitos.fi/', 'Maanmittauslaitos')} 9/2024 CC BY 4.0, ${link('https://kartat.kapsi.fi/', 'Kapsi')}`,
  `Sää: ${link('https://www.ilmatieteenlaitos.fi/avoin-data', 'Ilmatieteen laitos')} CC BY 4.0`,
  `Korkeudet: ${link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles')}`,
  '<a href="#tietoja">Kaikki aineistot ja tekniikat</a>',
] }), 'bottom-left');
map.getContainer().addEventListener('click', e => { if (!e.target.closest('a[href="#tietoja"]')) return; e.preventDefault(); $('#about').showModal(); $('#made').scrollIntoView(); });
setTimeout(() => $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 6000);
const scene = new Scene3D(map);
export const app = { map, scene, state };
if (import.meta.env.DEV || location.search.includes('debug')) window.raidelintu = app;

// ---------- valo ----------
const simDate = () => { if (opt.light === 'nyt') return new Date(); const c = map.getCenter(); return sunMoment(opt.light, c.lat, c.lng); };
let envKey = '', skyAt = 0, stations = null, weatherOk = 0, weather = CLEAR;
/** Taivas ja sää kuuluvat maisemaan: koko maan kuvassa niitä ei näy eikä haeta. */
const close = () => !!state.ride || map.getZoom() > 11;
function updateLight(force) {
  const now = performance.now(); if (!force && now - skyAt < 1000) return; skyAt = now; // kyydissä kamera liikkuu joka kuvassa
  const c = map.getCenter(), date = simDate(), fresh = stations && Date.now() - weatherOk < 60 * 60e3; weather = opt.weather && fresh && close() ? weatherAt(stations, c.lng, c.lat) : CLEAR;
  env = snowy(weathered(environment(date, c.lat, c.lng), weather), snowCover(weather.depth)); env.moon = opt.sky ? { ...moonAt(date, c.lat, c.lng), clear: 1 - .9 * weather.cloud } : null;
  scene.sky.update(date, c.lat, c.lng, env, Math.max(weather.cloud, weather.fog), opt.sky); scene.precip.set(weather, env); scene.interior.wipers.setWeather(weather, env);
  const m = env.moon, k = [env.alt.toFixed(0), env.az / 6 | 0, m && env.lamp > .9 ? `${m.alt / 3 | 0} ${m.az / 6 | 0}` : '', weather.cloud.toFixed(1), weather.fog.toFixed(1), env.snow.toFixed(1)].join('|'); if (!force && k === envKey) return; envKey = k;
  applyEnvironment(map, env, opt.photo); map.setLayoutProperty('roof', 'visibility', opt.buildings && env.snow > .25 ? 'visible' : 'none'); scene.setEnvironment(env); map.triggerRepaint();
}
scene.sky.onload = () => map.triggerRepaint();
/** Havainnot päivittyvät 10 minuutin välein. Vanhaa säätä näytetään enintään tunti, jos palvelu ei vastaa. */
let weatherAsk = 0;
async function updateWeather() {
  if (!opt.weather || !close() || Date.now() - weatherAsk < (Date.now() - weatherOk < 11 * 60e3 ? 10 * 60e3 : 60e3)) return; weatherAsk = Date.now();
  stations = await fetchWeather(); weatherOk = Date.now(); updateLight(true); ui.weather();
}
const weatherText = () => (opt.weather ? describe(weather) : '');
export function applyOptions() {
  save(); if (!map.getSource('dem')) return;
  updateTerrain(); map.setLayoutProperty('hill', 'visibility', opt.terrain ? 'visible' : 'none');
  map.setLayoutProperty('building', 'visibility', opt.buildings ? 'visible' : 'none');
  for (const id of ['photo-base', 'photo']) map.setLayoutProperty(id, 'visibility', opt.photo ? 'visible' : 'none');
  scene.showTrees = opt.trees; updateLight(true); updateWeather().catch(console.warn); refreshScenery(true);
}

/** Korkeudet ladataan vasta, kun maaston muodot erottuvat: koko Suomen kuvassa ne vain hidastaisivat avausta. */
function updateTerrain() {
  const on = opt.terrain && !!(state.ride || map.getZoom() > 10); if (on !== !!map.getTerrain()) map.setTerrain(on ? { source: 'dem', exaggeration: 1 } : null);
}

// ---------- junat ----------
const idOf = (num, date) => date + '/' + num;
export const visible = t => !(opt.cat === 'kauko' && t.cat !== 'Long-distance') && !(opt.cat === 'lahi' && t.cat !== 'Commuter') && !(opt.late && !(delay(t) >= 5));
export function delay(t) { let d = null; for (const r of t.rows) { if (r.act && r.diff !== null) d = r.diff; } const n = nextStop(t); return n?.est && n.diff !== null ? n.diff : d; }
export function nextStop(t) { const i = lastPassed(t); return t.rows.find((r, j) => j > i && r.stop && !r.cancelled && !r.act); }
const lastPassed = t => { let i = -1; t.rows.forEach((r, j) => { if (r.act) i = j; }); return i; };
function toward(t) { for (const r of t.rows.slice(lastPassed(t) + 1)) { const s = state.stations.get(r.code); if (s && !(r.dep && !r.act && r === t.rows[lastPassed(t) + 1] && lastPassed(t) >= 0 && t.rows[lastPassed(t)].code === r.code)) return [s.lon, s.lat]; } return null; }
function train(num, date) {
  const id = idOf(num, date); let t = state.trains.get(id);
  if (!t) state.trains.set(id, t = { id, num, date, line: '', type: '', cat: '', rows: [], sections: [], motion: new Motion(state.graph), speed: 0, seen: 0, cars: null, z: 0 });
  return t;
}
function setCars(t) {
  const u = currentUnits(t.sections, Date.now()), k = JSON.stringify([u, t.type, t.line]); if (t.carKey === k) return;
  t.carKey = k; t.comp = u; t.cars = consist(t); t.length = t.cars.reduce((a, c) => a + carLength(c[0]) + .6, 0);
}
let lag = 9000, okAt = 0;
function ingest(list) {
  const now = Date.now(); let worst = [];
  for (const l of list) {
    const ts = Date.parse(l.timestamp); if (now - ts > 12 * 60e3) continue;
    const t = train(l.trainNumber, l.departureDate); if (ts <= t.seen) continue;
    if (now - ts < 60e3) worst.push(now - ts);
    t.seen = ts; t.speed = l.speed; t.motion.addFix({ lon: l.location.coordinates[0], lat: l.location.coordinates[1], t: ts, speed: l.speed }, toward(t));
  }
  // Näytetään hetki, josta lähes kaikilla junilla on jo havainto.
  if (worst.length > 5) { worst.sort((a, b) => a - b); state.offset = lag = clamp(lag + (worst[worst.length * .8 | 0] + 5000 - lag) * .15, 6000, 25000); }
  for (const [id, t] of state.trains) if (now - t.seen > 12 * 60e3) { if (state.ride === t) stopRide(); state.trains.delete(id); }
  okAt = now; ui.count();
}
const put = list => { for (const d of list) { const t = state.trains.get(idOf(d.num, d.date)); if (t) { Object.assign(t, d); t.running = Date.now(); setCars(t); } } };
async function details() {
  put(await fetchTrains());
  // Asemalla odottavat ja juuri perille tulleet haetaan erikseen, harvemmin.
  const rest = {}; for (const t of state.trains.values()) if (Date.now() - (t.running || 0) > 200e3) (rest[t.date] ||= []).push(t.num);
  await Promise.all(Object.entries(rest).map(async ([d, n]) => put(await fetchTrainsById(d, n.slice(0, 80)))));
  ui.refresh();
}
/** Katsottavan junan tiedot tuoreena ja uusien junien tiedot heti, jotta koko lista voidaan hakea harvemmin. */
async function watch() {
  const now = Date.now(), ask = new Set([state.ride, state.selected].filter(Boolean));
  for (const t of state.trains.values()) if (!t.type && now - (t.asked || 0) > 9e4 && ask.size < 40) { t.asked = now; ask.add(t); }
  const by = {}; for (const t of ask) (by[t.date] ||= []).push(t.num);
  await Promise.all(Object.entries(by).map(async ([d, n]) => put(await fetchTrainsById(d, n)))); if (ask.size) ui.refresh();
}
const every = (fn, ms, onErr) => { const run = async () => { if (!document.hidden) try { await fn(); } catch (e) { console.warn(e); onErr?.(e); } setTimeout(run, ms); }; run(); };

// ---------- kamera ----------
const orbit = { yaw: 24, pitch: 70, d: 120 }; let camBrg = null;
// Paikaltaan katsottavat näkymät: katseen lepoasento (junan kulkusuunnasta, pystysuora = 90), kuvakulma pysty- ja vaakaruudulla, kääntövara.
const SEAT = { cab: { yaw: 0, pitch: 84, fov: [50, 42], turn: 75 }, window: { yaw: 78, pitch: 86, fov: [62, 46], turn: 26 } }, TILT = 9;
// Vetäminen kääntää katsetta heti, puhelimen kallistus tavoitetta (aim), jota katse seuraa tasaisesti ilman käden tärinää.
const look = { yaw: 0, pitch: 0 }, aim = { yaw: 0, pitch: 0 }, TILT_GAIN = 1.3; let lens = null;
const aimBy = (yaw, pitch, turn) => { aim.yaw = clamp(aim.yaw + yaw, -turn, turn); aim.pitch = clamp(aim.pitch + pitch, -TILT, TILT); };
const watchTilt = () => { const seat = state.ride && SEAT[state.view]; followTilt(state.tilt && seat ? (yaw, pitch) => aimBy(yaw * TILT_GAIN, pitch, seat.turn) : null); };
/** Kallistelu päälle tai pois. Kutsutaan painalluksesta, koska iOS kysyy luvan vain silloin. */
async function toggleTilt() {
  const answer = state.tilt ? 'off' : await requestTilt(); state.tilt = opt.tilt = answer === 'granted'; save(); watchTilt(); return answer;
}
const toggleWipers = () => (scene.interior.wipers.on = state.wipers = !state.wipers);
// Aiempi valinta palautetaan vain, jos lupa on yhä voimassa: ilman painallusta selain ei kysy mitään.
if (opt.tilt && tiltSupported()) requestTilt().then(a => { if (a === 'granted') { state.tilt = true; watchTilt(); ui.ride(); } });
function setLens(view) {
  if (lens === view) return; lens = view; look.yaw = look.pitch = aim.yaw = aim.pitch = 0; watchTilt();
  if (!SEAT[view]) { map.setVerticalFieldOfView(FOV); scene.interior.set(null); }
}
export function startRide(t) {
  state.ride = t; state.selected = t; state.view = 'chase'; Object.assign(orbit, { yaw: 24, pitch: 70, d: innerWidth < 700 ? 135 : 105 }); camBrg = null;
  // Junakortin jättämä reunus nostaisi horisontin ruudun yläreunaan.
  map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 }); map.setMaxPitch(110);
  map.setCenterClampedToGround(false); document.body.classList.add('riding'); location.replace(trainHash(t)); for (const h of ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'keyboard']) map[h].disable();
  ui.ride();
}
export function stopRide() {
  if (!state.ride) return; const t = state.ride; state.ride = null; sharpen(follow(null)); setLens('chase'); watchTilt(); map.setMaxPitch(MAX_PITCH); document.body.classList.remove('riding'); for (const h of ['dragPan', 'dragRotate', 'scrollZoom', 'touchZoomRotate', 'touchPitch', 'doubleClickZoom', 'keyboard']) map[h].enable();
  ui.ride(); const p = t.motion.at(t.motion.disp ?? 0); if (p) map.easeTo({ center: [p[0], p[1]], zoom: 16, pitch: 60, elevation: scene.ground(p[0], p[1]), padding: pad(), duration: 900 }); map.once('moveend', () => state.ride || map.setCenterClampedToGround(true));
}
const offset = (lon, lat, brg, d) => { const a = brg * Math.PI / 180, q = scene.local(lon, lat); return scene.unlocal(q[0] + Math.sin(a) * d, q[1] + Math.cos(a) * d); };
function rideCamera(t, dt) {
  const m = t.motion, s = m.disp; if (s === null || s === undefined) return;
  const p = m.at(s), a = m.at(s + 25), b = m.at(s - 45), brg = m.path.length > 1 ? Math.atan2((a[0] - b[0]) * Math.cos(p[1] * Math.PI / 180), a[1] - b[1]) * 180 / Math.PI : p[2];
  camBrg = camBrg === null ? brg : camBrg + angleDiff(camBrg, brg) * (1 - Math.exp(-dt * 2.2));
  const gz = scene.ground(p[0], p[1]); t.z = t.z ? t.z + (gz - t.z) * Math.min(1, dt * 2) : gz; let c;
  setLens(state.view); const seat = SEAT[state.view];
  if (seat) {
    map.setVerticalFieldOfView(seat.fov[innerWidth > innerHeight ? 1 : 0]); scene.interior.set(state.view, look);
    const ease = 1 - Math.exp(-dt * 10), rest = Math.exp(-dt / 40); // kallistuksen lähtökohta seuraa hitaasti käden uutta asentoa
    if (state.tilt) { aim.yaw *= rest; aim.pitch *= rest; }
    look.yaw += (aim.yaw - look.yaw) * ease; look.pitch += (aim.pitch - look.pitch) * ease;
    const pitch = seat.pitch + look.pitch;
    if (state.view === 'cab') { const q = m.at(s + 1.5); c = [q, t.z + 3.1, camBrg + look.yaw, pitch]; }
    else { const q = m.at(s - Math.min(t.length * .4, 60)), o = offset(q[0], q[1], q[2] + 90, 2.1); c = [o, t.z + 2.9, q[2] + seat.yaw + look.yaw, pitch]; }
  }
  else {
    const mid = m.at(s - Math.min(t.length * .3, 22)), yaw = camBrg + orbit.yaw, r = orbit.pitch * Math.PI / 180, o = offset(mid[0], mid[1], yaw + 180, Math.sin(r) * orbit.d);
    c = [o, Math.max(t.z + 3 + Math.cos(r) * orbit.d, scene.ground(o[0], o[1]) + 2.5), yaw, orbit.pitch];
  }
  // Katsepiste 60 m päässä katseen suunnassa: toimii myös korkealla merenpinnasta.
  const r = c[3] * Math.PI / 180, to = offset(c[0][0], c[0][1], c[2], 60 * Math.sin(r));
  map.jumpTo(map.calculateCameraOptionsFromTo(new LngLat(c[0][0], c[0][1]), c[1], new LngLat(to[0], to[1]), c[1] - 60 * Math.cos(r)));
}
{ // kyydissä vetäminen kiertää junaa, nipistys muuttaa etäisyyttä
  const el = map.getCanvasContainer(), pts = new Map(); let pinch = 0;
  el.addEventListener('pointerdown', e => { if (state.ride) pts.set(e.pointerId, [e.clientX, e.clientY]); });
  addEventListener('pointerup', e => { pts.delete(e.pointerId); pinch = 0; }); addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; });
  addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p || !state.ride) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const seat = SEAT[state.view];
    if (seat) { // maisema seuraa sormea
      if (pts.size > 1) return; const k = map.getVerticalFieldOfView() / innerHeight;
      aimBy(-dx * k * 1.3, dy * k, seat.turn); look.yaw = aim.yaw; look.pitch = aim.pitch; return;
    }
    if (pts.size === 1) { orbit.yaw = (orbit.yaw + dx * .35) % 360; orbit.pitch = clamp(orbit.pitch - dy * .2, 15, 84); }
    else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orbit.d = clamp(orbit.d * pinch / d, 18, 700); pinch = d; }
  });
  el.addEventListener('wheel', e => { if (state.ride) { e.preventDefault(); if (state.view === 'chase') orbit.d = clamp(orbit.d * Math.exp(e.deltaY * .0012), 18, 700); } }, { passive: false });
}

// ---------- piirto ----------
const cv = $('#labels'), cx = cv.getContext('2d'); let hits = [];
const colorOf = t => (t.cat === 'Commuter' ? '#a566c4' : t.cat === 'Long-distance' ? '#00a651' : '#7d8f92');
const label = t => t.line || (t.type === 'HL' ? 'L' : t.type ? `${t.type === 'PYO' ? 'Yö' : t.type}${t.num}` : String(t.num));
function drawLabels(list, zoom) {
  const W = innerWidth, H = innerHeight, r = Math.min(devicePixelRatio, 2);
  if (cv.width !== (W * r | 0) || cv.height !== (H * r | 0)) { cv.width = W * r; cv.height = H * r; }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, W, H); hits = []; if (state.ride) return; // kyydissä maisema on pääosassa, joten muiden junien lappuja ei näytetä
  const text = zoom >= 7.6, fs = zoom > 10 ? 14 : 12, on = zoom > 13.8; cx.font = `600 ${fs}px Barlow`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const far = map.transform?.cameraToCenterDistance ? map.transform.cameraToCenterDistance * 7 : 1e9;
  const out = [];
  for (const t of list) {
    const z = zoom > 9 ? scene.ground(t.p[0], t.p[1]) + (on ? 7 * t.scale : 0) : 0, q = scene.project(t.p[0], t.p[1], z, W, H); if (!q || q[2] > far || q[0] < -40 || q[0] > W + 40 || q[1] < -20 || q[1] > H + 40) continue;
    out.push([q, t]);
  }
  out.sort((a, b) => b[0][2] - a[0][2] || a[0][1] - b[0][1]);
  for (const [q, t] of out) {
    const sel = t === state.selected, c = colorOf(t), late = delay(t) >= 5; let [x, y] = q;
    const b = (t.p[2] - map.getBearing()) * Math.PI / 180;
    if (!text && !sel) { cx.beginPath(); cx.arc(x, y, 4.5, 0, 7); cx.fillStyle = c; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = late ? '#ffb14a' : '#fff'; cx.stroke(); hits.push([x, y, 16, 16, t]); continue; }
    if (on) y -= 16;
    const s = label(t), w = Math.max(cx.measureText(s).width + 12, 22), h = fs + 9;
    if (!on && t.speed > 3) { cx.save(); cx.translate(x, y); cx.rotate(b); const o = Math.hypot(Math.sin(b) * w / 2, Math.cos(b) * h / 2) + 3; cx.beginPath(); cx.moveTo(-6, -o); cx.lineTo(0, -o - 8); cx.lineTo(6, -o); cx.closePath(); cx.fillStyle = c; cx.fill(); cx.restore(); }
    if (on) { cx.beginPath(); cx.moveTo(x - 5, y + h / 2 - 1); cx.lineTo(x, y + h / 2 + 7); cx.lineTo(x + 5, y + h / 2 - 1); cx.fillStyle = c; cx.fill(); }
    cx.beginPath(); cx.roundRect(x - w / 2, y - h / 2, w, h, 5); cx.fillStyle = c; cx.fill();
    if (late || sel) { cx.lineWidth = sel ? 3 : 2; cx.strokeStyle = sel ? '#fff' : '#ffb14a'; cx.stroke(); }
    cx.fillStyle = c === '#a566c4' ? '#fff' : '#04150c'; cx.fillText(s, x, y + .5); hits.push([x, y, Math.max(w / 2, 20), 20, t]);
  }
}
let aheadAt = 0;
function loadAhead(t, now) {
  if (now - aheadAt < 1000) return; aheadAt = now;
  // Matka vastaa noin 15 sekunnin ajoa. Reitti tunnetaan enintään 700 m viimeisen havainnon ohi.
  const m = t.motion, end = m.path.at(-1)?.[2]; if (end === undefined || m.disp === null) return;
  if (opt.terrain) prefetchHeights([0, 700, 1500].map(d => m.at(Math.min(m.disp + d, end))).filter(Boolean));
  if (!opt.photo) return; const reach = clamp(t.speed / 3.6 * 15, 300, 900), known = [], soon = [];
  for (let d = -400; d < end - m.disp + 50; d += 50) {
    let p = m.at(Math.min(m.disp + d, end)); if (!p) continue;
    if (state.view === 'window') p = offset(p[0], p[1], p[2] + 90, 60); // ikkunasta näkyy vain oikea puoli
    known.push(p); if (d >= 0 && d <= reach) soon.push(p);
  }
  sharpen(follow(known, map.getZoom() > 15.4 ? soon : []));
}
const sharpen = tiles => { if (tiles.length) for (const id of ['photoBase', 'photo']) map.refreshTiles(id, tiles); };
/** Heikolla laitteella piirtotarkkuutta lasketaan, kunnes liike on sujuvaa. */
let ratio = Math.min(devicePixelRatio, 2), slow = 0;
function adapt(dt) {
  slow = slow * .98 + Math.min(dt, .1) * .02; if (slow < .036 || ratio <= 1) return;
  ratio = Math.max(1, ratio * .8); slow = 0; map.setPixelRatio(ratio);
}
let last = performance.now(), drawn = 0, sceneryAt = 0, busy = false;
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || !state.graph) { last = now; return; }
  const zoom = map.getZoom(), near = zoom > 13.6 || state.ride;
  // Jatkuvasti piirretään vain, kun jokin liikkuu lähellä; enintään noin 60 kuvaa sekunnissa.
  if (now - drawn < (state.ride || busy || map.isMoving() ? 12 : 90)) return;
  const dt = Math.min(3, (now - last) / 1000); last = drawn = now; if (busy && dt < .5) adapt(dt);
  const T = Date.now() - lag, list = [], solid = [], c = map.getCenter(), scale = state.ride ? 1 : clamp(2 ** (15.9 - zoom), 1, 4), reach = Math.max(2500, 9e6 / 2 ** (zoom - 3));
  for (const t of state.trains.values()) {
    const s = t.motion.step(T, dt); if (s === null) continue; t.p = t.motion.at(s); t.scale = scale;
    if (!visible(t) && t !== state.ride && t !== state.selected) continue; list.push(t);
    if (near && dist(t.p[0], t.p[1], c.lng, c.lat) < reach) { setCars(t); solid.push({ id: t.id, path: t.motion, s, cars: t.cars, scale, low: 0, train: t, lit: t === state.ride, main: t === state.ride, d: dist(t.p[0], t.p[1], c.lng, c.lat) }); }
  }
  dimForMeetings(solid.map(x => x.train), dt); for (const x of solid) x.low = x.train.low;
  // Kartalla tarkat etuvalot saa valittu juna tai muuten lähin.
  if (!state.ride && solid.length) (solid.find(x => x.id === state.selected?.id) || solid.reduce((a, b) => (b.d < a.d ? b : a))).main = true;
  const was = busy; scene.placeTrains(solid); busy = solid.length > 0 || !!state.ride || scene.precip.active; scene.sky.drift(dt, weather.wind);
  if (state.ride) { rideCamera(state.ride, dt); loadAhead(state.ride, now); ui.hud(); }
  if (near) { const q = map.getCenter(); if (now - sceneryAt > 250) { sceneryAt = now; const p = state.ride?.p || [q.lng, q.lat]; scene.updateScenery(p[0], p[1], map.getZoom()); } scene.settle(); if (busy || was) map.triggerRepaint(); }
  drawLabels(list, map.getZoom());
}
let sT; const refreshScenery = f => { clearTimeout(sT); sT = setTimeout(() => { const c = state.ride?.p || map.getCenter().toArray(); scene.updateScenery(c[0], c[1], map.getZoom(), f); map.triggerRepaint(); }, 350); };

// ---------- käyttöliittymä ----------
const ui = createUI(app, { startRide, stopRide, applyOptions, delay, nextStop, colorOf, label, flyToTrain, flyToStation, visible, setCars, toggleTilt, tiltSupported, weatherText, toggleWipers });
function pad() { const s = $('#sheet'); if (LOW.matches) return { left: s.offsetWidth, bottom: 0 }; return { left: 0, bottom: innerWidth < 760 && !s.hidden ? Math.min(s.offsetHeight, innerHeight * .62) : 0 }; }
function flyToTrain(t) { const p = t.p || t.motion.at(t.motion.disp || 0); if (p) map.flyTo({ center: [p[0], p[1]], zoom: Math.max(14.8, map.getZoom()), pitch: 55, padding: pad(), duration: 1800 }); }
function flyToStation(s) { map.flyTo({ center: [s.lon, s.lat], zoom: Math.max(14.6, Math.min(16.5, map.getZoom())), pitch: 55, padding: pad(), duration: 1800 }); }
map.on('click', e => {
  if (state.ride) return;
  const { x, y } = e.point, h = [...hits].reverse().find(([a, b, w, k]) => Math.abs(a - x) <= w && Math.abs(b - y) <= k);
  if (h) return ui.train(h[4]);
  const f = map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['station', 'station-dot'] })[0];
  if (f) return ui.station(f.properties.code);
  ui.close();
});
map.on('rotate', () => ($('#compass svg').style.transform = `rotate(${-map.getBearing()}deg)`));
map.on('pitch', () => ($('#tilt').textContent = map.getPitch() > 20 ? '2D' : '3D'));
$('#tilt').onclick = () => map.easeTo({ pitch: map.getPitch() > 20 ? 0 : 60 });
$('#compass').onclick = () => map.easeTo({ bearing: 0 });
$('#locate').onclick = () => navigator.geolocation?.getCurrentPosition(p => map.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 13.5, pitch: 50 }), () => ui.toast('Sijaintia ei saatu. Salli sijainti selaimen asetuksista.'), { timeout: 8000 });
map.on('moveend', () => { updateLight(); if (!state.ride) sharpen(follow(null)); }); map.on('zoom', () => map.getSource('dem') && updateTerrain()); setInterval(updateLight, 30e3); every(updateWeather, 5000);
map.on('sourcedata', e => { if (e.isSourceLoaded && e.sourceId === 'omt' && e.tile) { scene.areasUntil = performance.now() + 2000; if (map.getZoom() > 15) map.triggerRepaint(); } });
map.on('pitchend', () => ui.count()); $('#tilt').textContent = '3D';
document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });

const styleReady = new Promise(r => map.once('style.load', r));
// Rataverkkoa yritetään uudelleen, kunnes se latautuu: ilman sitä raiteet ja junat eivät näy.
const loadRails = async (wait = 1000) => {
  try { const r = await fetch(import.meta.env.BASE_URL + 'data/rails.bin'); if (!r.ok) throw new Error('Rataverkko ' + r.status); return await r.arrayBuffer(); }
  catch (e) { console.warn(e); await new Promise(ok => setTimeout(ok, wait)); return loadRails(Math.min(wait * 2, 15000)); }
};
const railsReady = loadRails().then(b => { state.graph = scene.graph = new RailGraph(decodeRails(new Uint8Array(b))); });
const down = () => { if (Date.now() - okAt > 20e3) ui.offline(); };
styleReady.then(() => { map.addLayer(scene, LABELS); applyOptions(); });
Promise.all([styleReady, railsReady]).then(() => map.getSource('rails').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: state.graph.edges.filter(e => e.len > 250).map(e => e.pts) } }] }));
(async () => {
  const st = fetchStations().then(m => { state.stations = m; styleReady.then(() => map.getSource('stations').setData({ type: 'FeatureCollection', features: [...m.values()].filter(s => s.passenger).map(s => ({ type: 'Feature', properties: { name: s.name, code: s.code }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })) })); }).catch(e => { console.warn(e); });
  await Promise.all([railsReady, st]);
  requestAnimationFrame(frame); let first = true;
  every(async () => { ingest(await fetchLocations()); if (first) { first = false; every(details, 9e4); setTimeout(() => every(watch, 30e3), 15e3); openHash(); } }, 5000, down);
})();
async function openHash() {
  const h = parseHash(location.hash); if (!h) return;
  if (h.station) { const s = state.stations.get(h.station); if (s) { ui.station(s.code); flyToStation(s); } return; }
  const t = [...state.trains.values()].find(x => x.num === h.num && (!h.date || x.date === h.date));
  if (t) { ui.train(t); setTimeout(() => flyToTrain(t), 300); return; }
  let d = null; if (h.date) try { [d] = await fetchTrainsById(h.date, [h.num]); } catch (e) { console.warn(e); }
  ui.toast(notRunning(h.num, d, Date.now()));
}
