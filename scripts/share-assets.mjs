// Tekee jakokuvien pohjakartat ja junamallit kansioon scripts/jakokuva. Ajetaan käsin vain, kun mallit tai kartan tyyli muuttuvat.
// Käyttö: npx vite --port 5199 & node scripts/share-assets.mjs [junat|kartat] ; CHROME = selaimen polku
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mercY, mercLat } from './mercator.mjs';
const what = process.argv[2] || '', OUT = new URL('./jakokuva/', import.meta.url).pathname, URL0 = process.env.URL || 'http://127.0.0.1:5199/', px = process.env.HTTPS_PROXY;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', proxy: px ? { server: px, bypass: '127.0.0.1' } : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
if (what !== 'kartat') {
  const p = await b.newPage({ viewport: { width: 1300, height: 520 } }); await p.goto(URL0 + 'scripts/jakokuva/juna.html'); await p.waitForFunction('window.done');
  for (const n of await p.evaluate('sets')) {
    await p.evaluate(x => window.draw(x), n);
    await sharp(await p.screenshot({ omitBackground: true })).extract({ left: 60, top: 150, width: 860, height: 220 }).resize({ width: 680 }).webp({ quality: 92, alphaQuality: 95 }).toFile(`${OUT}${n}.webp`);
  }
}
// zoom, keskipisteen pituusaste, yläreunan leveysaste, leveys, korkeus, montako kuvaa päällekkäin
const MAPS = { suomi: [7, 24.6, 70.9, 4000, 1900, 3], etela: [8, 25.7, 64.1, 3900, 1700, 2], metro: [9, 24.9, 61.35, 3000, 2100, 1] };
if (what !== 'junat') {
  const meta = {};
  for (const [name, [z, lon, top, w, h, n]] of Object.entries(MAPS)) {
    const S = 512 * 2 ** z, c = await b.newContext({ viewport: { width: w, height: h } });
    await c.addInitScript(() => localStorage.setItem('raidelintu', JSON.stringify({ light: 'yo', photo: false, terrain: false, buildings: false, trees: false })));
    const p = await c.newPage(); await p.goto(URL0 + '?debug'); await p.waitForFunction(() => window.raidelintu?.map.loaded(), null, { timeout: 60000 });
    await p.addStyleTag({ content: '#labels,#top,#tools,#sheet,#toast,.maplibregl-ctrl-attrib{display:none!important}' });
    const parts = [];
    for (let i = 0; i < n; i++) {
      await p.evaluate(async ([z, center]) => {
        const m = raidelintu.map; m.setMaxBounds(null); m.setMinZoom(0);
        for (const l of m.getStyle().layers) if (l.type === 'symbol' || /station|rail|hill|build|path|minor|casing/.test(l.id)) m.setLayoutProperty(l.id, 'visibility', 'none');
        const idle = new Promise(r => m.once('idle', r)); m.jumpTo({ center, zoom: z, pitch: 0, bearing: 0 }); m.triggerRepaint(); await idle;
      }, [z, [lon, mercLat(mercY(top) + (h / 2 + i * h) / S)]]);
      parts.push({ input: await p.screenshot({ timeout: 90000 }), left: 0, top: i * h });
    }
    await sharp({ create: { width: w, height: h * n, channels: 3, background: '#000' } }).composite(parts).webp({ quality: 86 }).toFile(`${OUT}${name}.webp`);
    meta[name] = { z, x: lon / 360 * S - w / 2, y: mercY(top) * S, w, h: h * n }; await c.close(); console.log(name);
  }
  fs.writeFileSync(OUT + 'kartat.json', JSON.stringify(meta, null, 1) + '\n');
}
await b.close();
