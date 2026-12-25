// Käyttö: node scripts/drive.mjs <mobile|desktop> <skripti.mjs> ; skripti saa (page, shot)
import { chromium } from 'playwright-core';
const [mode, file] = process.argv.slice(2), m = mode === 'mobile', px = process.env.HTTPS_PROXY;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', proxy: px ? { server: px, bypass: '127.0.0.1' } : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: m ? { width: 390, height: 780 } : { width: 1280, height: 760 }, deviceScaleFactor: m ? 1.5 : 1, isMobile: m, hasTouch: m, locale: 'fi-FI' });
const p = await c.newPage(); const seen = new Set();
const log = x => { if (!seen.has(x)) { seen.add(x); console.log(x.slice(0, 400)); } };
p.on('console', q => ['error', 'warning'].includes(q.type()) && log(q.type() + ' ' + q.text())); p.on('pageerror', e => log('PE ' + (e.stack || e.message)));
p.on('requestfailed', r => log('RF ' + r.url().slice(0, 120) + ' ' + r.failure()?.errorText));
const kill = setTimeout(() => { console.log('AIKA'); process.exit(1); }, 85000);
try { await (await import(file)).default(p, async n => { await p.screenshot({ path: `/tmp/${n}.png`, timeout: 40000 }); console.log('kuva', n); }); } catch (e) { console.log('VIRHE', e.message.slice(0, 600)); }
clearTimeout(kill); await b.close();
