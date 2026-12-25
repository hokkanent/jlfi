// Tekee jokaiselle matkustajajunalle sivun juna/<numero>/, jotta jaetun linkin esikatselu kertoo junan ja reitin.
// Osoitteen #-osa ei lähde palvelimelle, joten otsikon pitää olla sivulla valmiina. Sivu ohjaa heti kartalle.
// Käyttö: node scripts/train-pages.mjs [kansio], oletuksena dist
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { destination, cleanName } from '../src/data.js';
import { shareText, isPassenger } from '../src/share.js';

const out = process.argv[2] || 'dist', SITE = 'https://hokkanent.github.io/raidelintu/', DAYS = 7;
const get = async path => {
  for (let i = 1; ; i++) try {
    const r = await fetch('https://rata.digitraffic.fi/api/v1' + path, { headers: { 'Digitraffic-User': 'Raidelintu/0.1' } });
    if (!r.ok) throw new Error(`Digitraffic ${r.status} ${path}`); return await r.json();
  } catch (e) { if (i === 3) throw e; await new Promise(f => setTimeout(f, i * 3000)); }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SCRIPT = `var m=location.pathname.match(/^(.*\\/)juna\\/(\\d{1,6})(?:\\/(?:index\\.html)?)?$/);if(m)location.replace(m[1]+'#juna='+m[2]+(/^#\\d{4}-\\d\\d-\\d\\d$/.test(location.hash)?'/'+location.hash.slice(1):''))`;
const CSP = `default-src 'none'; script-src 'sha256-${createHash('sha256').update(SCRIPT).digest('base64')}'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'`;
const page = (title, meta, body) => `<!doctype html>
<html lang="fi">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${meta}<script>${SCRIPT}</script>
<style>body{margin:0;padding:32px 20px;background:#10201c;color:#f1f5f0;font:500 18px/1.4 system-ui,sans-serif}a{color:#4fd48b}</style>
</head>
<body>
${body}
</body>
</html>
`;
const trainPage = (num, title) => page(esc(title), `<meta name="description" content="Suomen junat reaaliajassa 3D-kartalla">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Raidelintu">
<meta property="og:locale" content="fi_FI">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="Suomen junat reaaliajassa 3D-kartalla">
<meta property="og:url" content="${SITE}juna/${num}/">
<meta property="og:image" content="${SITE}og.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
`, `<p>${esc(title)}</p>\n<p><a href="../../#juna=${num}">Avaa kartta</a></p>`);

const names = new Map((await get('/metadata/stations')).map(s => [s.stationShortCode, cleanName(s.stationName)])), titles = new Map();
const day = i => new Date(Date.now() + i * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Helsinki' });
// Sama numero voi eri päivinä kulkea eri reittiä: lähin päivä käsitellään viimeisenä, ja se jää voimaan.
for (let i = DAYS; i >= 0; i--) for (const t of await get('/trains/' + day(i))) {
  const rows = t.timeTableRows.map(r => ({ code: r.stationShortCode })), num = t.trainNumber;
  if (!isPassenger({ cat: t.trainCategory }) || !rows.length || !Number.isInteger(num)) continue;
  titles.set(num, shareText({ type: t.trainType, line: t.commuterLineID, num }, [rows[0].code, destination(rows)].map(c => names.get(c) || c)));
}
if (titles.size < 300) throw new Error(`Vain ${titles.size} junaa, sivuja ei kirjoiteta`);
for (const [num, title] of titles) { fs.mkdirSync(`${out}/juna/${num}`, { recursive: true }); fs.writeFileSync(`${out}/juna/${num}/index.html`, trainPage(num, title)); }
// Tuntematon junanumero ohjautuu kartalle myös ilman omaa sivua.
fs.writeFileSync(`${out}/404.html`, page('Raidelintu', '', `<p>Sivua ei löytynyt.</p>\n<p><a href="${SITE}">Avaa kartta</a></p>`));
console.log(titles.size, 'junan sivut');
