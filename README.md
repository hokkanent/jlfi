# Raidelintu – Suomen junat reaaliajassa 3D-kartalla

[![Raidelintu: Suomen junat reaaliajassa 3D-kartalla](public/og.jpg)](https://hokkanent.github.io/raidelintu/)

**Kokeile: https://hokkanent.github.io/raidelintu/**

Nouse junan kyytiin: seuraa mitä tahansa Suomen junaa ulkoa, ohjaamosta tai ikkunapaikalta.

*Raidelintu is a live 3D map of trains in Finland. Pick a train and ride along from behind, in the cab or by the window. Built with MapLibre GL JS, three.js and open data.*

> **Tämä on kokeellinen projekti.** Kartta voi muuttua, toimia väärin tai olla poissa käytöstä ilman ennakkoilmoitusta. Tarkista matkasi aikataulut aina junayhtiöltä.

Raidelintu näyttää Suomen rautateillä juuri nyt liikkuvat junat kolmiulotteisella kartalla. Voit katsoa koko maata kerralla, lähentää yhteen junaan ja nousta sen kyytiin. Nimi tulee siitä, että raiteita katsotaan lintuperspektiivistä. Esikuvana on Alankomaiden joukkoliikennekartta [OVNL](https://ovnl.matttimmermans.com).

## Mitä kartalla voi tehdä

- **Seurata junia.** Kauko-, lähi- ja tavarajunat sekä vaihtotyöt näkyvät sitä mukaa kuin niistä saadaan sijainti. Vihreä on kaukojuna, violetti lähijuna ja harmaa muu juna. Keltainen reunus kertoo vähintään viiden minuutin myöhästymisestä.
- **Nousta kyytiin.** Junaa voi seurata ulkoa, ohjaamosta tai ikkunapaikalta. Ulkoa katsottaessa vetäminen kiertää kameraa ja nipistys tai rulla muuttaa etäisyyttä. Ohjaamossa ja ikkunapaikalla vetäminen kääntää katsetta rajatusti, puhelimella halutessa myös laitteen kallistaminen, ja ikkunan reunat tulevat näkyviin.
- **Käyttää ohjaamon pyyhkijöitä ja äänitorvea.** Sateella ja lumisateella tuulilasiin kertyy pisaroita, jotka pyyhkijät pyyhkivät pois. Torvi soi niin kauan kuin painiketta pitää pohjassa.
- **Kääntää puhelimen vaakaan.** Painikkeet siirtyvät ruudun reunoille ja häipyvät hetken päästä; napautus tuo ne takaisin. Koko ruudun painike piilottaa myös junan tiedot ja pitää näytön päällä.
- **Katsoa junan tiedot.** Reitti, pysähdykset, raiteet, nopeus, myöhästyminen ja kokoonpano.
- **Katsoa aseman lähdöt.** Napauta asemaa tai hae se nimellä.
- **Nähdä oikea taivas ja sää.** Aurinko, kuu ja tähdet ovat taivaalla oikeilla paikoillaan, ja pilvet, sade, sumu ja lumipeite tulevat lähimmiltä sääasemilta. Kummankin saa asetuksista pois.
- **Vaihtaa näkymää.** Valo seuraa oikeaa aurinkoa, tai sen voi asettaa aamuksi, päiväksi, illaksi tai yöksi. Ilmakuvat, maaston muodot, puut ja rakennukset saa pois päältä.
- **Jakaa linkin.** Osoite muuttuu valinnan mukaan, esimerkiksi `#juna=27` tai `#asema=TPE`.

![Kyydissä ulkoa, ohjaamosta ja Tampereen asema puhelimella](docs/puhelin.jpg)

Näppäimistöllä `/` avaa haun ja `Esc` sulkee paneelin tai poistuu kyydistä.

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
| Pilvisyys, sade, sumu ja lumen syvyys lähimmiltä sääasemilta | Pilvien muodot, tuulilasin pisarat ja äänitorven ääni |

Jos kokoonpanoa ei ole ilmoitettu, se arvioidaan junatyypistä ja junan tiedoissa lukee niin. Junat näkyvät tarkoituksella noin 6–25 sekuntia myöhässä, jotta liike pysyy tasaisena.

## Miten se toimii

Sivu on pelkkiä staattisia tiedostoja. Omaa palvelinta, tietokantaa tai API-avaimia ei ole, vaan selain hakee tiedot suoraan avoimista rajapinnoista.

1. **Sijainnit** haetaan viiden sekunnin välein. Yksi juna lähettää uuden sijainnin yleensä noin kuuden sekunnin välein.
2. **Sovitus raiteille.** Jokainen havainto kiinnitetään lähimpään raiteeseen, ja havaintojen väliin etsitään reitti rataverkkoa pitkin. Vaihteessa poikkeamisella on pieni hinta, jotta juna ei hypi raiteelta toiselle.
3. **Liike** lasketaan havaintojen väliin junan ilmoittamista nopeuksista niin, ettei juna peruuta. Näyttöviive säätyy sen mukaan, kuinka myöhässä havainnot saapuvat.
4. **Aikataulut ja kokoonpanot** päivittyvät 30 sekunnin välein.
5. **Piirto.** MapLibre GL JS piirtää kartan, maaston ja talot. three.js piirtää samaan kuvaan junat, kiskot, ajolangat ja puut. Junamallit luodaan koodilla, joten mallitiedostoja ei ladata.
6. **Ilmakuvat** tulevat näkyviin lähennettäessä. Tarkan kuvan alla on aina karkeampi kuva. Kyydissä tarkat kuvat haetaan vain radan vierestä, ennakkoon noin 15 sekunnin ajomatkalta ja ikkunanäkymässä vain ikkunan puolelta. Kauempana riittää karkeampi kuva. Haetut kuvat säilyvät laitteella noin kuukauden, noin 45 Mt, joten samaa rataa ei tarvitse hakea uudelleen. Jos kuvia ei saada, alta näkyy piirretty kartta.

![Helsingin asema yöllä](docs/helsinki-yo.jpg)

## Kehittäminen

Tarvitset Node.js:n (kehitetty versiolla 22).

```sh
git clone https://github.com/hokkanent/raidelintu
cd raidelintu
npm install
npm run dev      # kehityspalvelin
npm test         # liikelaskennan testit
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
| `src/mapstyle.js` | Pohjakartan ulkoasu |
| `src/env.js` | Värit ja valo auringon korkeudesta |
| `src/sky.js` | Aurinko, kuu, tähdet ja pilvet |
| `src/weather.js` | Ilmatieteen laitoksen säähavainnot |
| `src/precip.js` | Sade, lumi ja sumu |
| `src/photo.js` | Ilmakuvat ja niiden välimuisti |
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

## Tietolähteet

| Aineisto | Lähde | Lisenssi |
| --- | --- | --- |
| Junien sijainnit, aikataulut ja kokoonpanot | [Fintraffic / Digitraffic](https://www.digitraffic.fi/) | CC BY 4.0 |
| Raiteet, ajolangat ja tunnelit | [Väylävirasto](https://vayla.fi/) | CC BY 4.0 |
| Ilmakuvat | [Maanmittauslaitoksen](https://www.maanmittauslaitos.fi/) ortokuvat 9/2024 (ajankohta Kapsin rajapinnan mukaan), jakelu [Kapsin karttapalvelusta](https://kartat.kapsi.fi/) | CC BY 4.0 |
| Säähavainnot | [Ilmatieteen laitos](https://www.ilmatieteenlaitos.fi/avoin-data) | CC BY 4.0 |
| Tähdet | [d3-celestial](https://github.com/ofrohn/d3-celestial) | BSD-3-Clause |
| Äänitorven ääni | [Garuda1982, Freesound](https://freesound.org/people/Garuda1982/sounds/543432/), leikattu, tasattu ja pakattu | CC BY 4.0 |
| Pohjakartta ja talot | [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/), [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL (OpenStreetMap) |
| Maaston korkeudet | [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Avoimia lähteitä, [luettelo](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |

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

MIT-lisenssi ei koske tietoaineistoja, vaan niillä on yllä luetellut lisenssinsä ja lähde pitää mainita. Äänitorven äänitys `src/horn.mp3` on CC BY 4.0 -lisenssillä. Lähteen mainitseminen koskee myös tiedostoa `public/data/rails.bin`. Se on tehty Väyläviraston aineistosta ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fi)) katkaisemalla raiteet vaihteista, yksinkertaistamalla niiden muotoa ja lisäämällä tieto sähköistyksestä ja tunneleista. Repossa olevissa kuvakaappauksissa näkyy samoja aineistoja.

Kirjastojen ja fonttien lisenssit kootaan tiedostoon [licenses.txt](https://hokkanent.github.io/raidelintu/licenses.txt), kun sivu rakennetaan.

Raidelintu on kokeellinen harrasteprojekti, joka ei liity Fintrafficiin, Väylävirastoon eikä junayhtiöihin.
