# Raidelintu – Suomen junat reaaliajassa 3D-kartalla

[![Raidelintu: Suomen junat reaaliajassa 3D-kartalla](public/og.jpg)](https://hokkanent.github.io/raidelintu/)

**Kokeile: https://hokkanent.github.io/raidelintu/**

Nouse junan kyytiin: seuraa mitä tahansa Suomen junaa ulkoa, ohjaamosta tai vaunusta.

*Raidelintu is a live 3D map of trains in Finland. Pick a train and ride along from outside, in the cab or by the window, under the real sky and weather. Built with MapLibre GL JS, three.js and open data.*

> **Tämä on kokeellinen projekti.** Kartta voi muuttua, toimia väärin tai olla poissa käytöstä ilman ennakkoilmoitusta. Tarkista matkasi aikataulut aina junayhtiöltä.

Raidelintu näyttää Suomen rautateillä juuri nyt liikkuvat junat kolmiulotteisella kartalla. Voit katsoa koko maata kerralla, lähentää yhteen junaan ja nousta sen kyytiin. Nimi tulee siitä, että raiteita katsotaan lintuperspektiivistä. Inspiraationa sovelluksen tekemiseen on ollut Alankomaiden joukkoliikennekartta [OVNL](https://ovnl.matttimmermans.com).

## Mitä kartalla voi tehdä

**Junat ja asemat**

- **Seuraa junia.** Kauko-, lähi- ja tavarajunat sekä vaihtotyöt näkyvät sitä mukaa kuin niistä saadaan sijainti. Vihreä on kaukojuna, violetti lähijuna ja harmaa muu juna. Keltainen reunus kertoo vähintään viiden minuutin myöhästymisestä.
- **Katso junan tiedot.** Reitti, pysähdykset, raiteet, nopeus, myöhästyminen ja kokoonpano.
- **Katso aseman lähdöt.** Napauta asemaa tai hae se nimellä.
- **Jaa juna.** Kyydissä jaa-painike lähettää linkin juuri tämän päivän junaan. Matkustajajunan linkin esikatselussa näkyvät junan numero, reitti ja oma kuva.

**Kyydissä**

- **Ulkoa:** vetäminen kiertää kameraa junan ympäri, ja nipistys tai hiiren rulla muuttaa etäisyyttä.
- **Ohjaamo:** näet radan kuljettajan paikalta. Omilla painikkeillaan toimivat tuulilasin pyyhkijät ja äänitorvi, joka soi niin kauan kuin painiketta pitää pohjassa. Sateella ja lumisateella lasiin kertyy pisaroita, jotka pyyhkijät pyyhkivät pois. Puhelimen äänetön tila voi mykistää torven.
- **Vaunu:** istut ikkunapaikalla ja katsot sivulle.
- **Katseen kääntäminen.** Ohjaamossa ja vaunussa katse kääntyy vetämällä. Puhelimella sen voi kytkeä seuraamaan myös laitteen kallistusta.

![Sama kyyti kolmesta näkymästä puhelimella: ulkoa, ohjaamosta pyyhkijät päällä ja vaunusta](docs/puhelin.jpg)

**Taivas, sää ja maisema**

- **Oikea taivas.** Aurinko, kuu ja tähdet ovat oikeilla paikoillaan, ja maisema valaistuu niiden mukaan. Pimeällä veturin etuvalot valaisevat radan, maaston ja puut, vaihtuvat lyhyiksi junien kohdatessa, ja matkustamon ikkunoista lankeaa valoa radan varteen.
- **Oikea sää.** Pilvet, sade, lumisade, sumu ja lumipeite tulevat lähimmiltä sääasemilta. Taivaan ja sään saa kummankin asetuksista pois.
- **Oma näkymä.** Valon voi asettaa aamuksi, päiväksi, illaksi tai yöksi. Ilmakuvat, maaston muodot, puut ja rakennukset saa pois päältä, ja junista voi näyttää vain kaukojunat, lähijunat tai yli viisi minuuttia myöhässä olevat.

**Puhelimella**

- **Vaakatila.** Kyydissä painikkeet siirtyvät ruudun reunoille ja häipyvät hetken päästä. Napautus tuo ne takaisin.
- **Koko ruutu.** Vaakatilan painike piilottaa myös junan tiedot ja pitää näytön päällä. iPhonessa selaimen omat palkit saa pois lisäämällä sivun Safarin jakovalikosta Koti-valikkoon.

![Ohjaamo puhelimen vaakatilassa, pyyhkijät päällä ja lunta maassa](docs/vaaka.jpg)

**Pikanäppäimet ja osoitteet**

Näppäimistöllä `/` avaa haun ja `Esc` sulkee paneelin tai poistuu kyydistä. Osoite muuttuu valinnan mukaan, esimerkiksi `#juna=27` tai `#asema=TPE`.

![Tampereen asema ilmakuvan ja 3D-talojen kanssa](docs/tampere.jpg)

## Mikä on totta ja mikä kuvitusta

| Totta | Kuvitusta |
| --- | --- |
| Junien sijainnit ja nopeudet | Junamallien muodot ja väritykset |
| Aikataulut, myöhästymiset ja raiteet | Puiden paikat ja lajit metsäalueiden sisällä |
| Kokoonpanot, kun ne on ilmoitettu | Ajolankapylväiden paikat |
| Rataverkko, sähköistys ja maaston muodot | Talojen julkisivut (yksiväriset laatikot) |
| Ilmakuvat | Valaistujen talojen valinta yöllä |
| Auringon, kuun ja tähtien paikat, kuun vaihe | Kuun koko (noin nelinkertainen) |
| Pilvisyys, sade, sumu ja lumen syvyys lähimmiltä sääasemilta | Pilvien muodot ja tuulilasin pisarat |
| Äänitorven äänitys oikeasta junasta | Torvi on saksalainen ja sama kaikissa junissa |

Jos kokoonpanoa ei ole ilmoitettu, se arvioidaan junatyypistä ja junan tiedoissa lukee niin. Junat näkyvät tarkoituksella noin 6–25 sekuntia myöhässä, jotta liike pysyy tasaisena.

## Miten se toimii

Sivu on pelkkiä staattisia tiedostoja. Omaa palvelinta, tietokantaa tai API-avaimia ei ole, vaan selain hakee tiedot suoraan avoimista rajapinnoista.

1. **Sijainnit** haetaan viiden sekunnin välein. Yksi juna lähettää uuden sijainnin yleensä noin kuuden sekunnin välein.
2. **Sovitus raiteille.** Jokainen havainto kiinnitetään lähimpään raiteeseen, ja havaintojen väliin etsitään reitti rataverkkoa pitkin. Vaihteessa poikkeamisella on pieni hinta, jotta juna ei hypi raiteelta toiselle.
3. **Liike** lasketaan havaintojen väliin junan ilmoittamista nopeuksista niin, ettei juna peruuta. Näyttöviive säätyy sen mukaan, kuinka myöhässä havainnot saapuvat.
4. **Aikataulut ja kokoonpanot** päivittyvät valitulle junalle 30 sekunnin ja muille 90 sekunnin välein.
5. **Piirto.** MapLibre GL JS piirtää kartan, maaston ja talot. three.js piirtää samaan kuvaan junat, kiskot, ajolangat ja puut. Junamallit luodaan koodilla, joten mallitiedostoja ei ladata.
6. **Ilmakuvat** tulevat näkyviin lähennettäessä. Tarkan kuvan alla on aina karkeampi kuva. Kyydissä tarkat kuvat haetaan vain radan vierestä, ennakkoon noin 15 sekunnin ajomatkalta ja vaununäkymässä vain ikkunan puolelta. Kauempana riittää karkeampi kuva. Haetut kuvat säilyvät laitteella noin kuukauden, noin 45 Mt, joten samaa rataa ei tarvitse hakea uudelleen. Jos kuvia ei saada, alta näkyy piirretty kartta.
7. **Taivas ja sää.** Auringon, kuun ja tähtien paikat lasketaan selaimessa. Säähavainnot haetaan 10 minuutin välein ja vain lähennettynä tai kyydissä. Haku koskee aina koko Suomea, joten se ei kerro, mitä aluetta katsot. Yksi haku vie noin 28 kt.
8. **Äänitorvi** (26 kt) ladataan vasta, kun ohjaamo avataan.

![Helsingin asema yöllä](docs/helsinki-yo.jpg)

## Kehittäminen

Tarvitset Node.js:n (kehitetty versiolla 22).

```sh
git clone https://github.com/hokkanent/raidelintu
cd raidelintu
npm install
npm run dev      # kehityspalvelin
npm test         # liikkeen, taivaan, sään, jakamisen, kallistuksen ja pyyhkijöiden testit
npm run build    # valmis sivu kansioon dist/
```

Osoitteen loppuun lisätty `?debug` tuo kartan tilan selaimen konsoliin nimellä `raidelintu`.

### Tiedostot

| Tiedosto | Tehtävä |
| --- | --- |
| `src/main.js` | Käynnistys, junien tila, kamera ja nimilaput |
| `src/data.js` | Digitrafficin rajapinnat |
| `src/motion.js` | Sijaintien sovitus raiteille ja liikkeen laskenta |
| `src/railgraph.js`, `src/railcodec.js` | Rataverkko, reitinhaku ja tiivis tiedostomuoto |
| `src/models.js` | Junamallit, kokoonpanot ja puiden muodot |
| `src/scene.js` | 3D-kerros: junat, kiskot, ajolangat, puut ja valot |
| `src/tilt.js` | Puhelimen kallistus katseen kääntönä |
| `src/interior.js` | Ohjaamon ja ikkunan reunat |
| `src/wipers.js` | Ohjaamon pyyhkijät ja tuulilasin pisarat |
| `src/horn.js`, `src/horn.mp3` | Äänitorvi ja sen äänitys |
| `src/full.js` | Koko ruudun tila |
| `src/spill.js` | Matkustamon ikkunoista maastoon lankeava valo |
| `src/headlight.js` | Veturin etuvalojen keila radalla, maastossa ja puissa |
| `src/meeting.js` | Lyhyet valot, kun juna tulee vastaan |
| `src/mapstyle.js` | Pohjakartan ulkoasu |
| `src/env.js` | Värit ja valo auringon korkeuden, sään ja lumen mukaan |
| `src/sky.js` | Aurinko, kuu, tähdet ja pilvet |
| `src/weather.js` | Ilmatieteen laitoksen säähavainnot |
| `src/precip.js` | Sade, lumi ja sumu |
| `src/photo.js` | Ilmakuvat ja niiden välimuisti |
| `src/heights.js` | Maaston korkeudet ja niiden ennakkolataus |
| `src/share.js` | Jaettavat linkit |
| `src/geo.js` | Etäisyyksien ja suuntien laskenta |
| `index.html` | Sivun runko, jakotiedot, rakenteinen data ja Tietoja-ikkuna |
| `public/llms.txt`, `public/sitemap.xml` | Tiivistelmä kielimalleille ja sivukartta |
| `src/ui.js`, `src/style.css` | Paneelit, haku ja asetukset |
| `public/data/stars.bin` | Tähdet, noin 1 200 kirkkainta (`scripts/build-stars.mjs`) |
| `public/data/rails.bin` | Rataverkko, noin 8 400 raidekilometriä |

### Rataverkon päivittäminen

```sh
node scripts/build-rails.mjs
```

Skripti hakee raiteet, ajolangat ja tunnelit Väyläviraston rajapinnasta, liittää vaihteet toisiinsa ja kirjoittaa `public/data/rails.bin`-tiedoston. Latauksia säilytetään `.cache`-kansiossa. Tyhjennä se, kun haluat uudet tiedot.

### Julkaisu

GitHub Pages julkaisee haaran `gh-pages`. Lähdekoodi on haarassa `main`. Päivitys tehdään ajamalla `npm run build` ja viemällä `dist/`-kansion sisältö haaran `gh-pages` juureen. Julkaisu ei tapahdu itsestään, kun `main` muuttuu.

Käännös tekee myös sivut `juna/<numero>/`, joista jaetun junan linkki saa esikatselunsa otsikon. GitHub Actions päivittää ne joka yö (`.github/workflows/junasivut.yml`), koska sama numero voi eri päivinä kulkea eri reittiä.

Sama yöajo piirtää junien jakokuvat (`scripts/share-images.mjs`): junan numero, reitti raiteita pitkin ja junan malli. Kuvat ovat omassa haarassaan `jakokuvat`, jossa on aina vain yksi commit, jotta vanhat kuvat eivät kasvata repoa. Vain muuttuneet kuvat piirretään uudelleen. Pohjakartat ja junamallit ovat kansiossa `scripts/jakokuva`, ja ne tehdään uudelleen skriptillä `scripts/share-assets.mjs`.

## Tunnetut rajoitukset

- Sivua on testattu ohjelmallisesti ohjatulla Chrome-selaimella, myös puhelimen kokoisena. Sujuvuutta oikeilla puhelimilla ei ole vielä mitattu.
- Kyydissä ilmakuvat kuluttavat dataa noin 0,3 Mt kilometriä kohti, kun reittiä ei ole ajettu aiemmin. Junatiedot vievät noin 0,1 Mt minuutissa.
- Hitaalla laitteella kartta laskee piirtotarkkuuttaan, jotta liike pysyy sujuvana. Maaston korkeudet ladataan vasta lähennettäessä.
- Kapsin karttapalvelu on vapaaehtoisten ylläpitämä, joten ilmakuvat voivat olla välillä poissa.
- Pitkissä tunneleissa sijainti voi puuttua, jolloin juna pysähtyy kartalla ja hyppää myöhemmin eteenpäin.
- Talot ovat yksinkertaisia laatikoita, ja sillat ja tunnelit seuraavat maanpintaa.
- Mukana ovat vain junat. Busseja, raitiovaunuja ja metroa ei ole.

## Lisenssi

Koodi on [MIT-lisenssillä](LICENSE): sitä saa käyttää, muokata ja jakaa, kun tekijänoikeusilmoitus säilyy mukana.

MIT-lisenssi ei koske tietoaineistoja, vaan niillä on alla luetellut lisenssinsä ja lähde pitää mainita. Äänitorven äänitys `src/horn.mp3` on CC BY 4.0 -lisenssillä. Lähteen mainitseminen koskee myös tiedostoa `public/data/rails.bin`. Se on tehty Väyläviraston aineistosta ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi)) katkaisemalla raiteet vaihteista, yksinkertaistamalla niiden muotoa ja lisäämällä tieto sähköistyksestä ja tunneleista. Repossa olevissa kuvakaappauksissa näkyy samoja aineistoja.

