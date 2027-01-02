// The public page as a visitor meets it: node test/site.mjs <folder for pictures> <folder with puppeteer-core> [--share]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), [out, tools] = process.argv.slice(2), puppeteer = createRequire(tools + '/')('puppeteer-core'), chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => fs.existsSync(f)); fs.mkdirSync(out, { recursive: true });
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', zip: 'application/zip', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', jpg: 'image/jpeg' }, csp = /Content-Security-Policy: (.*)/.exec(fs.readFileSync(path.join(dist, '_headers'), 'utf8'))[1];
export const srv = http.createServer((q, s) => { let p = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.startsWith(dist) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!p.startsWith(dist) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[p.split('.').pop()] || 'application/octet-stream', 'Content-Security-Policy': csp }); fs.createReadStream(p).pipe(s); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}/`;
let bad = 0; const is = (n, a, b = true) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `  got ${JSON.stringify(a)?.slice(0, 300)}  want ${JSON.stringify(b)?.slice(0, 200)}`)); }, wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--lang=el', ...(process.env.CI ? ['--no-sandbox'] : [])] }), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); const shot = n => p.screenshot({ path: `${out}/${n}.png` });
const to = async s => { await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); }, s); await wait(1500); };

await p.setViewport({ width: 1366, height: 768 }); await p.goto(base, { waitUntil: 'networkidle0' }); await wait(700); await shot('s1-day'); const count = () => p.$eval('#count', e => e.textContent);
is('counts the house', /^\d+ συσκευές έχουν ίντερνετ$/.test(await count())); await p.click('#all'); await wait(700); is('the switch closes it', [await count(), await p.$eval('#all', e => e.getAttribute('aria-checked'))], ['Το σπίτι ησύχασε', 'false']); await shot('s2-off'); await p.click('#all'); await wait(300); is('and opens it', /έχουν/.test(await count()));
await p.evaluate(() => document.querySelector('#house [data-id="ps"] .hit').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await wait(200); is('one device alone', await p.$eval('#house [data-id="ps"]', e => e.classList.contains('cut'))); is('and says so', /PlayStation.*Χωρίς ίντερνετ/.test(await p.$eval('#tip', e => e.textContent)));
for (const [s, sky, cut] of [['study', 'dusk', 3], ['table', 'night', 6], ['bed', 'night', 11]]) { await to(`[data-scene="${s}"]`); is(`${s}: the hour and the devices`, await p.evaluate(() => [document.documentElement.className, document.querySelectorAll('#house .dev.cut').length]).then(([a, n]) => [a, s === 'bed' ? n > 6 : n]), [sky, s === 'bed' ? true : cut]); await shot('s3-' + s); }
await to('#install'); is('the morning comes back', await p.evaluate(() => document.documentElement.className), 'day'); await shot('s4-install'); await to('#works'); await shot('s5-works'); await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await wait(500); await shot('s6-end');
for (const u of ['', 'en/']) { await p.goto(base + u, { waitUntil: 'networkidle0' }); for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1024, 768], [1920, 1080]]) { await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await wait(450); is(`${u || 'el'} ${w}×${h} fits`, await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a')].filter(e => e.offsetParent && e.offsetHeight < 44).map(e => e.textContent.trim()), tiny: [...document.querySelectorAll('main *,header *,footer *')].filter(e => !e.closest('svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length, switch: (r => r.height > 60 && r.top > 0 && r.bottom < innerHeight)(document.querySelector('#all').getBoundingClientRect()), cutoff: [...document.querySelectorAll('h1,h2,h3,p,b,em,.s-btn')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').length })), { over: 0, small: [], tiny: 0, switch: true, cutoff: 0 }); if (!u || w === 390) await shot(`w${w}${u ? '-en' : ''}`); } }
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 }); await p.goto(base, { waitUntil: 'networkidle0' }); await to('[data-scene="table"]'); await shot('m-table'); await to('#install'); await shot('m-install'); await to('#works'); await shot('m-works');
{ // Interactive supported-router checker gives honest real-hardware vs simulation vs unsupported verdicts.
  await p.click('[data-rpick="Speedport Plus 2"]');
  is('router checker verifies Speedport on real hardware', /πραγματικό εξοπλισμό/.test(await p.$eval('#rCheckOut', e => e.textContent)));
  await p.click('[data-rpick="FRITZ!Box"]');
  is('router checker marks FRITZ as simulation-only', /προσομοίωση/.test(await p.$eval('#rCheckOut', e => e.textContent)));
  await p.click('[data-rpick="ZTE / Huawei"]');
  is('router checker honestly explains unsupported provider box', /Deco/.test(await p.$eval('#rCheckOut', e => e.textContent)));
}
await p.goto(base + 'demo/', { waitUntil: 'networkidle0' }); is('the remote opens with its invented house', await p.$$eval('#house [data-id]', e => e.length > 6)); const z = await fetch(base + 'download/diakoptis-windows.zip'); is('the download is there', [z.status, (await z.arrayBuffer()).byteLength > 1e5], [200, true]);
is('demo banner unmistakably marks simulated data', /Εικονικό σπίτι \(Demo\)|Sample house \(Demo\)/.test(await p.$eval('#demoBanner', e => e.textContent)));
is('Now / Next / Family strip is shown on Home', await p.$$eval('.now-strip .ns-item', l => l.length), 3);
{ // Live Study 2->5 paused: pause 2 study targets (if not already paused by night schedule), verify pause-reason badges, then run Study and confirm honest toast "3 νέες · 2 ήδη σε παύση".
  await p.evaluate(() => document.querySelector('#nav [data-tab="devices"]').click()); await wait(300);
  for (const id of ['ps', 'tab']) {
    const isChecked = await p.$eval(`[data-net="${id}"]`, e => e.getAttribute('aria-checked') === 'true');
    if (isChecked) { await p.evaluate(i => document.querySelector(`[data-net="${i}"]`).click(), id); await wait(350); }
  }
  is('paused device cards display explicit Manual/Schedule reason badges', await p.evaluate(() => document.querySelectorAll('.bdg.b-man, .bdg.b-sched, .bdg.b-lim').length >= 2), true);
  await p.evaluate(() => document.querySelector('#nav [data-tab="home"]').click()); await wait(250);
  await p.evaluate(() => document.querySelector('[data-scene="study"]').click());
  await p.waitForSelector('#toast:not([hidden])', { visible: true });
  await wait(350);
  const tMsg = await p.$eval('#toast', e => e.textContent);
  is('Study 2->5 toast reports 3 new and 2 already paused', /3 νέες.*2 ήδη σε παύση|3 new.*2 already paused/.test(tMsg), true);
  await p.evaluate(() => document.querySelector('#toast .undo')?.click()); await wait(350);
  await p.evaluate(() => document.querySelector('#nav [data-tab="schedules"]').click()); await wait(300);
  is('Schedules tab renders shared Weekly Family Rhythm calendar', await p.evaluate(() => !!document.querySelector('.rhythm-card .rhy-grid') && document.querySelectorAll('.rhy-row').length === 7), true);
  await p.evaluate(() => document.querySelector('#nav [data-tab="home"]').click()); await wait(250);
}
{ // Picking several devices: the search must never close anything by itself.
  const cut = () => p.$$eval('#house .dev.cut', l => l.length), was = await cut();
  await p.evaluate(() => document.querySelector('[data-batch]').click()); await p.waitForSelector('#batchSearch', { visible: true }); await p.evaluate(() => document.querySelector('#batchAll').click());
  await p.type('#batchSearch', 'play'); await p.keyboard.press('Enter'); await wait(900);
  is('Enter in the search closes nothing', [!!await p.$('dialog[open] #batchForm'), await cut() - was], [true, 0]);
  is('and says how many are out of sight', /\d/.test(await p.$eval('#batchInfo', e => e.textContent)));
  await p.keyboard.press('Escape'); await wait(200);
  is('Escape from batch dialog restores focus to trigger button', await p.evaluate(() => document.activeElement?.hasAttribute('data-batch')), true);
}
{ // Esc from the person dialog (+15m/+30m) restores keyboard focus to the trigger button.
  await p.evaluate(() => { const b = document.querySelector('[data-person="p-nikos"]'); b.focus(); b.click(); });
  await p.waitForSelector('dialog[open] [data-give="p-nikos"][data-min="15"]', { visible: true });
  await p.keyboard.press('Escape'); await wait(200);
  is('Escape from person (+15m) dialog restores focus', await p.evaluate(() => document.activeElement?.getAttribute('data-person')), 'p-nikos');
}
{ // Greek landing page in an English-preference browser still opens Greek demo.
  const ctx = await b.createBrowserContext(), enP = await ctx.newPage();
  await enP.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'language', { get: () => 'en-US' }); });
  await enP.goto(base, { waitUntil: 'networkidle0' });
  await Promise.all([enP.waitForNavigation({ waitUntil: 'networkidle0' }), enP.click('.s-go a.quiet')]);
  is('Greek landing opens Greek demo even on English browser', await enP.evaluate(() => document.documentElement.lang), 'el');
  await ctx.close();
}
{ // The same numbers give the same picture, so nothing is drawn again for no reason.
  const { makeTraffic } = await import('../web/traffic.js'), id = x => x, x = makeTraffic({ t: a => a[0], esc: id, lang: () => 0, I: {}, clock: id }), v = { at: 1, down: 300, up: 20, devices: [{ id: 'a', name: ['A'], online: true, measured: true, down: 300, up: 20 }] };
  x.track(v); is('live use is drawn once', x.home(v) === x.home(v));
}
if (process.argv.includes('--share')) { await p.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 }); await p.goto(base, { waitUntil: 'networkidle0' }); await p.addStyleTag({ content: '.s-top nav,.s-go{display:none!important}' }); await wait(900); await p.screenshot({ path: path.join(root, 'site/share.jpg'), type: 'jpeg', quality: 86 }); }
is('no errors on the pages', errs, []); await b.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
