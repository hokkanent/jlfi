// Koko ruudun tila. iPhonen selaimet eivät anna sivun mennä koko ruudulle, joten siellä piilotetaan vain omat painikkeet ja kortti.
// Näyttö pysyy päällä vain tässä tilassa.
const root = document.documentElement; let want = false, lock = null;
export const nativeFull = !!(document.fullscreenEnabled && root.requestFullscreen);
export const isFull = () => want;
export const standalone = () => !!navigator.standalone || matchMedia('(display-mode:standalone)').matches;

async function awake() {
  if (!want || document.hidden || (lock && !lock.released)) return;
  try { const l = await navigator.wakeLock?.request('screen'); if (want) lock = l; else l?.release(); } catch { /* ei tuettu tai virransäästö päällä */ }
}
const mark = on => { want = on; document.body.classList.toggle('full', on); if (on) awake(); else { lock?.release().catch(() => {}); lock = null; } };
export async function enterFull() {
  mark(true); if (!nativeFull) return;
  try { await root.requestFullscreen({ navigationUI: 'hide' }); if (!want) leaveFull(); } catch { /* vain omat painikkeet piiloon */ }
}
export function leaveFull() { mark(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }

document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && want) mark(false); });
document.addEventListener('visibilitychange', awake); // selain vapauttaa näytön, kun sivu on taustalla
// Pystyssä painiketta ei ole, joten tila päättyy, kun puhelin käännetään.
matchMedia('(orientation:portrait)').addEventListener('change', e => e.matches && leaveFull());