Kirjastojen ja fonttien lisenssit kootaan tiedostoon [licenses.txt](https://hokkanent.github.io/raidelintu/licenses.txt), kun sivu rakennetaan.

Raidelintu on kokeellinen harrasteprojekti, joka ei liity Fintrafficiin, Väylävirastoon eikä junayhtiöihin.

## Lähteet

Samat lähteet luetellaan sovelluksen Tietoja-ikkunassa kohdassa "Millä Raidelintu on tehty?".

### Aineistot

| Aineisto | Mihin sitä käytetään | Tekijä tai ylläpitäjä | Lisenssi |
| --- | --- | --- | --- |
| [Digitraffic, rautatieliikenne](https://www.digitraffic.fi/rautatieliikenne/) | Junien sijainnit, aikataulut, kokoonpanot ja asemat | Fintraffic | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Väyläviraston avoin data](https://vayla.fi/vaylista/aineistot/avoindata) | Raiteet, ajolangat ja tunnelit (`public/data/rails.bin`), muokattu | Väylävirasto | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Ortokuvat](https://www.maanmittauslaitos.fi/) 9/2024 (ajankohta Kapsin rajapinnan mukaan) | Ilmakuvat | Maanmittauslaitos, jakelu [Kapsi Internet-käyttäjät ry:n karttapalvelu](https://kartat.kapsi.fi/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [Säähavainnot](https://www.ilmatieteenlaitos.fi/avoin-data) | Pilvet, sade, sumu, tuuli, lämpötila ja lumen syvyys, muokattu | Ilmatieteen laitos | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Pohjakartan tiedot: maasto, metsät, vedet, tiet, paikannimet ja talot | © OpenStreetMapin tekijät | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| [OpenMapTiles](https://openmaptiles.org/) | Pohjakartan ruutujen rakenne | © OpenMapTiles | [Koodi BSD-3-Clause, ulkoasu CC BY 4.0](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md) |
| [OpenFreeMap](https://openfreemap.org/) | Pohjakartan ruutujen ja kartan fonttien jakelu | OpenFreeMap | [Koodi MIT](https://github.com/hyperknot/openfreemap/blob/main/LICENSE.md) |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Maaston korkeudet | Tilezen Joerd, jakelu Amazon Web Services | Useita avoimia lähteitä, [luettelo ja ehdot](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Tähdet (`public/data/stars.bin`), muokattu | Olaf Frohn | BSD-3-Clause |
| [Train horn signal and drive by passing by](https://freesound.org/people/Garuda1982/sounds/543432/) | Äänitorven ääni (`src/horn.mp3`): Leipzigissa äänitetystä 63 sekunnista leikattu yksi töräys, äänenvoimakkuus tasattu, matala humina poistettu ja pakattu | Garuda1982, Freesound | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi) |

Terrain Tiles -aineiston pyytämä maininta Euroopan ja koko maailman korkeuksista: *Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.*

### Kirjastot, fontit ja työkalut

| Tekniikka | Mihin sitä käytetään | Lisenssi |
| --- | --- | --- |
| [MapLibre GL JS](https://maplibre.org/) | Kartan, maaston ja talojen piirto | BSD-3-Clause |
| [three.js](https://threejs.org/) | Junat, rata, puut, taivas, sää ja ohjaamo | MIT |
| [SunCalc](https://github.com/mourner/suncalc) | Auringon ja kuun paikat | BSD-2-Clause |
| [Barlow](https://github.com/jpt/barlow) ja Barlow Semi Condensed, paketit [Fontsource](https://fontsource.org/) | Käyttöliittymän ja jakokuvien fontit | OFL-1.1 |
| [Noto Sans](https://notofonts.github.io/) | Kartan nimet, haetaan OpenFreeMapista | OFL-1.1 |
| [Vite](https://vite.dev/) | Sivun rakentaminen | MIT |
| [Playwright](https://playwright.dev/) | Jakokuvien piirto ja selaintestit | Apache-2.0 |
| [sharp](https://sharp.pixelplumbing.com/) | Jakokuvien pakkaus | Apache-2.0 |
| [GitHub Pages](https://pages.github.com/) ja GitHub Actions | Julkaisu ja junasivujen yöajo | Palvelu |

Lisäksi käytetään selaimen omia rajapintoja, kuten WebGL 2 ja Web Audio. Kirjastojen omat riippuvuudet ja täydet lisenssitekstit ovat tiedostossa [licenses.txt](https://hokkanent.github.io/raidelintu/licenses.txt).

Inspiraationa sovelluksen tekemiseen: [OVNL](https://ovnl.matttimmermans.com), tekijä Matt Timmermans.
