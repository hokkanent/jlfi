// Ilmakuvat Kapsin WMS-palvelusta. Kyydissä tarkimmat ruudut haetaan vain radan vierestä ja ennakkoon, muualla riittää karkeampi kuva.
// Haetut kuvat jäävät muistiin ja laitteelle, jottei vapaaehtoisten palvelua eikä kävijän liittymää kuormiteta turhaan.
// Kapsin valmiit karttaruudut (/ortokuva/z/x/y.jpg) ohjaavat osoitteeseen, jonka varmenne ei kelpaa selaimille (tarkistettu 12/2026).

const WMS = 'https://tiles.kartat.kapsi.fi/ortokuva?service=WMS&version=1.1.1&request=GetMap&layers=ortokuva&styles=&srs=EPSG:3857&format=image/jpeg';
const HALF = 20037508.342789244, MAX = 200; // ruutua muistissa
const SLOTS = 12, AHEAD_SLOTS = 6, SIDE = 60; // hakuja kerralla, niistä ennakkoon; m pisteen ympäriltä
const KEEP = 800, AGE = 30 * 864e5; // laitteella enintään noin 45 Mt, kuukauden ajan
export const PHOTO_ZOOM = 16;

// ---------- haku ja tallennus laitteelle ----------
const store = globalThis.caches ? caches.open('ilmakuvat-1').catch(() => null) : Promise.resolve(null);
let puts = 0;
async function load(z, x, y, px) {
  const s = 2 * HALF / 2 ** z, w = x * s - HALF, n = HALF - y * s, url = `${WMS}&width=${px}&height=${px}&bbox=${[w, n - s, w + s, n]}`;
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
  const k = url.slice(8); if (near && k.startsWith(PHOTO_ZOOM + '/') && !near.has(k)) { blank.add(k); return { data: EMPTY.slice(0) }; }
  const key = sized(k), j = job(key); j.users++; blank.delete(k); key.endsWith('/512') ? small.delete(k) : small.add(k);
  abort?.signal.addEventListener('abort', () => { if (--j.users <= 0 && j.state === 'odottaa' && jobs.get(key) === j) { jobs.delete(key); j.no(new DOMException('Peruttu', 'AbortError')); } }, { once: true });
  pump(); return { data: (await j.p).slice(0) }; // kopio, koska kartta ottaa puskurin omakseen
}

// ---------- kyydin rajaus ----------
// Läpinäkyvä kuva: alta näkyy karkeampi ilmakuva.
const EMPTY = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII='), c => c.charCodeAt(0)).buffer;
let near = null; // sallitut tarkat ruudut (null = kaikki)
const blank = new Set(), small = new Set(); // tyhjänä ja kevennettynä annetut
/** Kyydissä pienempi kuva riittää, ellei täysi ole jo muistissa. */
const sized = k => `${k}/${!near || jobs.has(k + '/512') ? 512 : k.startsWith(PHOTO_ZOOM + '/') ? 448 : 320}`;
const around = points => {
  const n = 2 ** PHOTO_ZOOM, out = new Set();
  for (const [lon, lat] of points) {
    const r = lat * Math.PI / 180, fx = (lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n, d = SIDE / (2 * HALF * Math.cos(r) / n);
    for (let x = Math.floor(fx - d); x <= fx + d; x++) for (let y = Math.floor(fy - d); y <= fy + d; y++) out.add(`${PHOTO_ZOOM}/${x}/${y}`);
  }
  return out;
};
/** Kyydissä: tarkat kuvat vain reitin known ympäriltä, ja niistä soon haetaan jo ennakkoon tärkein ensin.
 *  Palauttaa ruudut, jotka kartan pitää hakea uudelleen, kun ne ovat näkyvissä. Ilman reittiä rajaus poistuu. */
export function follow(known, soon = []) {
  near = known ? around(known) : null; if (!known) ahead = [];
  else { ahead = navigator.connection?.saveData ? [] : [...around(soon)].map(sized).filter(k => !jobs.has(k)); pump(); }
  // Ruutu pysyy listalla, kunnes kartta on oikeasti hakenut sen: näkymän ulkopuolella olevia kartta ei päivitä.
  const again = near ? [...blank].filter(k => near.has(k)) : [...new Set([...blank, ...small])];
  return again.map(k => { const [z, x, y] = k.split('/').map(Number); return { z, x, y }; });
}
