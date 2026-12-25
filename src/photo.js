// Ilmakuvat Kapsin WMS-palvelusta. Näkyvät ruudut haetaan ensin, kyydissä myös radan suunta ennakkoon.
// Haetut kuvat jäävät muistiin ja laitteelle, jottei vapaaehtoisten palvelua eikä kävijän liittymää kuormiteta turhaan.
// Kapsin valmiit karttaruudut (/ortokuva/z/x/y.jpg) ohjaavat osoitteeseen, jonka varmenne ei kelpaa selaimille (tarkistettu 12/2026).
import { clamp } from './geo.js';

const WMS = 'https://tiles.kartat.kapsi.fi/ortokuva?service=WMS&version=1.1.1&request=GetMap&layers=ortokuva&styles=&srs=EPSG:3857&width=512&height=512&format=image/jpeg&bbox=';
const HALF = 20037508.342789244, MAX = 200; // ruutua muistissa
const SLOTS = 12, AHEAD_SLOTS = 6, SIDE = 200; // hakuja kerralla, niistä ennakkoon; m pisteen ympäriltä
const KEEP = 800, AGE = 30 * 864e5; // laitteella enintään noin 45 Mt, kuukauden ajan
export const PHOTO_ZOOM = 16;

// ---------- haku ja tallennus laitteelle ----------
const store = globalThis.caches ? caches.open('ilmakuvat-1').catch(() => null) : Promise.resolve(null);
let puts = 0;
async function load(z, x, y) {
  const s = 2 * HALF / 2 ** z, w = x * s - HALF, n = HALF - y * s, url = WMS + [w, n - s, w + s, n].join(',');
  const c = await store, hit = await c?.match(url).catch(() => null);
  if (hit && Date.now() - hit.headers.get('x-haettu') < AGE) return hit.arrayBuffer();
  const data = await get(url).catch(() => new Promise(ok => setTimeout(ok, 1500)).then(() => get(url))); // yksi uusi yritys
  if (c) keep(c, url, data.slice(0)).catch(() => {}); // tila voi olla täynnä
  return data;
}
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok || !/^image/.test(r.headers.get('content-type') || '')) throw new Error('Ilmakuva ' + r.status);
  return r.arrayBuffer();
}
async function keep(c, url, data) {
  await c.put(url, new Response(data, { headers: { 'content-type': 'image/jpeg', 'x-haettu': Date.now() } })); if (puts++ % 50) return;
  const all = await c.keys(); await Promise.all(all.slice(0, Math.max(0, all.length - KEEP)).map(k => c.delete(k)));
}

// ---------- jono ----------
const jobs = new Map(); // avain -> { p, run, users, state }
let ahead = [], busy = 0, busyAhead = 0;
function job(k) {
  let j = jobs.get(k); if (j) { jobs.delete(k); jobs.set(k, j); return j; }
  j = { users: 0, state: 'odottaa' }; j.p = new Promise((ok, no) => Object.assign(j, { ok, no })); j.p.catch(() => {}); jobs.set(k, j);
  if (jobs.size > MAX) for (const [q, o] of jobs) if (o.state === 'valmis') { jobs.delete(q); break; }
  return j;
}
function run(k, j, early) {
  j.state = 'haussa'; busy++; busyAhead += early;
  load(...k.split('/').map(Number)).then(d => { j.state = 'valmis'; j.ok(d); }, e => { if (jobs.get(k) === j) jobs.delete(k); j.no(e); })
    .finally(() => { busy--; busyAhead -= early; pump(); });
}
function pump() {
  for (const [k, j] of jobs) { if (busy >= SLOTS) return; if (j.state === 'odottaa') run(k, j, 0); }
  while (busy < SLOTS && busyAhead < AHEAD_SLOTS && ahead.length) { const k = ahead.shift(); if (!jobs.has(k)) run(k, job(k), 1); }
}

/** MapLibren protokolla photo://z/x/y. Ruutu, joka ehtii poistua näkymästä ennen haun alkua, jää hakematta. */
export async function photoProtocol({ url }, abort) {
  const k = url.slice(8), j = job(k); j.users++;
  abort?.signal.addEventListener('abort', () => { if (--j.users <= 0 && j.state === 'odottaa' && jobs.get(k) === j) { jobs.delete(k); j.no(new DOMException('Peruttu', 'AbortError')); } }, { once: true });
  pump(); return { data: (await j.p).slice(0) }; // kopio, koska kartta ottaa puskurin omakseen
}
/** Hae ennakkoon ruudut pisteiden [lon, lat] ympäriltä, tärkein ensin. Uusi kutsu korvaa vielä aloittamattomat haut. */
export function prefetch(points, zoom) {
  const z = clamp(Math.round(zoom), 14, PHOTO_ZOOM), n = 2 ** z, want = new Set();
  for (const [lon, lat] of points) {
    const r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n, d = SIDE / (2 * HALF * Math.cos(r) / n);
    for (let x = Math.floor(fx - d); x <= fx + d; x++) for (let y = Math.floor(fy - d); y <= fy + d; y++) want.add(`${z}/${x}/${y}`);
  }
  ahead = navigator.connection?.saveData ? [] : [...want].filter(k => !jobs.has(k)); pump();
}
