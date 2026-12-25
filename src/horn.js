// Junan äänitorvi. Ääni lasketaan selaimessa (Web Audio), joten äänitiedostoa ei ladata.
const TONES = [[370, 1], [660, .72]], ATTACK = .07, RELEASE = .16, SHORTEST = .3; // Hz ja voimakkuus: eurooppalaisten junien matala ja korkea ääni yhdessä

/** Kaiku maisemasta: vaimeneva kohina, joka tummuu loppua kohti. */
function echo(ctx) {
  const n = ctx.sampleRate * 1.6 | 0, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let v = 0;
  for (let i = 0; i < n; i++) { const t = i / n; v += (Math.random() * 2 - 1 - v) * (.35 - .28 * t); d[i] = v * (1 - t) ** 3.2; }
  const c = ctx.createConvolver(); c.buffer = buf; return c;
}
/** Yhteinen loppuketju, johon jokainen töräys kytketään. */
export function hornBus(ctx) {
  const bus = ctx.createGain(), wet = ctx.createGain(), limit = ctx.createDynamicsCompressor(), out = ctx.createGain(), room = echo(ctx);
  wet.gain.value = .3; limit.threshold.value = -14; limit.ratio.value = 6; out.gain.value = .6;
  bus.connect(limit); bus.connect(room); room.connect(wet); wet.connect(limit); limit.connect(out); out.connect(ctx.destination); return bus;
}
/** Aloittaa töräyksen hetkellä t0. Palauttaa funktion, joka lopettaa sen ja kertoo loppuhetken. */
export function blow(ctx, bus, t0 = ctx.currentTime) {
  const env = ctx.createGain(), tone = ctx.createBiquadFilter(), bell = ctx.createBiquadFilter(), src = [];
  // Paine nousee nopeasti: ääni alkaa vaimeana ja hieman matalana ja kirkastuu täyteen voimaan.
  env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(1, t0 + ATTACK);
  tone.type = 'lowpass'; tone.Q.value = .5; tone.frequency.setValueAtTime(700, t0); tone.frequency.exponentialRampToValueAtTime(4200, t0 + .14);
  bell.type = 'peaking'; bell.frequency.value = 1250; bell.Q.value = .8; bell.gain.value = 7;
  tone.connect(bell); bell.connect(env); env.connect(bus);
  for (const [f, level] of TONES) for (const cents of [-4, 5]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.detune.value = cents; g.gain.value = level * .16;
    o.frequency.setValueAtTime(f * .93, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + .09); o.connect(g); g.connect(tone); o.start(t0); src.push(o);
  }
  let end = 0;
  return () => {
    if (end) return end; const t = Math.max(ctx.currentTime, t0 + SHORTEST); end = t + RELEASE;
    env.gain.setValueAtTime(1, t); env.gain.linearRampToValueAtTime(0, end); for (const o of src) { o.frequency.setValueAtTime(o.frequency.value, t); o.frequency.linearRampToValueAtTime(TONES[src.indexOf(o) >> 1][0] * .96, end); o.stop(end); }
    src[0].onended = () => env.disconnect(); return end;
  };
}

let ctx = null, bus = null, stop = null, held = false, sleep = 0;
const rest = ms => { clearTimeout(sleep); sleep = setTimeout(() => { if (!held) ctx?.suspend().catch(() => {}); }, ms); };
/** Kutsutaan napautuksesta ennen torven käyttöä: iPhone sallii äänen vasta, kun sormi on kerran noussut ruudulta. */
export function primeHorn() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new AC(); bus = hornBus(ctx); } catch (e) { console.warn(e); ctx = null; return; } }
  ctx.resume().catch(() => {}); rest(2000);
}
export async function hornDown() {
  primeHorn(); if (!ctx || held) return; held = true;
  try { await ctx.resume(); } catch { held = false; return; }
  if (stop) stop(); stop = blow(ctx, bus, ctx.currentTime + .01); if (!held) hornUp();
}
export function hornUp() { held = false; if (stop) { stop(); stop = null; } if (ctx) rest(3000); }
export const hornSupported = () => !!(window.AudioContext || window.webkitAudioContext);
