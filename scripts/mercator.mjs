/** Web Mercator, koko maailma välillä 0..1 (pituusaste 0 on kohdassa x = 0). */
export const mercY = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / 2 / Math.PI;
export const mercLat = y => Math.atan(Math.exp((.5 - y) * 2 * Math.PI)) * 360 / Math.PI - 90;
