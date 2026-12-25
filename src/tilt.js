// Puhelimen kallistus katseen kääntönä ohjaamossa ja ikkunapaikalla. Tunnistinta kuunnellaan vain näissä näkymissä.
// iOS kysyy luvan vain painalluksen yhteydessä ja muistaa vastauksen, kunnes selain suljetaan kokonaan. Sivu ei voi jatkaa lupaa pidemmäksi.
const D = Math.PI / 180, PAUSE = 500; // ms; pidemmän tauon jälkeen asento otetaan uudeksi lähtökohdaksi

/** Laitteen asento kiertomatriisina (rivit peräkkäin), W3C:n järjestys Z-X'-Y''. */
export function attitude(alpha, beta, gamma) {
  const a = Math.cos(alpha * D), b = Math.sin(alpha * D), c = Math.cos(beta * D), d = Math.sin(beta * D), e = Math.cos(gamma * D), f = Math.sin(gamma * D);
  return [a * e - b * d * f, -b * c, a * f + b * d * e, b * e + a * d * f, a * c, b * f - a * d * e, -c * f, d, c * e];
}
/** Katseen kääntyminen kahden asennon välillä asteina ruudun suunnissa: [oikealle, ylös]. Toimii, vaikka puhelin olisi vaakatasossa. */
export function turn(from, to, screenAngle = 0) {
  // Ruudun läpi katsova suunta (0, 0, -1) uudessa asennossa, vanhan asennon akseleilla.
  const w = [-to[2], -to[5], -to[8]], v = [0, 1, 2].map(i => from[i] * w[0] + from[i + 3] * w[1] + from[i + 6] * w[2]);
  const c = Math.cos(screenAngle * D), s = Math.sin(screenAngle * D), x = c * v[0] - s * v[1], y = s * v[0] + c * v[1];
  return [Math.atan2(x, -v[2]) / D, Math.atan2(y, Math.hypot(x, v[2])) / D];
}

export const tiltSupported = () => 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches;
/** Kutsuttava painalluksesta. Palauttaa 'granted', 'denied' tai 'unknown', jos selain ei suostunut kysymään. */
export async function requestTilt() {
  const ask = window.DeviceOrientationEvent?.requestPermission; if (!ask) return 'granted';
  try { return await ask.call(DeviceOrientationEvent); } catch { return 'unknown'; }
}

let on = null, prev = null, at = 0, angle = 0;
const listen = e => {
  if (e.beta === null || e.gamma === null) return;
  const now = performance.now(), m = attitude(e.alpha || 0, e.beta, e.gamma), a = window.orientation ?? screen.orientation?.angle ?? 0;
  if (prev && now - at < PAUSE && a === angle) on(...turn(prev, m, a)); prev = m; at = now; angle = a;
};
/** Ilmoita käännökset funktiolle fn(oikealle, ylös); null lopettaa kuuntelun. */
export function followTilt(fn) {
  if (!!fn === !!on) { on = fn; return; } on = fn; prev = null;
  fn ? addEventListener('deviceorientation', listen) : removeEventListener('deviceorientation', listen);
}
