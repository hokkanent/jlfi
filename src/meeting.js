// Lyhyet valot: kun vastaantuleva juna on edessä, kuljettajat vaihtavat kaukovaloista lyhyisiin, kunnes keulat ovat ohittaneet toisensa.
import { angleDiff, bearing, dist } from './geo.js';

export const RANGE = 600; // m, etäisyys, jolta valot lyhennetään

/** Onko b junan a edessä ja tulossa vastaan? a, b: keulan [lon, lat, kulkusuunta asteina] */
export function oncoming(a, b) {
  if (Math.abs(b[1] - a[1]) * 111195 > RANGE || Math.abs(angleDiff(a[2], b[2])) < 140) return false;
  const d = dist(a[0], a[1], b[0], b[1]); if (d > RANGE) return false;
  const off = Math.abs(angleDiff(a[2], bearing(a[0], a[1], b[0], b[1]))) * Math.PI / 180; // rinnakkainen raide on läheltä katsottuna jo sivulla
  return Math.cos(off) * d > 2 && (off < .35 || Math.sin(off) * d < 25);
}
/** Päivitä junien valot: t.low liukuu 0 (kaukovalot) – 1 (lyhyet). @param trains [{ p, low }] */
export function dimForMeetings(trains, dt) {
  const ease = 1 - Math.exp(-dt * 7);
  for (const a of trains) { const to = trains.some(b => b !== a && oncoming(a.p, b.p) && oncoming(b.p, a.p)) ? 1 : 0; a.low = a.low === undefined ? to : a.low + (to - a.low) * ease; }
}
