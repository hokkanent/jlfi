// Tekee tiedoston public/data/stars.bin: kirkkaimmat tähdet (magnitudi enintään 5) d3-celestialin tähtiluettelosta.
// Tähti vie 6 tavua: rektaskensio (u16), deklinaatio (i16), kirkkaus (u8) ja väri (u8). Lue src/sky.js:n decodeStars.
import fs from 'node:fs';
const SRC = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/7e720a3de062059d4c5400a379146a601d9010e0/data/stars.6.json';
const MAG = 5, YEARS = 27, D = Math.PI / 180; // luettelo on vuodelta 2000; maan akselin huojunta siirtää paikkoja noin 0,4 astetta
const r = await fetch(SRC); if (!r.ok) throw new Error('Tähdet ' + r.status);
const stars = (await r.json()).features.map(f => ({ ra: f.geometry.coordinates[0], dec: f.geometry.coordinates[1], mag: f.properties.mag, bv: parseFloat(f.properties.bv) || 0 }))
  .filter(s => s.mag <= MAG && s.dec > -32).sort((a, b) => a.mag - b.mag); // eteläisimmät eivät nouse Suomessa koskaan
const out = Buffer.alloc(stars.length * 6);
stars.forEach((s, i) => {
  const ra = s.ra + YEARS * (3.075 + 1.336 * Math.sin(s.ra * D) * Math.tan(s.dec * D)) * 15 / 3600, dec = s.dec + YEARS * 20.04 * Math.cos(s.ra * D) / 3600;
  out.writeUInt16LE(Math.round(((ra + 360) % 360) / 360 * 65536) % 65536, i * 6); out.writeInt16LE(Math.round(dec / 90 * 32767), i * 6 + 2);
  out[i * 6 + 4] = Math.round((s.mag + 2) * 30); out[i * 6 + 5] = Math.round(Math.min(2, Math.max(-.4, s.bv)) * 100 + 40);
});
fs.writeFileSync('public/data/stars.bin', out); console.log(stars.length, 'tähteä,', out.length, 'tavua');
