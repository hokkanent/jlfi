const cls = (...c) => ['in', ['get', 'class'], ['literal', c]];
const z = (...s) => ['interpolate', ['exponential', 1.6], ['zoom'], ...s];
const name = ['coalesce', ['get', 'name:fi'], ['get', 'name']];
export function mapStyle(e) {
  const s = { source: 'omt' }, line = { 'line-cap': 'round', 'line-join': 'round' };
  const road = (id, filter, color, width, minzoom) => ({ id, type: 'line', ...s, 'source-layer': 'transportation', filter: ['all', filter, ['!=', ['get', 'brunnel'], 'tunnel']], minzoom, layout: line, paint: { 'line-color': color, 'line-width': width } });
  const place = (id, c, size, minzoom, maxzoom) => ({
    id, type: 'symbol', ...s, 'source-layer': 'place', filter: cls(...c), minzoom, maxzoom,
    layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'] },
    paint: { 'text-color': e.label, 'text-halo-color': e.halo, 'text-halo-width': 1.4 },
  });
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      dem: { type: 'raster-dem', tiles: ['maasto://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 12 },
      dem2: { type: 'raster-dem', tiles: ['maasto://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 256, maxzoom: 12 },
      rails: { type: 'geojson', tolerance: .6, data: { type: 'FeatureCollection', features: [] } },
      photoBase: { type: 'raster', tiles: ['photo://{z}/{x}/{y}'], tileSize: 512, minzoom: 11, maxzoom: 15, bounds: [19, 59.4, 31.7, 70.2] },
      photo: { type: 'raster', tiles: ['photo://{z}/{x}/{y}'], tileSize: 512, minzoom: 11, maxzoom: 16, bounds: [19, 59.4, 31.7, 70.2] },
      stations: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': e.land } },
      { id: 'town', type: 'fill', ...s, 'source-layer': 'landuse', filter: cls('residential', 'commercial', 'industrial', 'retail', 'railway', 'suburb', 'neighbourhood'), paint: { 'fill-color': e.town } },
      { id: 'farm', type: 'fill', ...s, 'source-layer': 'landcover', filter: cls('farmland', 'sand', 'rock'), paint: { 'fill-color': e.farm } },
      { id: 'grass', type: 'fill', ...s, 'source-layer': 'landcover', filter: cls('grass', 'wetland'), paint: { 'fill-color': e.grass } },
      { id: 'wood', type: 'fill', ...s, 'source-layer': 'landcover', filter: cls('wood'), paint: { 'fill-color': e.wood } },
      { id: 'river', type: 'line', ...s, 'source-layer': 'waterway', filter: ['!=', ['get', 'brunnel'], 'tunnel'], layout: line, paint: { 'line-color': e.water, 'line-width': z(8, .4, 14, 2, 18, 12) } },
      { id: 'water', type: 'fill', ...s, 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': e.water } },
      { id: 'hill', type: 'hillshade', source: 'dem2', minzoom: 9, paint: { 'hillshade-exaggeration': .22, 'hillshade-shadow-color': e.casing, 'hillshade-highlight-color': e.land } },
      { id: 'border', type: 'line', ...s, 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': e.rail, 'line-width': 1, 'line-dasharray': [4, 3] } },
      road('path', cls('path', 'track'), e.casing, z(14, .5, 18, 3), 14),
      road('minor', cls('minor', 'service'), e.road, z(12, .3, 14, 1.4, 18, 14), 12),
      road('casing', cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary'), e.casing, z(8, .8, 13, 3.6, 18, 26), 9),
      road('mid', cls('primary', 'secondary', 'tertiary'), e.road, z(8, .3, 13, 2.4, 18, 22), 8),
      road('major', cls('motorway', 'trunk'), e.major, z(6, .5, 13, 3, 18, 24), 6),
      // Piirretty maa jää alle: jos ilmakuva puuttuu, kartta näkyy silti.
      // Karkea kuva tarkan alla: muutama ruutu riittää, eikä maisemaan jää aukkoja, kun tarkka kuva on vielä matkalla.
      { id: 'photo-base', type: 'raster', source: 'photoBase', minzoom: 14, paint: { 'raster-fade-duration': 0 } },
      { id: 'photo', type: 'raster', source: 'photo', minzoom: 11.5, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 13, 1], 'raster-fade-duration': 200 } },
      { id: 'snow', type: 'background', minzoom: 11.5, layout: { visibility: 'none' }, paint: { 'background-color': e.land, 'background-opacity': 0 } }, // lumi ilmakuvan päällä, radan alla
      { id: 'railbed', type: 'line', ...s, 'source-layer': 'transportation', filter: ['all', cls('rail'), ['!=', ['get', 'brunnel'], 'tunnel']], minzoom: 13, paint: { 'line-color': e.casing, 'line-width': z(13, 1, 16, 3, 18, 11), 'line-opacity': .7 } },
      { id: 'rail', type: 'line', ...s, 'source-layer': 'transportation', filter: cls('rail'), minzoom: 13, paint: { 'line-color': e.rail, 'line-width': z(13, 1.3, 18, 2.2), 'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], .3, .9] } },
      { id: 'net', type: 'line', source: 'rails', maxzoom: 13, paint: { 'line-color': e.rail, 'line-width': z(4, .8, 9, 1.5, 13, 1.6), 'line-opacity': .85 } },
      { id: 'building', type: 'fill-extrusion', ...s, 'source-layer': 'building', filter: ['!=', ['get', 'hide_3d'], true], minzoom: 13.5, paint: { 'fill-extrusion-color': e.building, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-vertical-gradient': true } },
      // Lumi katoilla: ohut kerros talon päällä, näkyvissä vain kun lunta on.
      { id: 'roof', type: 'fill-extrusion', ...s, 'source-layer': 'building', filter: ['!=', ['get', 'hide_3d'], true], minzoom: 14.5, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': e.land, 'fill-extrusion-base': ['coalesce', ['get', 'render_height'], 5], 'fill-extrusion-height': ['+', ['coalesce', ['get', 'render_height'], 5], .4], 'fill-extrusion-vertical-gradient': false } },
      { id: 'station-dot', type: 'circle', source: 'stations', minzoom: 7.5, maxzoom: 15, paint: { 'circle-radius': z(8, 2, 14, 6), 'circle-color': e.halo, 'circle-stroke-color': e.label, 'circle-stroke-width': z(8, 1, 14, 2.5), 'circle-pitch-alignment': 'map' } },
      // Kolmiulotteinen kerros lisätään tähän väliin (LABELS), jotta nimet jäävät radan ja junien päälle.
      place('village', ['town', 'village', 'suburb'], z(9, 11, 14, 15), 9, 15),
      place('city', ['city'], z(4, 11, 10, 20), 4, 13),
      { id: 'station', type: 'symbol', source: 'stations', minzoom: 9.5, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': z(9, 11, 15, 15), 'text-variable-anchor': ['bottom', 'top', 'left', 'right'], 'text-radial-offset': .8, 'text-max-width': 9 }, paint: { 'text-color': e.label, 'text-halo-color': e.halo, 'text-halo-width': 1.6 } },
      { id: 'trains', type: 'custom', renderingMode: '3d' },
    ].filter(l => l.type !== 'custom'),
  };
}
/** Ensimmäinen nimikerros. */
export const LABELS = 'village';
const PAINT = {
  land: ['background-color', 'land'], town: ['fill-color', 'town'], farm: ['fill-color', 'farm'], grass: ['fill-color', 'grass'], wood: ['fill-color', 'wood'],
  river: ['line-color', 'water'], water: ['fill-color', 'water'], border: ['line-color', 'rail'], path: ['line-color', 'casing'], minor: ['line-color', 'road'],
  casing: ['line-color', 'casing'], mid: ['line-color', 'road'], major: ['line-color', 'major'], railbed: ['line-color', 'casing'], rail: ['line-color', 'rail'], net: ['line-color', 'rail'],
  hill: ['hillshade-shadow-color', 'casing', 'hillshade-highlight-color', 'land'],
  village: ['text-color', 'label', 'text-halo-color', 'halo'], city: ['text-color', 'label', 'text-halo-color', 'halo'],
  station: ['text-color', 'label', 'text-halo-color', 'halo'], 'station-dot': ['circle-color', 'halo', 'circle-stroke-color', 'label'],
};
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const soft = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .3 + 255 * .7).toString(16).padStart(2, '0')).join('');
export function applyEnvironment(map, e, photo) {
  // Ilmakuvan päällä talot ovat neutraalin vaaleita, jotta ne eivät erotu lelumaisina.
  if (photo) e = { ...e, building: mix(e.building, '#c9c7c2', .55 * (1 - Math.max(0, (e.lamp - .3) / .7))) };
  for (const [id, p] of Object.entries(PAINT)) for (let i = 0; i < p.length; i += 2) map.setPaintProperty(id, p[i], e[p[i + 1]]);
  // Yöllä osa taloista hehkuu lämpimänä.
  const warm = `#${[0xd8, 0xa0, 0x58].map((w, i) => Math.round(parseInt(e.building.slice(1 + i * 2, 3 + i * 2), 16) * (1 - .55 * e.lamp) + w * .55 * e.lamp).toString(16).padStart(2, '0')).join('')}`;
  map.setPaintProperty('building', 'fill-extrusion-color', e.lamp > .6 ? ['case', ['==', ['%', ['to-number', ['coalesce', ['get', 'render_height'], 0]], 3], 0], warm, e.building] : e.building);
  // Kesäpäivän ilmakuva sovitetaan auringon korkeuteen.
  const dark = Math.max(0, (e.lamp - .3) / .7), s = e.snow || 0; // lumi nostaa kuvan tummat sävyt ja haalistaa vihreän
  for (const id of ['photo-base', 'photo']) { map.setPaintProperty(id, 'raster-brightness-max', 1 - .68 * dark); map.setPaintProperty(id, 'raster-brightness-min', s * (.35 - .2 * dark)); map.setPaintProperty(id, 'raster-saturation', (.02 - .45 * dark) * (1 - s) - .88 * s); map.setPaintProperty(id, 'raster-contrast', .06 * (1 - dark)); }
  const cover = photo && s > .02; map.setLayoutProperty('snow', 'visibility', cover ? 'visible' : 'none');
  if (cover) { map.setPaintProperty('snow', 'background-color', e.snowTone); map.setPaintProperty('snow', 'background-opacity', .72 * s); }
  if (s > .02) map.setPaintProperty('roof', 'fill-extrusion-color', e.snowTone);
  map.setLight({ anchor: 'map', position: e.lamp > .9 && e.moon?.alt > 1 ? [1.5, e.moon.az, Math.max(15, Math.min(80, 90 - e.moon.alt))] : [1.5, e.az, Math.max(15, Math.min(80, 90 - e.alt))], color: e.lamp > .9 ? '#a9bfe6' : mix(soft(e.sun), '#ffffff', .75 * s), intensity: e.lamp > .9 ? .25 : .45 - .25 * s });
  map.setSky({ 'sky-color': e.sky, 'horizon-color': e.horizon, 'fog-color': e.fog, 'sky-horizon-blend': .7, 'horizon-fog-blend': .6, 'fog-ground-blend': .55, 'atmosphere-blend': 0 });
}
