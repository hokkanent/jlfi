// Maaston korkeusruudut. Muisti on yhteinen maastolle ja rinnevarjoille, ja kyydissä seuraavat ruudut haetaan ennakkoon,
// jottei maa hypähdä karkeasta korkeudesta tarkkaan junan edessä.
const URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', MAX = 40; // ruutua muistissa
export const DEM_ZOOM = 12;
const tiles = new Map(); // z/x/y -> lupaus
function tile(k) {
  let p = tiles.get(k); if (p) { tiles.delete(k); tiles.set(k, p); return p; }
  p = fetch(`${URL}${k}.png`, { signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error('Korkeusruutu ' + r.status); return r.arrayBuffer(); });
  p.catch(() => tiles.delete(k)); tiles.set(k, p);
  if (tiles.size > MAX) tiles.delete(tiles.keys().next().value);
  return p;
}
/** MapLibren protokolla maasto://z/x/y */
export const heightProtocol = async ({ url }) => ({ data: (await tile(url.slice(9))).slice(0) }); // kopio, koska kartta ottaa puskurin omakseen
/** Hae pisteiden korkeusruudut valmiiksi. */
export function prefetchHeights(points) {
  const n = 2 ** DEM_ZOOM;
  for (const [lon, lat] of points) tile(`${DEM_ZOOM}/${Math.floor((lon + 180) / 360 * n)}/${Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)}`).catch(() => {});
}
