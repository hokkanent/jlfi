// Oikea sää Ilmatieteen laitoksen avoimista havainnoista (CC BY 4.0). Koko Suomen asemat haetaan kerralla,
// joten palvelu ei näe, mitä aluetta katsotaan, ja yksi haku riittää 10 minuutiksi.
import { clamp, dist } from './geo.js';
const API = 'https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::observations::weather::multipointcoverage&bbox=19,59,32,71&timestep=10';
const PARAMS = ['t2m', 'n_man', 'wawa', 'vis', 'ri_10min', 'ws_10min', 'wd_10min', 'snow_aws'];
const STEP = 6e5, REACH = 150e3; // m; kauempana olevaa asemaa ei käytetä
export const CLEAR = { cloud: 0, rain: 0, snow: 0, fog: 0, depth: 0, temp: null, wind: [0, 0], known: false };

const utc = t => new Date(t).toISOString().slice(0, 19) + 'Z';
export async function fetchWeather(now = Date.now()) {
  const end = Math.floor(now / STEP) * STEP, r = await fetch(`${API}&parameters=${PARAMS}&starttime=${utc(end - 2 * STEP)}&endtime=${utc(end)}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('Ilmatieteen laitos ' + r.status); return parseWeather(await r.text());
}
/** Asemat ja kunkin suureen tuorein arvo. Vastauksessa on kaksi rinnakkaista taulukkoa: paikat ja arvot. */
export function parseWeather(xml) {
  const part = tag => (xml.match(new RegExp(`<(?:\\w+:)?${tag}[^>]*>([^<]*)<`)) || [])[1]?.trim().split(/\s+/).map(Number) || [];
  const pos = part('positions'), val = part('doubleOrNilReasonTupleList'), W = PARAMS.length, all = new Map();
  if (!pos.length || val.length !== pos.length / 3 * W) throw new Error('Säähavaintojen muoto on muuttunut');
  for (let i = 0; i < pos.length / 3; i++) {
    const [lat, lon, t] = pos.slice(i * 3, i * 3 + 3), k = lat + ',' + lon; let s = all.get(k); if (!s) all.set(k, s = { lat, lon, at: {} });
    PARAMS.forEach((p, j) => { const v = val[i * W + j]; if (Number.isFinite(v) && !(s.at[p] > t)) { s[p] = v; s.at[p] = t; } });
  }
  return [...all.values()];
}
/** Säähavaintokoodi (WMO 4680) -> sateen laji ja voimakkuus 0–1. */
export function fromCode(c) {
  const heavy = { 42: 1, 62: .6, 63: 1, 65: .6, 66: 1, 72: .6, 73: 1, 75: .6, 76: 1, 82: .6, 83: 1, 84: 1, 86: .6, 87: 1 }[c] || .35;
  if (c === 67 || c === 68) return { rain: .3, snow: .4 };
  if (c >= 50 && c < 60) return { rain: .2 };
  if (c >= 60 && c < 67 || c >= 80 && c < 85) return { rain: heavy };
  if (c >= 70 && c < 80 || c >= 85 && c <= 87) return { snow: heavy };
  return c >= 40 && c < 50 ? { any: heavy } : {}; // sataa, mutta laji ei ole tiedossa
}
/** Sää paikassa: jokainen suure lähimmiltä asemilta, jotka mittaavat sitä. */
export function weatherAt(stations, lon, lat) {
  const near = stations.map(s => [dist(lon, lat, s.lon, s.lat), s]).filter(a => a[0] < REACH).sort((a, b) => a[0] - b[0]);
  const pick = (f, n = 3) => { let sum = 0, w = 0; for (const [d, s] of near) { const v = f(s); if (v === undefined || v === null) continue; const k = 1 / (1 + (d / 8000) ** 2); sum += v * k; w += k; if (!--n) break; } return w ? sum / w : null; };
  if (!near.length) return CLEAR;
  const temp = pick(s => s.t2m), cloud = pick(s => (s.n_man === undefined ? undefined : s.n_man > 8 ? 1 : s.n_man / 8)); // 9 = taivasta ei näy
  // Sumu ja sade ovat paikallisia, joten ne otetaan yhdeltä tai kahdelta lähimmältä asemalta.
  const vis = pick(s => s.vis, 2), code = near.find(a => a[1].wawa !== undefined)?.[1].wawa, mm = pick(s => s.ri_10min, 2), seen = code === undefined ? {} : fromCode(code);
  let rain = seen.rain || 0, snow = seen.snow || 0;
  if (!rain && !snow && (seen.any || mm > .05 && (code === undefined || mm > .3))) { const k = seen.any || clamp(.25 + Math.sqrt(mm) * .3, 0, 1), cold = clamp((1.6 - (temp ?? 5)) / 1.2, 0, 1); rain = k * (1 - cold); snow = k * cold; }
  const wx = pick(s => (s.ws_10min === undefined || s.wd_10min === undefined ? undefined : -Math.sin(s.wd_10min * Math.PI / 180) * s.ws_10min)), wy = pick(s => (s.ws_10min === undefined || s.wd_10min === undefined ? undefined : -Math.cos(s.wd_10min * Math.PI / 180) * s.ws_10min));
  const fog = vis === null ? 0 : clamp(Math.log(5000 / Math.max(vis, 100)) / Math.log(5000 / 300), 0, 1), wet = rain || snow;
  return { cloud: Math.max(cloud ?? 0, wet ? .85 : 0), rain, snow, fog, vis: vis ?? 5e4, depth: Math.max(0, pick(s => (s.snow_aws === undefined ? undefined : Math.max(0, s.snow_aws))) ?? 0), temp, wind: [wx || 0, wy || 0], known: temp !== null || cloud !== null };
}
/** Lumensyvyys (cm) -> peittävyys 0–1: ohut lumi jättää maan osin näkyviin. */
export const snowCover = cm => { const t = clamp((cm - .5) / 9, 0, 1); return Math.sqrt(t); };
/** Lyhyt kuvaus asetuksiin, esimerkiksi "pilvistä, lumisadetta, −3 °C". */
export function describe(w) {
  if (!w?.known) return ''; const out = [w.cloud > .85 ? 'pilvistä' : w.cloud > .4 ? 'puolipilvistä' : 'selkeää'];
  if (w.fog > .6) out.push('sumua'); if (w.rain && w.snow) out.push('räntäsadetta'); else if (w.snow) out.push('lumisadetta'); else if (w.rain) out.push('vesisadetta');
  if (w.temp !== null) out.push(`${String(Math.round(w.temp)).replace('-', '−')} °C`); if (w.depth >= 1) out.push(`lunta ${Math.round(w.depth)} cm`); return out.join(', ');
}
