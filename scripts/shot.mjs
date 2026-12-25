import { chromium } from 'playwright-core';
const [url, out, w = 1500, h = 1000, wait = 'window.done'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => m.type() === 'error' && console.log('E', m.text())); p.on('pageerror', e => console.log('PE', e.message));
await p.goto(url); await p.waitForFunction(wait, null, { timeout: 60000 }); await p.screenshot({ path: out }); await b.close();
