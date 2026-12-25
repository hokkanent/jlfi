// Tekee jokaiselle matkustajajunalle sivun juna/<numero>/, jotta jaetun linkin esikatselu kertoo junan ja reitin.
// Osoitteen #-osa ei lähde palvelimelle, joten otsikon pitää olla sivulla valmiina. Sivu ohjaa heti kartalle.
// Kuvat tekee scripts/share-images.mjs haaraan jakokuvat. Jos junalla ei ole vielä kuvaa, käytetään yhteistä og.jpg:tä.
// Käyttö: node scripts/train-pages.mjs [kansio, oletuksena dist] [jakokuvien kansio, muuten luettelo haetaan verkosta]
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { timetable } from './timetable.mjs';

const out = process.argv[2] || 'dist', SITE = 'https://hokkanent.github.io/raidelintu/', IMAGES = 'https://raw.githubusercontent.com/hokkanent/raidelintu/jakokuvat/';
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
const trainPage = (num, title, image) => page(esc(title), `<meta name="description" content="Suomen junat reaaliajassa 3D-kartalla">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Raidelintu">
<meta property="og:locale" content="fi_FI">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="Suomen junat reaaliajassa 3D-kartalla">
<meta property="og:url" content="${SITE}juna/${num}/">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image">
`, `<p>${esc(title)}</p>\n<p><a href="../../#juna=${num}">Avaa kartta</a></p>`);

let images = {};
try {
  if (process.argv[3]) images = JSON.parse(fs.readFileSync(process.argv[3] + '/index.json'));
  else { const r = await fetch(IMAGES + 'index.json'); if (!r.ok) throw new Error(r.status); images = await r.json(); }
} catch (e) { console.warn('Jakokuvien luetteloa ei saatu, käytetään yhteistä kuvaa:', e.message); }
const { trains } = await timetable();
for (const [num, t] of trains) { fs.mkdirSync(`${out}/juna/${num}`, { recursive: true }); fs.writeFileSync(`${out}/juna/${num}/index.html`, trainPage(num, t.title, images[num] ? `${IMAGES}${num}.jpg` : SITE + 'og.jpg')); }
// Tuntematon junanumero ohjautuu kartalle myös ilman omaa sivua.
fs.writeFileSync(`${out}/404.html`, page('Raidelintu', '', `<p>Sivua ei löytynyt.</p>\n<p><a href="${SITE}">Avaa kartta</a></p>`));
console.log(trains.size, 'junan sivut');
