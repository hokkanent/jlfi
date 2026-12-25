/** Junan linkki. Päivämäärä mukana, jotta vanha linkki ei avaa seuraavan päivän samaa junaa. */
export const trainHash = t => `#juna=${t.num}/${t.date}`;
export function parseHash(hash) {
  const s = hash.match(/^#asema=(.+)$/); if (s) try { return { station: decodeURIComponent(s[1]) }; } catch { return null; }
  // Joku viestisovellus voi koodata kauttaviivan. Päivämäärättömät vanhat linkit toimivat edelleen.
  const t = hash.match(/^#juna=(\d{1,6})(?:(?:\/|%2F)(\d{4}-\d{2}-\d{2}))?$/i); return t && { num: +t[1], date: t[2] || null };
}
export const isPassenger = t => t.cat === 'Long-distance' || t.cat === 'Commuter';
/** Jaettava osoite. Matkustajajunilla on oma sivu, jonka otsikko näkyy viestin esikatselussa (scripts/train-pages.mjs). */
export const shareUrl = (t, base) => base + (isPassenger(t) ? `juna/${t.num}/#${t.date}` : trainHash(t));
const name = (type, line, num) => [line || type, num].filter(Boolean).join(' ');
export function shareText(t, route) {
  const gap = route?.some(n => n.includes(' ')) ? ' – ' : '–';
  return `Seuraa junaa ${name(t.type, t.line, t.num)}${route ? ' ' + route.join(gap) : ''} livenä`;
}
/** Selitys, kun linkin junaa ei ole kartalla. d = junan tiedot tai puuttuu. */
export function notRunning(num, d, now) {
  const rows = d?.rows || [], n = name(d?.type, d?.line, num), last = rows[rows.length - 1];
  if (rows.length && rows.every(r => r.cancelled)) return `Juna ${n} on peruttu.`;
  if (last?.act) return `Juna ${n} on jo perillä.`;
  if (rows.length && !rows.some(r => r.act) && rows[0].sched > now) return `Juna ${n} ei ole vielä lähtenyt.`;
  return `Juna ${n} ei ole nyt liikkeellä.`;
}
