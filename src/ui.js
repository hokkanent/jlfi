import { fetchBoard, destination, cleanName } from './data.js';
import { trainHash, shareUrl } from './share.js';
import { enterFull, isFull, leaveFull, nativeFull, standalone } from './full.js';
import { hornDown, hornSupported, hornUp, primeHorn } from './horn.js';
const $ = q => document.querySelector(q), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hm = t => new Date(t).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' });
const UNIT = { sm3end: 'Pendolino (Sm3)', sm6end: 'Sm6', sm5end: 'Flirt (Sm5)', sm7end: 'Flirt (Sm7)', sm4: 'Sm4', sm2: 'Sm1/Sm2', dm12: 'Kiskobussi (Dm12)', sr1: 'Sr1-veturi', sr2: 'Sr2-veturi', sr3: 'Sr3 Vectron', diesel: 'Dieselveturi' };

const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5V3M7.8 7 12 2.8 16.2 7M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
const TILT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="4" width="8" height="16" rx="2" transform="rotate(14 12 12)"/><path d="M4.5 7.5A9 9 0 0 0 3 14M19.5 16.5A9 9 0 0 0 21 10"/></svg>';
const WIPERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 11.5a13.4 13.4 0 0 1 19 0L17 16.5a7 7 0 0 0-10 0zM12 20l3.5-10.5"/><circle cx="12" cy="20" r=".8"/></svg>';
const HORN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9.5v5M2.5 12H7M7 10.3c4 0 6.5-1.3 8.5-4.3v12c-2-3-4.5-4.3-8.5-4.3zM19 9a5 5 0 0 1 0 6"/></svg>';
const CHECK = '<svg class="ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19.5 7"/></svg>';
const FULL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="in" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="out" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';

/** Puhelin vaakatilassa. Sama ehto on style.css:ssä. */
export const LOW = matchMedia('(orientation:landscape) and (max-height:500px) and (min-width:560px)');

