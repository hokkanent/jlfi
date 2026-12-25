// Ilmakuvat WMS-palvelusta omalla välimuistilla: kyydissä haetaan kuvat radan suunnassa ennakkoon.
const WMS = 'https://tiles.kartat.kapsi.fi/ortokuva?service=WMS&version=1.1.1&request=GetMap&layers=ortokuva&styles=&srs=EPSG:3857&width=512&height=512&format=image/jpeg&bbox=';
const HALF = 20037508.342789244, MAX = 260, cache = new Map();
export const PHOTO_ZOOM = 16;

function tile(z, x, y) {
  const k = `${z}/${x}/${y}`; let p = cache.get(k);
  if (p) { cache.delete(k); cache.set(k, p); return p; }
  const s = 2 * HALF / 2 ** z, w = x * s - HALF, n = HALF - y * s;
  p = fetch(WMS + [w, n - s, w + s, n].join(',')).then(r => { if (!r.ok || !/^image/.test(r.headers.get('content-type') || '')) throw new Error('Ilmakuva ' + r.status); return r.arrayBuffer(); });
  p.catch(() => cache.delete(k)); cache.set(k, p);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
  return p;
}
/** MapLibren protokolla photo://z/x/y. Kopio, koska kartta ottaa puskurin omakseen. */
export async function photoProtocol({ url }) { const [z, x, y] = url.slice(8).split('/').map(Number); return { data: (await tile(z, x, y)).slice(0) }; }
export function prefetch(lon, lat) {
  const n = 2 ** PHOTO_ZOOM, fx = (lon + 180) / 360 * n, r = lat * Math.PI / 180, fy = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n;
  // Oma ruutu ja se naapuri kummassakin suunnassa, joka on lähempänä.
  for (const x of new Set([Math.floor(fx), Math.round(fx) - (fx % 1 < .5 ? 1 : 0)])) for (const y of new Set([Math.floor(fy), Math.round(fy) - (fy % 1 < .5 ? 1 : 0)])) tile(PHOTO_ZOOM, x, y).catch(() => {});
}
