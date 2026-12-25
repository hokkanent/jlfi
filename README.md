# JLFI – Suomen junat 3D-kartalla

`npm install`, `npm run dev`, `npm test`, `npm run build` (tulos kansioon `dist/`, toimii missä tahansa staattisessa palvelussa, myös alikansiossa).

- `src/motion.js` sovittaa GPS-havainnot rataverkolle ja laskee liikkeen havaintojen väliin (näyttöviive noin 6–25 s).
- `src/models.js` piirtää junamallit, `src/scene.js` radan, ajolangat ja puut, `src/env.js` valon auringon korkeudesta.
- `node scripts/build-rails.mjs` hakee rataverkon uudelleen tiedostoon `public/data/rails.bin`.

Lähteet: Fintraffic / Digitraffic CC BY 4.0, Väylävirasto CC BY 4.0, OpenFreeMap, OpenMapTiles, OpenStreetMap (ODbL), Terrain Tiles, Maanmittauslaitoksen ortoilmakuvat CC BY 4.0 Kapsin karttapalvelusta.
