const R = 6371008.8, D = Math.PI / 180;
export const M_LAT = R * D;
export const mLon = lat => M_LAT * Math.cos(lat * D);
export function dist(lon1, lat1, lon2, lat2) {
  const k = mLon((lat1 + lat2) / 2);
  return Math.hypot((lon2 - lon1) * k, (lat2 - lat1) * M_LAT);
}
/** Suunta asteina pohjoisesta myötäpäivään. */
export function bearing(lon1, lat1, lon2, lat2) {
  const k = mLon((lat1 + lat2) / 2);
  return (Math.atan2((lon2 - lon1) * k, (lat2 - lat1) * M_LAT) / D + 360) % 360;
}
export const angleDiff = (a, b) => ((b - a + 540) % 360) - 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
