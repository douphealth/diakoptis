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
const at = async m => { await p.evaluate(m => document.querySelector(`[data-at="${m}"]`).click(), m); await wait(2000); };
const to = async s => { await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); }, s); await wait(1500); };

await p.setViewport({ width: 1366, height: 768 }); await p.goto(base, { waitUntil: 'networkidle0' }); await wait(3000); await shot('s1-dusk'); const count = () => p.$eval('#count', e => e.textContent);
is('counts the house', /^\d+ συσκευές έχουν ίντερνετ$/.test(await count())); await p.click('#all'); await wait(700); is('the switch closes it', [await count(), await p.$eval('#all', e => e.getAttribute('aria-checked'))], ['Το σπίτι ησύχασε', 'false']); await shot('s2-off'); await p.click('#all'); await wait(300); is('and opens it', /έχουν/.test(await count()));
await p.evaluate(() => document.querySelector('#house [data-id="ps"] .hit').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await wait(200); is('one device alone', await p.$eval('#house [data-id="ps"]', e => e.classList.contains('cut'))); is('and says so', /PlayStation.*Χωρίς ίντερνετ/.test(await p.$eval('#tip', e => e.textContent)));
for (const [n, m, sky, cut] of [['study', 1020, 'day', 3], ['table', 1230, 'night', 6], ['bed', 1320, 'night', 9]]) { await at(m); is(`${n}: the hour and the devices`, await p.evaluate(() => [document.documentElement.className.split(' ')[0], document.querySelectorAll('#house .dev.cut').length]), [sky, cut]); await shot('s3-' + n); }
await at(1860); is('the morning opens everything', await p.evaluate(() => [document.documentElement.className, document.querySelectorAll('#house .dev.cut').length, document.querySelector('#clock').textContent]), ['dawn', 0, '07:00']);
await p.focus('#hour'); await p.keyboard.press('Home'); await wait(300); is('the hour moves with the keyboard', await p.evaluate(() => [document.querySelector('#clock').textContent, document.querySelector('#hour').getAttribute('aria-valuetext'), document.documentElement.className]), ['16:00', '16:00', 'day']);
{ // A sentence of one's own, read by the same parser as the app.
  const ask = async s => { await p.evaluate(() => { document.querySelector('#sayIn').value = ''; }); await p.type('#sayIn', s); await p.keyboard.press('Enter'); await wait(250); return p.evaluate(() => [document.querySelector('#heard').textContent, [...document.querySelectorAll('#shelf li.no')].map(e => e.dataset.thing)]); };
  await to('#say-it'); let r = await ask('κλείσε τις τηλεοράσεις για 1 ώρα'); is('a sentence closes what it names', [/τηλεοράσεις, ως τις \d\d:\d\d/.test(r[0]), r[1]], [true, ['tv1', 'tv2', 'box']]); await shot('s4-say');
  r = await ask('κλείσε το πλυντήριο'); is('a word it does not know closes nothing more', [/Δεν ξέρω/.test(r[0]), r[1]], [true, ['tv1', 'tv2', 'box']]);
  r = await ask('κλείσε όλα εκτός από τον εκτυπωτή'); is('protected things and the exception stay', ['plug', 'cam', 'pr'].some(x => r[1].includes(x)) || r[1].length !== 9, false); r = await ask('άνοιξε όλο το σπίτι'); is('and everything opens', r[1], []);
  await p.evaluate(() => document.querySelectorAll('.s-tries button')[2].click()); await wait(1500); is('an example writes itself and runs', await p.evaluate(() => [document.querySelector('#sayIn').value, /30 λεπτά ακόμα/.test(document.querySelector('#heard').textContent)]), ['Νίκος +30', true]);
}
{ // The child asks, the parent answers.
  await to('#away'); await shot('s5-phones'); const say = () => p.$eval('#kidSay', e => e.textContent); await p.click('[data-yes="15"]'); await wait(1100); is('only fifteen minutes', [/15 λεπτά ακόμα/.test(await say()), await p.$eval('#kidScr strong', e => e.textContent)], [true, '31 λεπτά']);
  await p.click('[data-kid]'); await wait(1100); is('asked again', /Περιμένουμε/.test(await say())); await p.click('[data-yes="0"]'); await wait(1100); is('not now', [/Όχι τώρα/.test(await say()), await p.$eval('#kidScr strong', e => e.textContent)], [true, '31 λεπτά']);
}
await to('#features'); await shot('s6-more'); is('the picture of the app is there', await p.$eval('.s-shot img', async e => { await e.decode().catch(() => {}); return e.naturalWidth > 500; })); await to('#works'); await shot('s7-works'); await to('#install'); await shot('s8-install'); await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await wait(500); await shot('s9-end');
await Promise.all(['', 'en/'].map(async u => { const p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + u, { waitUntil: 'networkidle0' }); for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1024, 768], [1920, 1080]]) { await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await wait(450); is(`${u || 'el'} ${w}×${h} fits`, await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a,summary')].filter(e => e.offsetParent && !e.closest('.s-shot') && e.offsetHeight < 44).map(e => e.textContent.trim()), tiny: [...document.querySelectorAll('main *,header *,footer *')].filter(e => !e.closest('svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length, switch: (r => r.height > 60 && r.top > 0 && r.bottom < innerHeight)(document.querySelector('#all').getBoundingClientRect()), cutoff: [...document.querySelectorAll('h1,h2,h3,p,b,em,.s-btn')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').length })), { over: 0, small: [], tiny: 0, switch: true, cutoff: 0 }); if (!u || w === 390) await p.screenshot({ path: `${out}/w${w}${u ? '-en' : ''}.png` }); } await p.close(); })); await p.bringToFront();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 }); await p.goto(base, { waitUntil: 'networkidle0' }); await to('#shelf'); await shot('m-shelf'); await to('#youScr'); await shot('m-you'); await to('#install'); await shot('m-install'); await to('#works'); await shot('m-works');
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
// Each forecast opens natively from the keyboard, changes nothing, and returns focus to its own button.
for (const lang of ['el','en']) {
  await p.goto(base+'demo/?lang='+lang, {waitUntil:'networkidle0'});
  const selector='[data-scene-preview="study"]';
  await p.waitForSelector(selector,{visible:true});
  await p.focus(selector); await p.keyboard.press('Enter'); await p.waitForSelector('#scene-proof .proof-list');
  is('read-only scene preview '+lang,await p.$eval('#scene-proof', (e,l)=>e.textContent.includes(l==='el'?'Εικονικό σπίτι':'Sample house') && !!e.querySelector('li') && !e.querySelector('[data-scene]'),lang));
  await p.keyboard.press('Escape');
  is('focus restored '+lang,await p.evaluate(q=>document.activeElement?.matches(q),selector));
}
await p.goto(base+'demo/', {waitUntil:'networkidle0'});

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
if (process.argv.includes('--share')) { // The pictures of the page itself: the one that is shared, and the app on a computer and on a phone.
  await p.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 }); await p.goto(base, { waitUntil: 'networkidle0' }); await p.addStyleTag({ content: '.s-top nav,.s-go,.s-time{display:none!important}.s-hero{--bar:0px!important}' }); await wait(3200); await p.screenshot({ path: path.join(root, 'site/share.jpg'), type: 'jpeg', quality: 86 });
  for (const l of ['el', 'en']) for (const [n, w, h, q] of [['', 1280, 800, 1.5], ['-phone', 390, 700, 2]]) { await p.setViewport({ width: w, height: h, deviceScaleFactor: q }); await p.goto(`${base}demo/?lang=${l}`, { waitUntil: 'networkidle0' }); await p.evaluate(() => { localStorage.setItem('diakoptis.theme', 'day'); }); await p.reload({ waitUntil: 'networkidle0' }); await p.addStyleTag({ content: '#demoBanner{display:none!important}' }); await wait(1500); await p.screenshot({ path: path.join(root, `site/app-${l}${n}.webp`), type: 'webp', quality: 82 }); }
}
is('no errors on the pages', errs, []); await b.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