export function createUI(app, act) {
  const { state, map } = app, sheet = $('#sheet'), ride = $('#ride'); let mode = null, arg = null, timer = 0;
  const sname = c => state.stations.get(c)?.name || cleanName(c || '');
  const badge = t => `<span class="badge ${t.cat === 'Commuter' ? 'c' : t.cat === 'Long-distance' ? '' : 'o'}">${esc(t.line || t.type || '–')}</span>`;
  const late = d => (d === null || d === undefined ? '<span>ei tietoa</span>' : d <= 0 ? '<span class="ok">ajallaan</span>' : `<span class="late">+${esc(d)} min</span>`);
  const title = t => (t.line ? `${t.line}-juna ${t.num}` : `${{ PYO: 'Yöjuna', S: 'Pendolino', IC: 'InterCity', HDM: 'Taajamajuna', HL: 'Lähijuna' }[t.type] || t.type || 'Juna'} ${t.num}`);
  const show = (m, a, html) => { const keep = mode === m && arg === a ? sheet.scrollTop : 0; mode = m; arg = a; sheet.innerHTML = html; sheet.hidden = false; sheet.scrollTop = keep; document.body.classList.add('sheet'); sheet.querySelector('.x')?.addEventListener('click', close); };
  const close = () => { mode = arg = null; state.selected = null; clearInterval(timer); sheet.hidden = true; document.body.classList.remove('sheet'); if (location.hash) history.replaceState(null, '', location.pathname + location.search); map.triggerRepaint(); };
  const head = (b, h, p) => `<div class="head">${b}<div><h2>${h}</h2><p>${p}</p></div><button class="x" aria-label="Sulje">×</button></div>`;
  const time = (s, e, diff) => (diff > 0 && e ? `<span class="old">${hm(s)}</span><span class="late">${hm(e)}</span>` : hm(s));

  function train(t) {
    clearInterval(timer); state.selected = t; act.setCars(t); history.replaceState(null, '', trainHash(t));
    const stops = []; for (const r of t.rows) { if (!r.stop) continue; const l = stops[stops.length - 1]; if (l && l.code === r.code && r.dep) { l.d = r; } else stops.push({ code: r.code, [r.dep ? 'd' : 'a']: r }); }
    const n = act.nextStop(t), main = t.cars.find(c => UNIT[c[0]]), known = t.comp?.order.length > 0;
    const passed = s => (s.d ? !!s.d.act : !!s.a?.act), first = stops.findIndex(s => !passed(s));
    show('train', t, head(badge(t), t.rows.length ? `${esc(sname(t.rows[0].code))} – ${esc(sname(destination(t.rows)))}` : 'Juna ' + esc(t.num), esc(title(t))) +
      `<button class="go" data-go>Nouse kyytiin</button>
      <dl class="facts"><div><dt>Nopeus</dt><dd data-v>${Math.round(t.speed)} km/h</dd></div><div><dt>Aikataulu</dt><dd>${late(act.delay(t))}</dd></div>${n ? `<div><dt>Seuraavaksi</dt><dd>${esc(sname(n.code))}</dd></div>` : ''}</dl>
      <p class="unitname">${main ? esc(UNIT[main[0]]) : 'Kalusto'}, ${t.cars.length} vaunua, noin ${Math.round(t.length)} m${known ? '' : '. Kokoonpano arvioitu junatyypistä'}</p>
      <div class="units" style="--uc:${act.colorOf(t)}">${t.cars.slice().reverse().map(c => `<i style="--l:${/sr|dies/.test(c[0]) ? 18 : 26}"></i>`).join('')}</div>
      <table>${stops.map((s, i) => { const r = s.a || s.d, q = i < first ? s.d || s.a : r; return `<tr data-s="${esc(s.code)}" class="${i < first || first < 0 ? 'past' : ''} ${r.cancelled ? 'cx' : ''}"><td class="t">${time(q.sched, q.act || q.est, q.diff)}</td><td class="nm"><button>${esc(sname(s.code))}</button></td><td class="tr">${r.cancelled ? '<span class="bad">peruttu</span>' : r.track ? 'raide ' + esc(r.track) : ''}</td></tr>`; }).join('')}</table>`);
    sheet.querySelector('[data-go]').onclick = () => { sheet.hidden = true; document.body.classList.remove('sheet'); mode = null; act.startRide(t); };
    bindStations();
  }
  const bindStations = () => sheet.querySelectorAll('[data-s]').forEach(e => (e.onclick = () => { const s = state.stations.get(e.dataset.s); station(e.dataset.s); if (s) act.flyToStation(s); }));

  async function station(code) {
    clearInterval(timer); state.selected = null; history.replaceState(null, '', '#asema=' + encodeURIComponent(code));
    const h = head('', esc(sname(code)), 'Lähtevät junat'); show('station', code, h + '<p class="msg">Haetaan lähtöjä…</p>');
    const load = async () => {
      try {
        const list = await fetchBoard(code); if (mode !== 'station' || arg !== code) return;
        show('station', code, h + (list.length ? `<table>${list.map(t => { const live = state.trains.get(t.date + '/' + t.num); return `<tr data-t="${esc(t.date)}/${esc(t.num)}" class="${t.cancelled ? 'cx' : ''}"><td class="t">${time(t.row.sched, t.row.est, t.row.diff)}</td><td class="t">${badge(t)}</td><td class="nm"><button>${esc(sname(t.to))}</button></td><td class="tr">${t.cancelled ? '<span class="bad">peruttu</span>' : (t.row.track ? 'raide ' + esc(t.row.track) : '') + (live ? '' : '')}</td></tr>`; }).join('')}</table>` : '<p class="msg">Asemalta ei lähde junia lähiaikoina.</p>'));
        sheet.querySelectorAll('[data-t]').forEach(e => (e.onclick = () => { const t = state.trains.get(e.dataset.t); if (t) { train(t); act.flyToTrain(t); } else toast('Juna ei ole vielä liikkeellä.'); }));
      } catch { if (mode === 'station' && arg === code) show('station', code, h + '<p class="msg">Lähtöjä ei saatu haettua. Yritetään uudelleen hetken päästä.</p>'); }
    };
    load(); timer = setInterval(() => !document.hidden && load(), 30e3);
  }

  function search() {
    clearInterval(timer); show('search', 0, head('', 'Haku', 'Juna tai asema') + '<input class="field" type="search" placeholder="Esim. Tampere, IC 27 tai P" aria-label="Hae" autocomplete="off"><div class="res"></div>');
    const f = sheet.querySelector('.field'), res = sheet.querySelector('.res');
    const run = () => {
      const q = f.value.trim().toLowerCase().replace(/\s+/g, ' '); if (!q) { res.innerHTML = ''; return; }
      const st = [...state.stations.values()].filter(s => s.passenger && s.name.toLowerCase().includes(q)).sort((a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q) || a.name.localeCompare(b.name, 'fi')).slice(0, 6);
      const tr = [...state.trains.values()].filter(t => t.type && (`${t.type} ${t.num}`.toLowerCase().startsWith(q) || `${t.type}${t.num}`.toLowerCase().startsWith(q) || String(t.num).startsWith(q) || t.line.toLowerCase() === q)).slice(0, 10);
      res.innerHTML = tr.map(t => `<button data-t="${esc(t.id)}">${badge(t)}<span>${esc(sname(t.rows[0]?.code))} – ${esc(sname(destination(t.rows)))}</span><small>${esc(t.num)}</small></button>`).join('') + st.map(s => `<button data-s="${esc(s.code)}"><span>${esc(s.name)}</span><small>asema</small></button>`).join('') || '<p class="msg">Ei osumia. Haku löytää asemat ja nyt liikkeellä olevat junat.</p>';
      res.querySelectorAll('[data-t]').forEach(e => (e.onclick = () => { const t = state.trains.get(e.dataset.t); if (t) { train(t); act.flyToTrain(t); } })); bindStations();
    };
    f.oninput = run; f.focus();
  }

  function layers() {
    clearInterval(timer); const o = state.opt, seg = (k, l, v) => `<fieldset><legend>${l}</legend><div class="seg" data-k="${k}">${v.map(([a, b]) => `<button data-v="${a}" aria-pressed="${o[k] === a}">${b}</button>`).join('')}</div></fieldset>`;
    const chk = (k, l) => `<label class="chk">${l}<input type="checkbox" data-c="${k}" ${o[k] ? 'checked' : ''}></label>`;
    show('layers', 0, head('', 'Näkymä', 'Valo, junat ja ympäristö') + seg('light', 'Valo', [['nyt', 'Nyt'], ['aamu', 'Aamu'], ['paiva', 'Päivä'], ['ilta', 'Ilta'], ['yo', 'Yö']]) + seg('cat', 'Junat', [['kaikki', 'Kaikki'], ['kauko', 'Kauko'], ['lahi', 'Lähi']]) +
      `<fieldset>${chk('late', 'Vain yli 5 min myöhässä')}${chk('sky', 'Aurinko, kuu ja tähdet')}<div class="sub">${chk('weather', 'Oikea sää')}<p data-w></p></div>${chk('photo', 'Oikeat ilmakuvat')}${chk('terrain', 'Maaston muodot')}${chk('trees', 'Puut')}${chk('buildings', 'Rakennukset')}</fieldset>
      <button class="lnk" data-about>Tietoja Raidelinnusta</button>
      <p class="src">Junat näkyvät noin ${Math.round((state.offset || 9000) / 1000)} sekunnin viiveellä, jotta liike pysyy tasaisena. Junatiedot: <a href="https://www.digitraffic.fi/" target="_blank" rel="noopener">Fintraffic / Digitraffic</a>, CC BY 4.0. Kartta: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>, © OpenMapTiles, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMapin</a> tekijät. Ilmakuvat: <a href="https://www.maanmittauslaitos.fi/" target="_blank" rel="noopener">Maanmittauslaitoksen</a> ortokuvat 9/2024, CC BY 4.0, <a href="https://kartat.kapsi.fi/" target="_blank" rel="noopener">Kapsin</a> karttapalvelusta. Sää: <a href="https://www.ilmatieteenlaitos.fi/avoin-data" target="_blank" rel="noopener">Ilmatieteen laitos</a>, CC BY 4.0, muokattu. Puut, junamallit ja vaunujen värit ovat kuvitusta. Rata: <a href="https://vayla.fi/" target="_blank" rel="noopener">Väylävirasto</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.fi" target="_blank" rel="noopener">CC BY 4.0</a>, muokattu. <a href="https://github.com/hokkanent/raidelintu" target="_blank" rel="noopener">Lähdekoodi</a> ja <a href="licenses.txt" target="_blank">kirjastojen lisenssit</a>.</p>`);
    weather(); sheet.querySelector('[data-about]').onclick = () => $('#about').showModal();
    sheet.querySelectorAll('.seg button').forEach(b => (b.onclick = () => { o[b.parentNode.dataset.k] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); act.applyOptions(); count(); }));
    sheet.querySelectorAll('[data-c]').forEach(c => (c.onchange = () => { o[c.dataset.c] = c.checked; act.applyOptions(); count(); weather(); }));
  }
  /** Vallitseva sää asetuksen alle; tyhjä, kunnes havainnot on haettu. */
  function weather() { const p = mode === 'layers' && sheet.querySelector('[data-w]'); if (p) { const s = act.weatherText(); p.textContent = s && 'Nyt ' + s; p.hidden = !s; } }

  // Vihje kerran käynnillä, ensimmäiseen kyytiin noustessa. Junan vaihtaminen ei tuo sitä uudelleen.
  let hinted = false, fullTip = false, hornTip = false;
  const hint = () => { if (hinted || state.view !== 'chase') return; hinted = true; toast(`Voit liikuttaa näkymää ${matchMedia('(pointer: coarse)').matches ? 'sormella' : 'hiirellä'}.`); };
  // Vaakatilassa kyydin painikkeet häipyvät, kun ruutuun ei kosketa. Napautus tuo ne takaisin, katseen kääntäminen ei.
  let idleT; const wake = () => {
    document.body.classList.remove('idle'); clearTimeout(idleT);
    if (state.ride && LOW.matches) idleT = setTimeout(() => state.ride && sheet.hidden && !document.querySelector('button:focus-visible, .horn.on') && document.body.classList.add('idle'), 5000);
  };
  // Kuunnellaan valmista napautusta: painallus ei saa osua painikkeeseen, joka tuli vasta näkyviin.
  let from = null; addEventListener('pointerdown', e => (from = [e.clientX, e.clientY]), true);
  addEventListener('click', e => { if (!e.clientX || !from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 10) wake(); }); addEventListener('keydown', wake); LOW.addEventListener('change', wake);
  const fullName = () => ride.querySelector('.full')?.setAttribute('aria-label', isFull() ? 'Poistu koko ruudun tilasta' : 'Koko ruutu');
  new MutationObserver(fullName).observe(document.body, { attributeFilter: ['class'] });
  function rideUI() {
    hornUp(); wake(); const t = state.ride; ride.hidden = !t; if (!t) { ride.innerHTML = ''; leaveFull(); return; }
    ride.innerHTML = `<div class="r1">${badge(t)}<div class="nxt"><b></b><span></span></div><div class="spd"></div></div><div class="r2"><div class="seg">${[['chase', 'Ulkoa'], ['cab', 'Ohjaamo'], ['window', 'Vaunu']].map(([a, b]) => `<button data-v="${a}" aria-pressed="${state.view === a}">${b}</button>`).join('')}</div><button class="ic share" aria-label="Jaa juna">${SHARE}</button><button class="off">Poistu</button></div><button class="ic full ${nativeFull ? '' : 'own'}">${FULL}</button>${act.tiltSupported() ? `<button class="ic tilt" aria-label="Käännä katsetta puhelinta kallistamalla" aria-pressed="${state.tilt}" ${state.view === 'chase' ? 'hidden' : ''}>${TILT}</button>` : ''}<div class="cab" ${state.view === 'cab' ? '' : 'hidden'}><button class="ic wipe" aria-label="Tuulilasin pyyhkijät" aria-pressed="${state.wipers}">${WIPERS}</button>${hornSupported() ? `<button class="ic horn" aria-label="Äänitorvi">${HORN}</button>` : ''}</div>`;
    const full = ride.querySelector('.full'); fullName();
    full.onclick = e => {
      if (isFull()) return leaveFull(); // napautus tuo samalla painikkeet
      e.stopPropagation(); enterFull(); if (LOW.matches) { clearTimeout(idleT); document.body.classList.add('idle'); }
      if (!nativeFull && !standalone() && !fullTip) { fullTip = true; toast('Napauta ruutua, niin painikkeet palaavat. Selaimen palkit saat pois, kun avaat Raidelinnun Safarissa ja lisäät sen jakovalikosta Koti-valikkoon.', 9000); }
    };
    const tilt = ride.querySelector('.tilt'); if (tilt) tilt.onclick = async () => {
      const a = await act.toggleTilt(); tilt.setAttribute('aria-pressed', state.tilt);
      if (a === 'granted') toast('Kallista puhelinta, niin katse kääntyy.'); else if (a !== 'off') toast('Liiketunnistin ei ole käytössä. Sulje selain kokonaan ja avaa se uudelleen, niin lupaa voi pyytää uudestaan.');
    };
    const cab = ride.querySelector('.cab'), wipe = cab.querySelector('.wipe'), horn = cab.querySelector('.horn');
    wipe.onclick = () => wipe.setAttribute('aria-pressed', act.toggleWipers());
    if (horn) bindHorn(horn);
    ride.querySelector('.share').onclick = e => share(t, e.currentTarget);
    ride.querySelector('.off').onclick = () => { act.stopRide(); train(t); };
    ride.querySelectorAll('.seg button').forEach(b => (b.onclick = () => { state.view = b.dataset.v; if (tilt) tilt.hidden = state.view === 'chase'; hornUp(); cab.hidden = state.view !== 'cab'; if (!cab.hidden) primeHorn(); ride.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#toast').hidden = true; hint(); })); hudAt = 0; hud(); hint();
  }
  /** Torvi soi niin kauan kuin painiketta pidetään pohjassa. Näppäimistöllä ja ruudunlukijalla tulee yksi töräys. */
  function bindHorn(b) {
    const up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); hornUp(); wake(); };
    b.onpointerdown = e => { if (e.button) return; b.setPointerCapture(e.pointerId); b.classList.add('on'); hornDown(); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = up; b.oncontextmenu = e => e.preventDefault();
    b.onclick = e => {
      if (!e.detail) { hornDown(); setTimeout(hornUp, 700); }
      if (!hornTip && /iPhone|iPad/.test(navigator.userAgent)) { hornTip = true; toast('Pidä pohjassa, niin torvi soi pidempään. Jos ääntä ei kuulu, ota puhelimen äänetön tila pois.', 6000); }
    };
  }
  document.addEventListener('visibilitychange', () => document.hidden && hornUp());
  /** Puhelimen oma jakovalikko; jos sitä ei ole, linkki kopioidaan. */
  async function share(t, btn) {
    const url = shareUrl(t, new URL('.', location.origin + location.pathname).href);
    if (navigator.share) try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); } catch { toast('Kopiointi ei onnistunut. Voit kopioida linkin osoiteriviltä.'); return; }
    toast('Linkki kopioitu'); btn.innerHTML = CHECK; setTimeout(() => (btn.innerHTML = SHARE), 2000);
  }
  let hudAt = 0;
  function hud() {
    const now = performance.now(); if (now - hudAt < 500 || !state.ride) return; hudAt = now; const t = state.ride, n = act.nextStop(t);
    ride.querySelector('.spd').innerHTML = `${Math.round(t.motion.speedAt(Date.now() - (state.offset || 9000)) * 3.6)}<small>km/h</small>`;
    ride.querySelector('.nxt b').textContent = n ? sname(n.code) : t.rows.length ? 'Pääteasema' : 'Juna ' + t.num;
    const m = n && Math.max(0, Math.round(((n.est || n.sched) - Date.now()) / 6e4)); ride.querySelector('.nxt span').innerHTML = n ? `${n.dep ? 'lähtee' : 'perillä'} ${hm(n.est || n.sched)}${m <= 90 ? `, ${m} min` : ''} · ${late(act.delay(t))}` : esc(title(t));
  }
  const count = () => { const n = [...state.trains.values()].filter(act.visible).length; $('#count').textContent = `${n} junaa liikkeellä`; const v = mode === 'train' && sheet.querySelector('[data-v]'); if (v) v.textContent = Math.round(arg.speed) + ' km/h'; };
  let tt; function toast(m, ms = 4500) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => (e.hidden = true), ms); }
  $('#aboutX').onclick = () => $('#about').close(); $('#about').onclick = e => { if (e.target.id === 'about') $('#about').close(); };
  $('#searchBtn').onclick = () => (mode === 'search' ? close() : search()); $('#layersBtn').onclick = () => (mode === 'layers' ? close() : layers());
  addEventListener('keydown', e => { if ($('#about').open) return; if (e.key === 'Escape') state.ride ? ride.querySelector('.off').click() : close(); if (e.key === '/' && e.target.tagName !== 'INPUT') { e.preventDefault(); search(); } });
  return { train, station, close, count, toast, ride: rideUI, hud, weather, refresh: () => { if (mode === 'train') train(arg); if (state.ride) ride.querySelector('.badge').outerHTML = badge(state.ride); }, offline: () => ($('#count').textContent = 'Junatiedot eivät vastaa, yritetään uudelleen') };
}
