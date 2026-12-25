// Fintraffic / Digitraffic, CC BY 4.0
const API = 'https://rata.digitraffic.fi/api';
const HEAD = { 'Digitraffic-User': 'Raidelintu/0.1' };
async function get(path) {
  const r = await fetch(API + path, { headers: HEAD });
  if (!r.ok) throw Object.assign(new Error('Digitraffic ' + r.status), { status: r.status });
  return r.json();
}
export const fetchLocations = () => get('/v1/train-locations/latest/');
export async function fetchStations() {
  const m = new Map();
  for (const s of await get('/v1/metadata/stations')) if (s.countryCode === 'FI' || s.passengerTraffic)
    m.set(s.stationShortCode, { code: s.stationShortCode, name: cleanName(s.stationName), lon: s.longitude, lat: s.latitude, passenger: s.passengerTraffic });
  return m;
}
export const cleanName = n => n.replace(/ asema$/, '').replace(/_/g, ' ');

const FIELDS = `{ trainNumber departureDate commuterLineid operator { shortCode } trainType { name trainCategory { name } }
  timeTableRows { type trainStopping commercialStop commercialTrack cancelled scheduledTime liveEstimateTime actualTime differenceInMinutes station { shortCode } }
  compositions { journeySections { startTimeTableRow { station { shortCode } scheduledTime } locomotives { location locomotiveType } wagons { location wagonType } } } }`;
const row = r => ({
  code: r.stationShortCode || r.station.shortCode, dep: r.type === 'DEPARTURE', stop: r.trainStopping && r.commercialStop !== false, track: r.commercialTrack || '', cancelled: r.cancelled,
  sched: Date.parse(r.scheduledTime), est: r.liveEstimateTime ? Date.parse(r.liveEstimateTime) : null, act: r.actualTime ? Date.parse(r.actualTime) : null, diff: r.differenceInMinutes ?? null,
});
export const fetchTrains = () => graph('currentlyRunningTrains', '');
/** Tiedot junille, jotka eivät vielä tai enää ole kulussa mutta lähettävät sijaintia. */
export async function fetchTrainsById(date, nums) {
  return graph('trainsByDepartureDate', `(departureDate: "${date}", where: { or: [${nums.map(n => `{ trainNumber: { equals: ${+n} } }`).join(',')}] })`);
}
async function graph(root, args) {
  const r = await fetch(API + '/v2/graphql/graphql', { method: 'POST', headers: { ...HEAD, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `{ ${root}${args} ${FIELDS} }` }) });
  if (!r.ok) throw new Error('Digitraffic ' + r.status);
  const j = await r.json();
  if (!j.data) throw new Error(j.errors?.[0]?.message || 'GraphQL');
  return j.data[root].map(t => ({
    num: t.trainNumber, date: t.departureDate, line: t.commuterLineid || '', op: t.operator.shortCode, type: t.trainType.name, cat: t.trainType.trainCategory.name,
    rows: t.timeTableRows.map(row), sections: (t.compositions?.[0]?.journeySections || []).map(s => ({ from: Date.parse(s.startTimeTableRow?.scheduledTime) || 0, ...units(s) })),
  }));
}
// Yksiköt keulasta perään: veturi voi olla myös junan perässä työntämässä.
const units = s => ({
  locos: s.locomotives.map(l => l.locomotiveType),
  order: [...s.locomotives.map(l => [l.location, 0, l.locomotiveType]), ...s.wagons.map(w => [w.location, 1, w.wagonType])].sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]),
});
export async function fetchBoard(code) {
  const now = Date.now(), list = await get(`/v1/live-trains/station/${encodeURIComponent(code)}?arrived_trains=0&arriving_trains=0&departed_trains=0&departing_trains=25&include_nonstopping=false`);
  return list.filter(t => t.trainCategory === 'Long-distance' || t.trainCategory === 'Commuter').map(t => {
    const rows = t.timeTableRows.map(row), d = rows.find(r => r.code === code && r.dep && !r.act && (r.est || r.sched) > now - 6e4), stops = rows.filter(r => r.stop);
    return d && { num: t.trainNumber, date: t.departureDate, line: t.commuterLineID || '', type: t.trainType, cat: t.trainCategory, cancelled: t.cancelled || d.cancelled, to: destination(rows), row: d, stops };
  }).filter(Boolean).sort((a, b) => a.row.sched - b.row.sched).slice(0, 14);
}
/** Kehäradan junat päättyvät lähtöasemalleen: näytetään silloin lentoasema. */
export function destination(rows) {
  const a = rows[0]?.code, z = rows[rows.length - 1]?.code;
  return a === z && rows.some(r => r.code === 'LEN' && !r.act) ? 'LEN' : z;
}
export const currentUnits = (sections, now) => { let c = sections[0] || null; for (const s of sections) if (s.from <= now) c = s; return c; };
