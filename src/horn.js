// Junan äänitorvi: Leipzigissa äänitetty torvi, josta soitetaan alku, silmukassa toistuva keskikohta ja irrotuksen jälkeen kaiku.
// Äänitys: Garuda1982, https://freesound.org/people/Garuda1982/sounds/543432/, CC BY 4.0. Leikattu, tasattu ja pakattu.
import url from './horn.mp3?url';
const LOOP = [.95, 2.05], BLEND = .3, TAIL = 2.24, FADE = .06, SHORTEST = .35, LEVEL = .9; // sekunteja äänitteessä

/** Häivyttää silmukan lopun sen alkua edeltävään ääneen, jotta sauma ei kuulu. */
export function smoothLoop(data, rate) {
  const n = Math.round(BLEND * rate), a = Math.round(LOOP[0] * rate) - n, b = Math.round(LOOP[1] * rate) - n;
  for (let i = 0; i < n; i++) { const t = i / n * Math.PI / 2; data[b + i] = data[b + i] * Math.cos(t) + data[a + i] * Math.sin(t); }
}
/** Aloittaa töräyksen hetkellä t0. Palauttaa funktion, joka päästää torven irti. */
export function blow(ctx, { body, tail }, out, t0 = ctx.currentTime) {
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = body; s.loop = true; [s.loopStart, s.loopEnd] = LOOP; s.connect(g); g.connect(out); s.start(t0); let done = false;
  return () => {
    if (done) return; done = true; const t = Math.max(ctx.currentTime, t0 + SHORTEST), e = ctx.createBufferSource(), h = ctx.createGain();
    g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0, t + FADE); s.stop(t + FADE); s.onended = () => g.disconnect();
    e.buffer = tail; e.connect(h); h.connect(out); h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(1, t + FADE); e.start(t, TAIL); e.onended = () => h.disconnect();
  };
}
export async function prepare(ctx, bytes) {
  const tail = await ctx.decodeAudioData(bytes), body = ctx.createBuffer(1, tail.length, tail.sampleRate), d = body.getChannelData(0); d.set(tail.getChannelData(0)); smoothLoop(d, tail.sampleRate); return { body, tail };
}

let ctx = null, out = null, sound = null, stop = null, held = false, sleep = 0;
const rest = ms => { clearTimeout(sleep); sleep = setTimeout(() => { if (!held) ctx?.suspend().catch(() => {}); }, ms); };
/** Ääni haetaan vasta ohjaamossa. Epäonnistunut haku yritetään uudelleen seuraavalla kerralla. */
const load = () => (sound ||= fetch(url).then(r => { if (!r.ok) throw new Error('Äänitorvi ' + r.status); return r.arrayBuffer(); }).then(b => prepare(ctx, b)).catch(e => { console.warn(e); sound = null; return null; }));
/** Kutsutaan napautuksesta ennen torven käyttöä: iPhone sallii äänen vasta, kun sormi on kerran noussut ruudulta. */
export function primeHorn() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ctx = new AC(); out = ctx.createGain(); out.gain.value = LEVEL; out.connect(ctx.destination); } catch (e) { console.warn(e); ctx = null; return; } }
  ctx.resume().catch(() => {}); load(); rest(2000);
}
export async function hornDown() {
  primeHorn(); if (!ctx || held) return; held = true; let s;
  try { [s] = await Promise.all([load(), ctx.resume()]); } catch { /* selain ei salli ääntä */ }
  if (!s) { held = false; return; }
  if (stop) stop(); stop = blow(ctx, s, out, ctx.currentTime + .01); if (!held) hornUp();
}
export function hornUp() { held = false; if (stop) { stop(); stop = null; } if (ctx) rest(3500); }
export const hornSupported = () => !!(window.AudioContext || window.webkitAudioContext);
