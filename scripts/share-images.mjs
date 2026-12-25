// Piirtää jokaiselle matkustajajunalle jakokuvan <numero>.jpg: numero, reitti kartalla ja junan malli.
// Vain muuttuneet piirretään. index.json muistaa, millä tiedoilla kuva on tehty ja milloin juna viimeksi oli aikataulussa.
// Käyttö: node scripts/share-images.mjs <kansio>
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { RailGraph } from '../src/railgraph.js';
import { decodeRails } from '../src/railcodec.js';
import { get, day, timetable } from './timetable.mjs';
import { mercY, mercLat } from './mercator.mjs';

const VERSION = 1, KEEP_DAYS = 30; // VERSION kasvaa, kun kuvan ulkoasu muuttuu: silloin kaikki piirretään uudelleen
const out = process.argv[2]; if (!out) throw new Error('Anna kansio');
const root = new URL('..', import.meta.url).pathname, A = root + 'scripts/jakokuva/';
process.env.FONTCONFIG_FILE = A + 'fonts.conf'; // asetettava ennen sharpin latausta
const sharp = (await import('sharp')).default;

// ---------- reitti rataverkkoa pitkin ----------
const graph = new RailGraph(decodeRails(new Uint8Array(fs.readFileSync(root + 'public/data/rails.bin'))));
class Heap {
  a = [];
  push(c, v) { const a = this.a; let i = a.push([c, v]) - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; for (let i = 0; ;) { let m = i, x = 2 * i + 1; if (x < a.length && a[x][0] < a[m][0]) m = x; if (++x < a.length && a[x][0] < a[m][0]) m = x; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return t; }
}
function snap(s) { const n = graph.nearest(s.lon, s.lat, 900)[0]; if (!n) return null; const e = graph.edges[n.e]; return n.s < e.len / 2 ? e.a : e.b; }
function path(a, b) {
  const D = new Map([[a, 0]]), P = new Map(), h = new Heap(), done = new Set(); h.push(0, a);
  while (h.a.length) {
    const [c, n] = h.pop(); if (done.has(n)) continue; done.add(n); if (n === b) break; if (c > 150e3) return null;
    for (const k of graph.nodes[n]) { const e = graph.edges[k >> 1], m = k & 1 ? e.a : e.b, d = c + e.len; if (d < (D.get(m) ?? Infinity)) { D.set(m, d); P.set(m, k); h.push(d, m); } }
  }
  if (!D.has(b)) return null; const r = [];
  for (let n = b; n !== a;) { const k = P.get(n), e = graph.edges[k >> 1]; r.unshift(k & 1 ? [...e.pts].reverse() : e.pts); n = k & 1 ? e.b : e.a; }
  return r.flat();
}
const legs = new Map();
function route(stops) {
  return stops.slice(1).flatMap((q, i) => {
    const p = stops[i], k = [p.lon, p.lat, q.lon, q.lat].join(); if (!legs.has(k)) { const a = snap(p), b = snap(q); legs.set(k, (a !== null && b !== null && a !== b && path(a, b)) || [[p.lon, p.lat], [q.lon, q.lat]]); }
    return legs.get(k);
  });
}

// ---------- junan malli ----------
const EMU = ['Sm2', 'Sm3', 'Sm4', 'Sm5', 'Sm6', 'Sm7', 'Dm12'];
function spriteOf(t, comp) {
  const s = comp?.journeySections[0]; if (!s?.locomotives.length) return null;
  const locos = s.locomotives.map(l => l.locomotiveType === 'Sm1' ? 'Sm2' : l.locomotiveType), emu = locos.find(l => EMU.includes(l)); if (emu) return emu.toLowerCase();
  const wagons = [...s.wagons].sort((a, b) => a.location - b.location), types = wagons.map(w => w.wagonType || ''), k = /^Sr[123]$/.test(locos[0]) ? locos[0].toLowerCase() : 'diesel';
  if (t.type === 'PYO') return 'yo-' + k;
  if (/^Edo/.test(types[0]) && wagons[0].location < Math.min(...s.locomotives.map(l => l.location))) return 'ohjausvaunu';
  return (types.some(x => /^(Ed|ERd|CEd)/.test(x)) ? 'ic2-' : 'ic1-') + k;
}
const guess = t => ({ S: 'sm3', HDM: 'dm12', PYO: 'yo-sr2', IC: 'ic2-sr2', H: 'ic1-sr1', MV: 'sm3' }[t.type] || ('DRTZGOH'.includes(t.line || '-') ? 'sm4' : 'sm5'));

// ---------- kuva ----------
const W = 1200, H = 630, meta = JSON.parse(fs.readFileSync(A + 'kartat.json')), bases = {}, sprites = {};
for (const n in meta) bases[n] = await sharp(A + n + '.webp', { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const sprite = async n => (sprites[n] ||= await sharp(A + n + '.webp').png().toBuffer());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Ilman fonttia tekstit piirtyisivät tyhjinä laatikkoina, joten se tarkistetaan ennen kuin mitään kirjoitetaan.
{
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="120"><text x="10" y="90" font-family="Barlow" font-size="92" font-weight="700">Jyväskylä</text></svg>`, { info } = await sharp(Buffer.from(svg)).trim().toBuffer({ resolveWithObject: true });
  if (Math.abs(info.width - 402) > 12) throw new Error(`Barlow-fontti ei lataudu (leveys ${info.width})`);
}
/** Karttarajaus, jossa reitti täyttää kuvan oikean puolen. */
function view(line) {
  const xs = line.map(p => p[0] / 360), ys = line.map(p => mercY(p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const fit = Math.min(320 / (x1 - x0 || 1e-9), 470 / (y1 - y0 || 1e-9));
  for (const n of ['metro', 'etela', 'suomi']) {
    const m = meta[n], S = 512 * 2 ** m.z, s = Math.min(fit, S * 1.7), k = S / s, w = W * k, h = H * k;
    const left = (x0 + x1) / 2 * S - 860 * k - m.x, top = (y0 + y1) / 2 * S - 310 * k - m.y;
    // Vasen laita jää tekstin taustan alle, joten kartta saa loppua siellä kesken.
    if (n === 'suomi' || (left + 480 * k >= 0 && top >= 0 && left + w <= m.w && top + h <= m.h && k < 3)) return { n, s, k, left, top, w, h, at: ([lon, lat]) => [(lon / 360 * S - m.x - left) / k, (mercY(lat) * S - m.y - top) / k] };
  }
}
async function background(v) {
  const { data, info } = bases[v.n], x = Math.round(v.left), y = Math.round(v.top), w = Math.round(v.w), h = Math.round(v.h);
  const l = Math.max(0, x), t = Math.max(0, y), r = Math.min(info.width, x + w), b = Math.min(info.height, y + h);
  const cut = await sharp(data, { raw: info }).extract({ left: l, top: t, width: r - l, height: b - t }).extend({ left: l - x, top: t - y, right: x + w - r, bottom: y + h - b, background: '#10201c' }).raw().toBuffer({ resolveWithObject: true });
  return sharp(cut.data, { raw: cut.info }).resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
}
/** Päätepisteen nimi: poispäin reitistä, ei junan eikä otsikon päälle. */
function dot(p, text, other) {
  const w = text.length * 15.5 + 34, west = p[0] < other[0], right = p[0] + w <= W - 12, left = p[0] - w > (p[1] > 400 ? 685 : 565);
  const side = west ? (left ? -1 : p[1] > 400 && right ? 1 : 0) : right ? 1 : left ? -1 : 0;
  const x = side * 26, y = side ? 11 : p[1] > other[1] && p[1] < H - 70 ? 50 : -28, a = ['end', 'middle', 'start'][side + 1];
  return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="12" fill="#f1f5f0" stroke="#10201c" stroke-width="5"/><text x="${(p[0] + x).toFixed(1)}" y="${(p[1] + y).toFixed(1)}" text-anchor="${a}" font-size="32" font-weight="600" fill="#f1f5f0" stroke="#10201c" stroke-width="7" paint-order="stroke">${esc(text)}</text>`;
}
async function draw(t, stops, sp, file) {
  const line = route(stops), v = view(line), pts = []; for (const p of line.map(v.at)) { const l = pts[pts.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) pts.push(p); }
  const a = v.at([stops[0].lon, stops[0].lat]), b = v.at([stops[stops.length - 1].lon, stops[stops.length - 1].lat]), d = 'M' + pts.map(p => p.map(x => x.toFixed(1)).join(' ')).join('L');
  const bw = t.label.length * 33 + 52, fs1 = Math.min(92, 874 / Math.max(t.from.length + 1, t.to.length)), [bg, fg] = t.cat === 'Commuter' ? ['#a566c4', '#fff'] : ['#00a651', '#04150c'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Barlow"><defs><linearGradient id="g"><stop offset="0" stop-color="#10201c"/><stop offset=".42" stop-color="#10201c" stop-opacity=".96"/><stop offset=".64" stop-color="#10201c" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>
<path d="${d}" fill="none" stroke="#10201c" stroke-width="18" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4fd48b" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>${dot(a, t.from, b)}${dot(b, t.to, a)}
<rect x="60" y="56" width="${bw}" height="88" rx="16" fill="${bg}"/><text x="${60 + bw / 2}" y="122" text-anchor="middle" font-size="64" font-weight="700" fill="${fg}">${esc(t.label)}</text><text x="${84 + bw}" y="114" font-size="40" font-weight="600" fill="#a9bab2">Raidelintu</text>
<text x="58" y="250" font-size="${fs1}" font-weight="700" fill="#f1f5f0">${esc(t.from)}–</text><text x="58" y="${250 + fs1}" font-size="${fs1}" font-weight="700" fill="#f1f5f0">${esc(t.to)}</text>
<text x="1184" y="616" text-anchor="end" font-size="17" font-weight="500" fill="#a9bab2">© OpenStreetMap, OpenMapTiles</text></svg>`;
  const { data, info } = await background(v);
  await sharp(data, { raw: info }).composite([{ input: Buffer.from(svg) }, { input: await sprite(sp), left: 0, top: 436 }]).jpeg({ quality: 82, mozjpeg: true }).toFile(file);
}

// ---------- vain muuttuneet ----------
const { stations, trains } = await timetable(), today = day(0), index = out + '/index.json';
const old = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index)) : {}, next = {}, todo = [];
let comps = new Map(); try { comps = new Map((await get('/compositions/' + today)).map(c => [c.trainNumber, c])); } catch (e) { console.warn('Kokoonpanoja ei saatu:', e.message); }
fs.mkdirSync(out, { recursive: true });
for (const [num, t] of trains) {
  const stops = t.codes.map(c => stations.get(c)).filter(Boolean); if (stops.length < 2) continue;
  const sp = spriteOf(t, comps.get(num)) || old[num]?.malli || guess(t), key = createHash('sha256').update(JSON.stringify([VERSION, t.label, t.cat, t.from, t.to, t.codes, sp])).digest('hex').slice(0, 16);
  next[num] = { key, malli: sp, nahty: today }; if (old[num]?.key !== key || !fs.existsSync(`${out}/${num}.jpg`)) todo.push([num, t, stops, sp]);
}
const total = todo.length; let failed = 0;
await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = todo.pop());) try { await draw(x[1], x[2], x[3], `${out}/${x[0]}.jpg`); } catch (e) { failed++; delete next[x[0]]; console.warn(x[0], e.message); } }));
// Aikataulusta poistuneen junan kuva säilyy kuukauden, koska vanhoja linkkejä voi vielä olla viesteissä.
const limit = day(-KEEP_DAYS); for (const n in old) if (!next[n] && !trains.has(+n) && old[n].nahty >= limit) next[n] = old[n];
let removed = 0; for (const f of fs.readdirSync(out)) if (/^\d+\.jpg$/.test(f) && !next[f.slice(0, -4)]) { fs.unlinkSync(`${out}/${f}`); removed++; }
fs.writeFileSync(index, JSON.stringify(next) + '\n');
console.log(`${Object.keys(next).length} kuvaa, piirretty ${total - failed}, epäonnistui ${failed}, poistettu ${removed}`);
if (failed > total / 10 && failed > 5) process.exit(1);
