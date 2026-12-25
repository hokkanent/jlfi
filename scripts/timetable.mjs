// Matkustajajunat, joille tehdään jakosivu ja jakokuva: tämä päivä ja seuraavat seitsemän.
import { destination, cleanName } from '../src/data.js';
import { shareName, shareText, isPassenger } from '../src/share.js';

const DAYS = 7;
export const get = async path => {
  for (let i = 1; ; i++) try {
    const r = await fetch('https://rata.digitraffic.fi/api/v1' + path, { headers: { 'Digitraffic-User': 'Raidelintu/0.1' } });
    if (!r.ok) throw new Error(`Digitraffic ${r.status} ${path}`); return await r.json();
  } catch (e) { if (i === 3) throw e; await new Promise(f => setTimeout(f, i * 3000)); }
};
export const day = i => new Date(Date.now() + i * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Helsinki' });
export async function timetable() {
  const stations = new Map((await get('/metadata/stations')).map(s => [s.stationShortCode, { name: cleanName(s.stationName), lon: s.longitude, lat: s.latitude }])), trains = new Map();
  const name = c => stations.get(c)?.name || c;
  // Sama numero voi eri päivinä kulkea eri reittiä: lähin päivä käsitellään viimeisenä, ja se jää voimaan.
  for (let i = DAYS; i >= 0; i--) for (const t of await get('/trains/' + day(i))) {
    const rows = t.timeTableRows.map(r => ({ code: r.stationShortCode })), num = t.trainNumber;
    if (!isPassenger({ cat: t.trainCategory }) || !rows.length || !Number.isInteger(num)) continue;
    const id = { type: t.trainType, line: t.commuterLineID, num }, to = destination(rows);
    let codes = rows.map(r => r.code).filter((c, k, a) => c !== a[k - 1]);
    if (codes.indexOf(to) > 0) codes = codes.slice(0, codes.lastIndexOf(to) + 1); // kehäradalla lentoasemalle asti
    trains.set(num, { ...id, cat: t.trainCategory, label: shareName(id), from: name(rows[0].code), to: name(to), title: shareText(id, [name(rows[0].code), name(to)]), codes });
  }
  if (trains.size < 300) throw new Error(`Vain ${trains.size} junaa, mitään ei kirjoiteta`);
  return { stations, trains };
}
