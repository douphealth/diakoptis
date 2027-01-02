// A person's walk through the real screen and the real program, in front of a make-believe Speedport with a Deco behind it.
//   node test/screen.mjs <folder for pictures> <folder with puppeteer-core>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fakeSpeedport } from './fake-speedport.mjs';
import { fakeDeco } from './fake-deco.mjs';
import { Speedport } from '../src/router/speedport.mjs';
import { Deco } from '../src/router/deco.mjs';
import { Home } from '../src/home.mjs';
import { Keep } from '../src/keep.mjs';
import { serve } from '../src/server.mjs';

const [out, tools] = process.argv.slice(2), puppeteer = createRequire(path.resolve(tools) + '/')('puppeteer-core');
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(f => fs.existsSync(f)); fs.mkdirSync(out, { recursive: true });
let bad = 0; const is = (n, a, b = true) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `  got ${JSON.stringify(a)?.slice(0, 220)}  want ${JSON.stringify(b)?.slice(0, 220)}`)); };
const wait = ms => new Promise(r => setTimeout(r, ms)), NS = 'BC:CE:25:10:20:25', TV = '60:35:73:10:20:3B', PC = '02:11:22:33:44:55', X14 = 'A2:00:00:00:00:02', AWAY = 'A2:00:00:00:00:09', dash = m => m.replace(/:/g, '-');
const sp = await fakeSpeedport({ hosts: [{ mac: '84:D8:1B:10:20:6D', ip: '192.168.1.244', name: 'decoMeshM4R' }, { mac: X14, ip: '192.168.1.6', name: 'Xiaomi-14T' }] });
const dc = await fakeDeco({ clients: [{ mac: dash(NS), ip: '192.168.68.103', name: 'Nintendo Switch', client_type: 'game_console', down_speed: 900, up_speed: 9, connection_type: ['band5'] }, { mac: dash(TV), ip: '192.168.68.106', name: 'MiTV', client_type: 'tv', down_speed: 1450, up_speed: 22, connection_type: ['band5'] }, { mac: dash(PC), ip: '192.168.68.108', name: 'LAPTOP', client_type: 'pc', down_speed: 230, up_speed: 40, connection_type: ['band5'] }], nodes: [{ mac: '84-D8-1B-10-20-6C', device_ip: '192.168.68.1', nickname: 'living_room', device_model: 'M4R', role: 'master', group_status: 'connected' }, { mac: '6C-5A-B0-10-20-2C', device_ip: '192.168.68.250', nickname: 'bedroom', device_model: 'M4R', role: 'slave', group_status: 'connected' }] });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-walk-')), keep = new Keep(dir), me = { ip: '192.168.68.108', mac: PC, router: '192.168.68.1' };
keep.d.devices[AWAY] = { ip: '192.168.1.60', rn: 'OnePlus-7T', via: 'main', seen: Date.now() - 36e5, first: 1 };
const near = [['192.168.68.1', '84:D8:1B:10:20:6C', { deco: true, upnp: { model: 'M4R' } }], ['192.168.68.103', NS, {}], ['192.168.68.106', TV, { upnp: { maker: 'Xiaomi', model: 'MiTV-AESP0' }, lg: true }]];
const find = async () => ({ primary: { host: '192.168.1.1', name: 'Speedport Plus 2', kind: 'speedport', box: new Speedport('127.0.0.1', { port: sp.port, plain: true }) }, mesh: { host: '192.168.68.1', name: 'TP-Link Deco', kind: 'deco', box: new Deco('127.0.0.1', { port: dc.port }) }, doubleNat: true, behind: false, between: 'TP-Link Deco' });
const home = new Home(keep, { makers: { '84D81B': 'TP-Link', '6C5AB0': 'TP-Link', BCCE25: 'Nintendo' }, where: async () => me,  find, poke: async () => {}, ping: async () => 5, scan: async () => new Map(near.map(([ip, mac, hints]) => [ip, { ip, mac, hints }])), table: async () => new Map(near.map(([ip, m]) => [ip, m])) });
let tests = 0;
const probe = async (signal, report) => {
  tests++;
  report({ stage: 'down', ping: 18 });
  if (tests === 1) await new Promise((ok, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }));
  return { down: 124.5, up: 20.1, ping: 18 };
};
const srv = serve(home, keep, { port: 0, phonePort: 0, relay: '', measure: probe, filter: async () => ({ state: 'partial', router: 'on', pc: 'off' }), lan: () => '127.0.0.1', notes: { tell: async () => {}, phone: { on: false } } }), port = await srv.listen(); await home.start(); const url = `http://127.0.0.1:${port}/`;
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--lang=el', ...(process.env.CI ? ['--no-sandbox'] : [])] }), errs = [];
const open = async (w, h, extra = {}) => { const c = await b.createBrowserContext(), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/409/.test(m.text())) errs.push(m.text()); }); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, ...extra }); return p; };
const p = await open(390, 844, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const txt = s => p.$eval(s, e => e.textContent.trim()).catch(() => null), until = async (f, a, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(60); } return false; };
const tap = async s => { try { await p.$eval(s, e => e.scrollIntoView({ block: 'center' })); await wait(80); await p.evaluate(q => document.querySelector(q).click(), s); } catch (e) { is('can press ' + s, e.message); } }, shot = n => p.screenshot({ path: `${out}/${n}.png` });
const go = async n => { await p.evaluate(n => document.querySelector(`#nav [data-tab="${n}"]`).click(), n); await until(n => document.body.dataset.at === n, n); };
const type = async (s, v) => { await p.$eval(s, e => { e.value = ''; }); await p.type(s, v); };

await p.goto(url, { waitUntil: 'domcontentloaded' });
is('names the router at once', await until(() => /Speedport Plus 2/.test(document.querySelector('.chain')?.textContent)));
is('and the Deco with its model', await until(() => /Deco M4R/.test(document.querySelector('.chain')?.textContent)));
await until(() => !!document.querySelector('#pw')); await tap('#eye');
home.mesh.found && await p.evaluate(() => 0);
await home.login('Label-Pass1!', false, 'admin', 'primary');
is('asks for the one password that is missing', await until(() => /ξεκλείδωσε το Deco/i.test(document.querySelector('#login h2')?.textContent))); is('and says which step this is', await until(() => document.querySelector('#login .two-steps')?.textContent === 'Βήμα 2 από 2'));
await go('devices'); is('shows who is home before that', await until(i => !!document.querySelector(`#house [data-id="${i}"]`), NS)); is('without pretending to control it', [await p.$(`[data-net="${NS}"]`), !!await p.$(`[data-row="${NS}"] [data-unlock]`)], [null, true]); await go('home');
await wait(600); await shot('1-unlock');
await type('#pw', 'wifi-key'); await tap('#login button.btn'); is('a wrong password is explained', await until(() => /χωρίς κωδικό/.test(document.querySelector('.why')?.textContent)));
await type('#pw', 'let-me-in'); await tap('#keep'); await tap('#login button.btn'); await until(() => !document.querySelector('#login')); await go('devices'); is('everything unlocked', await until(i => !document.querySelector('#login') && !!document.querySelector(`[data-net="${i}"]`), NS)); await go('home');
is('two Wi-Fi points', await until(() => /2 σημεία/.test(document.querySelector('.chain')?.textContent))); await wait(500); await p.evaluate(() => scrollTo(0, 0)); await shot('2-in');

// Start and stop a test, compare the two routers, choose two devices, and preview a plan.
{
  const close = async () => { await tap('dialog [data-x]'); await wait(100); };
  await tap('#traffic [data-speed]');
  is('opening the test sends no data', [tests, /Cloudflare/.test(await txt('dialog'))], [0, true]);
  await tap('#testAction');
  is('can stop a running test', await until(() => /Διακοπή/.test(document.querySelector('#testAction')?.textContent)));
  await tap('#testAction');
  is('no invented result after stopping', await until(() => /Σταμάτησες/.test(document.querySelector('#testStats')?.textContent)));
  await tap('#testAction');
  is('measured download, upload and latency', await until(() => /124,5.*20,1.*18/s.test(document.querySelector('.test-metrics')?.textContent)));
  await shot('2a-speed'); await close();
  await tap('[data-traffic]');
  is('two directions on Deco only', await until(([tv, phone]) => !!document.querySelector(`[data-row="${tv}"] .rates-now`) && !document.querySelector(`[data-row="${phone}"] .rates-now`), [TV, X14]));
  await tap(`[data-card="${X14}"]`);
  is('no false zero on the Speedport', /δεν δίνει μέτρηση/.test(await txt('#cFlow')));
  await close(); await tap(`[data-card="${TV}"]`); await tap('[data-schedule-device]');
  is('per-device schedule pre-selected', await p.$$eval('#schScopePick :checked', l => l.map(c => c.value)), [TV]);
  await close(); await tap('[data-by="room"]'); await go('home');
  await tap('[data-batch]');
  is('no switch for this computer', await p.$(`#batchForm [value="${PC}"]`), null);
  await tap(`#batchForm [value="${NS}"]`); await tap(`#batchForm [value="${X14}"]`); await tap('#batchForm .btn');
  is('only the two chosen devices paused for 30 minutes', await until(() => !!document.querySelector('.undo') && /2 συσκευές/.test(document.querySelector('#toast').textContent)) && [sp.state.rules.map(r => r.mac), [...dc.state.blocked.keys()], Math.round((keep.d.until[NS] - Date.now()) / 6e4)], [[X14], [dash(NS)], 30]);
  await tap('.undo');
  is('the group is restored on both routers', await until(() => !document.querySelector('[data-all][aria-checked=false]') && !document.querySelector('#next [data-open-now]')) && !sp.state.rules.length && !dc.state.blocked.size);
  await go('schedules'); await tap('[data-sched-tpl="tpl-study"]'); await tap('[data-days="2"]');
  is('templates wait for review and weekends take one tap', [keep.d.schedules.length, await p.$$eval('input[name=dy]:checked', l => l.map(c => c.value))], [0, ['6', '0']]);
  await p.$eval('#schStart', i => { i.value = '22:30'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  is('overnight preview', await p.$$eval('#schPreview .day-track i', l => l.length), 2);
  await shot('2b-review');
  await p.$eval('#schEnd', i => { i.value = '22:30'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  is('identical times are blocked', await p.$eval('#schForm button.btn', b => b.disabled));
  await close(); await go('home');
}
await tap('.rm-card [data-roomcut="hall"]'); is('a room closes', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'false' && /μέχρι να το ανοίξεις/.test(document.querySelector('.rm-card.is-cut')?.textContent)));
is('also for the one who is out', await until(() => true) && await (async () => { for (let i = 0; i < 80 && sp.state.rules.length < 2; i++) await wait(60); return sp.state.rules.map(r => r.mac).sort(); })(), [X14, AWAY].sort());
await p.$eval('#rooms', e => e.scrollIntoView({ block: 'start' })); await wait(300); await shot('3-room'); await p.reload({ waitUntil: 'domcontentloaded' }); is('still closed after opening the page again', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'false'));
await tap('.rm-card [data-roomcut="hall"]'); is('and opens', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'true')); await (async () => { for (let i = 0; i < 80 && sp.state.rules.length; i++) await wait(60); })(); is('no rule left behind', sp.state.rules, []);
await go('devices'); await tap(`[data-net="${NS}"]`); is('one device closes', await until(i => /μέχρι να την ανοίξεις/.test(document.querySelector(`[data-row="${i}"] .st`)?.textContent), NS)); is('on the Deco', [...dc.state.blocked.keys()], [dash(NS)]);
sp.state.hosts.push({ mac: NS, ip: '192.168.1.77', name: 'Nintendo Switch' }); await (async () => { for (let i = 0; i < 160 && !sp.state.rules.length; i++) await wait(60); })(); is('cannot slip through the other Wi-Fi', sp.state.rules.map(r => r.mac), [NS]); sp.state.hosts.pop();
await tap('.undo'); is('undo opens it everywhere', await until(i => !document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut'), NS)); await wait(200); is('both routers clean', [sp.state.rules.length, dc.state.blocked.size], [0, 0]);
await p.$eval(`[data-net="${NS}"]`, e => e.scrollIntoView({ block: 'center' })); await wait(150); { const r = await p.$eval(`[data-net="${NS}"]`, e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await p.mouse.move(...r); await p.mouse.down(); home.edit(NS, { name: 'Switch' }); await wait(350); await p.mouse.up(); }
is('a press counts even if news arrives under the finger', await until(i => document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut') && /^Switch$/.test(document.querySelector(`[data-row="${i}"] b`).textContent), NS)); home.edit(NS, { name: '' }); await wait(200); await tap(`[data-net="${NS}"]`); await until(i => !document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut'), NS); for (let i = 0; i < 80 && dc.state.blocked.size; i++) await wait(60);
await go('home'); await tap('.master-card [data-all]'); is('the whole house closes', await until(() => /ησύχασε/.test(document.querySelector('#headline').textContent))); await wait(500); await p.evaluate(() => scrollTo(0, 0)); await shot('4-quiet'); await (async () => { for (let i = 0; i < 80 && sp.state.rules.length < 2; i++) await wait(60); })();
await tap('.master-card [data-all]'); await go('devices'); is('and opens', await until(() => !!document.querySelector('.row') && !document.querySelector('.row.cut'))); await wait(300); is('nothing left closed', [sp.state.rules.length, dc.state.blocked.size, Object.keys(keep.d.held).length], [0, 0, 0]);
await tap(`[data-card="${NS}"]`); await until(() => document.querySelector('dialog').open); await wait(300); await shot('5-card'); await type('#eName', 'Switch του Νίκου'); await p.select('#eRoom', 'living'); await tap('#cEdit .btn[style]'); is('own name and room', await until(i => document.querySelector(`[data-g="living"] [data-row="${i}"] b`)?.textContent === 'Switch του Νίκου', NS));
await tap('#langBtn'); is('English', await until(() => /devices are online/.test(document.querySelector('#headline').textContent))); await tap('#langBtn');
await go('home'); await tap('.hop[data-tab="router"]'); is('the router page opens from the picture', await until(() => /Τα routers του σπιτιού/.test(document.querySelector('#workspace').textContent))); is('the list of what is ready counts right', await p.evaluate(() => { const l = document.querySelector('#readyList'), done = l.querySelectorAll('.is-done').length, todo = [...l.querySelectorAll('.is-todo')]; return [l.querySelector('h3 span').textContent === `${done} / ${done + todo.length}`, done >= 2, todo.every(e => e.querySelector('button'))]; }), [true, true, true]); await wait(700); await shot('6-router');
// The rooms of this home, and an order in words.
await tap('[data-set="rooms"]'); await until(() => !!document.querySelector('#rForm')); await tap('[data-room-add]'); await until(() => document.querySelectorAll('.room-list li').length === 7); await type('[data-room-name="6"]', 'Σοφίτα'); await p.select('[data-room-look="6"]', 'office'); await wait(200); is('the name stays when the picture changes', await p.$eval('[data-room-name="6"]', e => e.value), 'Σοφίτα'); await shot('6b-rooms'); await tap('#rForm .btn:not(.quiet)'); is('a seventh room', await until(() => /Σοφίτα/.test(document.querySelector('#house').textContent))); is('kept by the program', keep.d.rooms.length, 7);
await go('home'); await type('#say', 'κλεισε switch για 1 ωρα'); is('the order is understood before anything happens', [await until(() => /Κλείνω: Switch του Νίκου/.test(document.querySelector('.order-do')?.textContent)), dc.state.blocked.size], [true, 0]); await shot('6c-order'); await tap('[data-order="go"]'); await (async () => { for (let i = 0; i < 80 && !(dc.state.blocked.size && keep.d.until[NS]); i++) await wait(60); })(); is('and done', [[...dc.state.blocked.keys()], Math.round((keep.d.until[NS] - Date.now()) / 6e4)], [[dash(NS)], 60]);
await type('#say', 'κλεισε το διαστημοπλοιο'); is('an unknown word closes nothing', [await until(() => /Δεν ξέρω/.test(document.querySelector('.order-note')?.textContent)), await p.$('[data-order="go"]'), dc.state.blocked.size], [true, null, 1]); await type('#say', 'ανοιξε switch'); await until(() => /Ανοίγω/.test(document.querySelector('.order-do')?.textContent)); await tap('[data-order="go"]'); for (let i = 0; i < 80 && dc.state.blocked.size; i++) await wait(60); is('and open again', [dc.state.blocked.size, sp.state.rules.length], [0, 0]);

// Open for a while, close in a while, what comes next, undo, a schedule in words, what was noticed, the story of a device.
{
  const held = () => Object.keys(keep.d.held), done = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(50); } return false; };
  await go('devices'); await tap(`[data-net="${NS}"]`); await done(() => dc.state.blocked.size); await tap(`[data-card="${NS}"]`); await until(() => !!document.querySelector('[data-time="open"]')); is('says why it is closed', await until(() => /Κλειστό από τις .*μέχρι να το ανοίξεις/.test(document.querySelector('dialog').textContent)));
  await tap('[data-time="open"][data-m="60"]'); is('opens for one hour', [await done(() => !dc.state.blocked.size && keep.d.ends[NS]?.free), await until(() => /Μετά κλείνει πάλι/.test(document.querySelector('dialog').textContent))], [true, true]); await wait(250); await shot('6d-openfor');
  await tap('.story summary'); is('the story of the week', await until(() => document.querySelectorAll('.story .wk-col').length === 7 && document.querySelectorAll('.events li').length > 1)); await tap('.undo'); is('undo closes it again', await done(() => dc.state.blocked.size === 1 && !keep.d.ends[NS]), true); await tap('dialog [data-x]');
  await tap(`[data-net="${NS}"]`); await done(() => !dc.state.blocked.size); await tap(`[data-card="${TV}"]`); await until(() => !!document.querySelector('[data-time="in"]')); await tap('[data-time="in"][data-m="10"]'); is('closes in ten minutes', await done(() => Math.round((keep.d.ends[TV]?.at - Date.now()) / 6e4) === 10)); await tap('dialog [data-x]'); await go('home');
  is('and says so', await until(() => /Κλείνει:/.test(document.querySelector('#next')?.textContent))); await p.$eval('#next', e => e.scrollIntoView({ block: 'center' })); await shot('6e-next'); await tap('#next [data-stay]'); is('cancelled from there', [await done(() => !keep.d.ends[TV]), dc.state.blocked.size], [true, 0]);
  await type('#say', 'κλεισε switch καθε βραδυ απο τις 10 μεχρι τις 7'); is('a schedule in words', await until(() => /Πρόγραμμα: Switch του Νίκου/.test(document.querySelector('.order-do')?.textContent))); await tap('[data-order="go"]'); await done(() => keep.d.schedules.length); is('kept', keep.d.schedules.map(s => [s.start, s.end, s.days.length, s.target.ids]), [['22:00', '07:00', 7, [NS]]]);
  await go('schedules'); await until(() => !!document.querySelector('.tonight [data-skip]')); await tap('.tonight [data-skip]'); is('not this time', [await done(() => home.view().schedules[0].next?.skip), await until(() => /δεν ισχύει/.test(document.querySelector('.tonight')?.textContent))], [true, true]); await shot('6f-schedule');
  await tap('[data-sched-del]'); await done(() => !keep.d.schedules.length); await until(() => !!document.querySelector('.undo')); await tap('.undo'); is('a deleted schedule comes back', await done(() => keep.d.schedules.length === 1), true); home.deleteSchedule(keep.d.schedules[0].id); await done(() => !dc.state.blocked.size);
  const eve = n => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(23, 0, 0, 0); return +d; }; keep.d.habits = { [TV]: [1, 2, 3].map(eve) }; home.habit.seen = null; home.push(); await go('home'); is('what was noticed', await until(() => /Τις 3 από τις τελευταίες μέρες/.test(document.querySelector('.hint-card')?.textContent))); await p.$eval('.hint-card', e => e.scrollIntoView({ block: 'center' })); await shot('6g-hint');
  await tap('[data-hint="yes"]'); is('done with one press', [await done(() => keep.d.schedules.length === 1), await until(() => !document.querySelector('.hint-card'))], [true, true]); is('for that device', [keep.d.schedules[0].start, keep.d.schedules[0].target.ids], ['23:00', [TV]]); home.deleteSchedule(keep.d.schedules[0].id); await done(() => !held().length && !dc.state.blocked.size && !sp.state.rules.length); is('nothing left closed after that', [held(), dc.state.blocked.size], [[], 0]);
}

// The first two minutes, then a child with a daily time, a child's own page, a question and an answer.
await p.evaluate(() => scrollTo(0, 0)); is('the guide is offered', await until(() => /σε 2 λεπτά/.test(document.querySelector('#guide').textContent))); await tap('[data-guide="go"]'); await until(() => !!document.querySelector('#gName')); await type('#gName', 'Νίκος'); await tap('#gAdd .btn'); is('a person is added', await until(() => /Νίκος/.test(document.querySelector('dialog .mini-rows')?.textContent))); await tap('[data-guide="kid"]'); await until(() => document.querySelector('[data-guide="kid"]')?.classList.contains('sel')); await shot('7-guide'); await tap('[data-guide="devices"]');
let steps = 0; for (; steps < 12 && await until(() => !!document.querySelector('#gCall'), 0, 1200); steps++) { const n = await txt('.gdev b'); await tap(/Switch/.test(n) ? '[data-guide="who"]:not([data-id=""])' : '[data-guide="who"][data-id=""]'); await until(() => document.querySelector('[data-guide="save"]')?.disabled === false); if (!steps) await shot('8-guide'); await tap('[data-guide="save"]'); await until(m => document.querySelector('.gdev b')?.textContent !== m, n); }
is('every device once', steps, 4); is('then the time', await until(() => !!document.querySelector('[data-guide="limon"]'))); await tap('[data-guide="limon"]'); await until(() => !!document.querySelector('[data-guide="lim"]')); await tap('[data-guide="lim"][data-k="week"][data-d="-1"]'); is('one step less', await until(() => /1ω 30λ/.test(document.querySelector('.step output')?.textContent))); await tap('[data-guide="end"]'); await until(() => /έτοιμο/.test(document.querySelector('.gend')?.textContent)); await tap('.gend .btn'); await wait(300);
const kidP = keep.d.people[0]; is('kept by the program', [kidP.name, kidP.kid, kidP.limit, keep.d.devices[NS].owner === kidP.id, keep.d.prefs.guideDone, keep.d.devices[TV].sorted], ['Νίκος', true, { on: true, week: 90, weekend: 180 }, true, true, true]); is('the guide leaves', await until(() => !document.querySelector('#guide').firstChild));
await p.$eval('#family', e => e.scrollIntoView({ block: 'center' })); await shot('9-family'); await tap('[data-person]'); await until(() => !!document.querySelector('#pfNow .now')); await shot('10-person');
await tap('[data-kid-link]'); const klink = await (async () => { await until(() => !!document.querySelector('.qr svg')); return txt('dialog .ltr'); })().catch(() => ''); is('a link for the child', /\/kid\.html#[\w-]{16,}$/.test(klink || ''), true); await shot('11-kid-link'); await tap('dialog [data-x]');
const kid = await open(390, 844, { isMobile: true, hasTouch: true }), kUntil = async (f, a, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await kid.evaluate(f, a).catch(() => false)) return true; await wait(60); } return false; }; await kid.goto(klink, { waitUntil: 'domcontentloaded' }); is('the child sees the time', await kUntil(() => /ακόμα για σήμερα/.test(document.querySelector('#kid').textContent)));
home.family.home.keep.d.time[Object.keys(keep.d.time).sort().at(-1)].p[kidP.id] = 11000; await home.runSchedules(); is('time over: the console closes', [...dc.state.blocked.keys()], [dash(NS)]); is('the child is told', await kUntil(() => /τελείωσε/.test(document.querySelector('#kid').textContent))); await kid.screenshot({ path: `${out}/12-kid.png` });
await kid.click('[data-open]'); await kUntil(() => !!document.querySelector('[data-w="game"]')); await kid.click('[data-w="game"]'); is('no scrolling to send', await kid.evaluate(() => document.querySelector('[data-send]').getBoundingClientRect().bottom <= innerHeight)); await kid.screenshot({ path: `${out}/13-kid.png` }); await kid.click('[data-send]'); is('the child waits', await kUntil(() => /Περιμένουμε/.test(document.querySelector('#kid').textContent)));
await p.evaluate(() => scrollTo(0, 0)); is('the parent is asked', await until(() => /30 λεπτά ακόμα;/.test(document.querySelector('.ask-card')?.textContent) && /^\(1\)/.test(document.title))); await shot('14-ask'); await tap('.ask-card .yes'); is('yes opens it', await until(() => !document.querySelector('.ask-card') && !document.querySelector('.fam.is-cut'))); is('on the router too', dc.state.blocked.size, 0); is('and the child sees yes', await kUntil(() => /Ναι!/.test(document.querySelector('#kid').textContent)));
await kid.evaluate(() => fetch('api/do', { method: 'POST', headers: { 'X-Home': '1', 'X-Key': localStorage.getItem('diakoptis.kid') }, body: '{"act":"net","ids":[],"on":true}' }).then(r => window.no = r.status)); await wait(150); is('and can do nothing else', await kid.evaluate(() => window.no), 400);
// Kid task failure shows "Δεν στάλθηκε" and an enabled "Ξανά" retry button instead of staying stuck disabled.
{
  const { id: tid } = home.family.saveTask({ pid: kidP.id, name: 'Διάβασμα', minutes: 15 });
  await kUntil(id => !!document.querySelector(`[data-task="${id}"]`), tid);
  await kid.evaluate(() => { const orig = window.fetch; window.fetch = async (u, o) => { if (String(u).includes('api/do') && String(o?.body || '').includes('taskDone')) { window.fetch = orig; throw new Error('offline'); } return orig(u, o); }; });
  await kid.click(`[data-task="${tid}"]`);
  is('kid task failure shows message and enabled retry button', await kUntil(id => { const btn = document.querySelector(`[data-task="${id}"]`); return !!btn && !btn.disabled && /Ξανά/.test(btn.textContent) && /Δεν στάλθηκε/.test(document.querySelector('.k-tasks')?.textContent || ''); }, tid));
  await kid.click(`[data-task="${tid}"]`);
  is('kid task retry sends successfully', await kUntil(() => /Περιμένει/.test(document.querySelector('.k-tasks')?.textContent || '')));
  home.family.deleteTask(tid);
}
errs.splice(0, errs.length, ...errs.filter(e => !/400/.test(e))); await kid.close();
// Filter check disagreement shows router vs computer separately and does not claim whole-home protection.
await go('router'); await tap('[data-ph-filter]'); await tap('[data-ph-check]');
is('filter disagreement shows honest warning and both checks', await until(() => { const d = document.querySelector('dialog[open]')?.textContent || ''; return /Η προστασία δεν επιβεβαιώθηκε σε όλες τις συσκευές/.test(d) && /Ενεργό/.test(d) && /Ανενεργό/.test(d); }));
await tap('dialog [data-x]'); await go('home');
// A person who was deleted by mistake comes back with everything that was theirs.
{
  const done = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(50); } return false; };
  const plan = home.saveSchedule({ name: 'Ύπνος', start: '03:10', end: '03:20', target: { people: [kidP.id] } }); await until(() => !!document.querySelector('#family [data-person]')); await tap('#family [data-person]'); await until(() => !!document.querySelector('dialog [data-person-edit]')); await tap('dialog [data-person-edit]'); await until(() => !!document.querySelector('#pDel')); await tap('#pDel');
  is('a person is deleted', [await done(() => !keep.d.people.length), keep.d.schedules[0].target.people], [true, []]); await until(() => /Διαγράφηκε/.test(document.querySelector('#toast')?.textContent)); await tap('.undo'); is('and comes back whole', [await done(() => keep.d.people.length === 1 && keep.d.schedules[0].target.people.length === 1), keep.d.people[0].limit.on, keep.d.devices[NS].owner === kidP.id], [true, true, true]); home.deleteSchedule(plan.id);
  // One window after another, long after a message has gone: messages still work.
  await go('devices'); await tap(`[data-card="${NS}"]`); await until(() => document.querySelector('dialog').open); await p.evaluate(() => { document.querySelector('dialog').append(document.querySelector('#toast')); document.querySelector('#toast').hidden = true; }); await tap('dialog [data-x]'); await go('home'); await tap('#family [data-person]'); await until(() => !!document.querySelector('dialog [data-person-edit]')); await tap('dialog [data-person-edit]'); await wait(200); is('messages survive every window', await p.evaluate(() => !!document.querySelector('#toast'))); await tap('dialog [data-x]'); await wait(200);
}
// A Wi-Fi point goes off.
dc.nodes[1].group_status = 'disconnected'; for (let i = 0; i < 2; i++) { home.spotsAt = 0; await home.refresh(); await wait(400); } is('says which point is off', await until(() => /Deco «bedroom» δεν λειτουργεί/.test(document.querySelector('#alerts').textContent) && /1 από 2 σημεία/.test(document.querySelector('.chain').textContent))); await shot('15-spot'); await tap('[data-spot-ok]'); is('and keeps quiet once told', await until(() => !document.querySelector('[data-spot-ok]') && !/από/.test(document.querySelector('.chain').textContent))); dc.nodes[1].group_status = 'connected';
const size = async ([w, h, tab]) => { const q = await open(w, h, w < 640 ? { isMobile: true, hasTouch: true } : {}); await q.goto(url, { waitUntil: 'domcontentloaded' }); await q.waitForSelector('.rm-card'); await q.evaluate(n => document.querySelector(`#nav [data-tab="${n}"]`).click(), tab); await wait(700); const r = await q.evaluate(w => ({ over: document.documentElement.scrollWidth - w, wide: [...document.querySelectorAll('body *')].filter(e => !e.closest('svg') && e.getBoundingClientRect().right > w + 1 && getComputedStyle(e.parentElement).overflowX === 'visible').map(e => e.id + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)).slice(0, 6), small: w < 640 ? [...document.querySelectorAll('button,input,select,summary')].filter(e => e.offsetParent && e.type !== 'checkbox' && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.className + e.textContent.slice(0, 20) + e.offsetWidth + 'x' + e.offsetHeight) : [], tiny: [...document.querySelectorAll('body *')].filter(e => !e.closest('svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.className) }), w); is(`${w}×${h} ${tab} fits`, r, { over: 0, wide: [], small: [], tiny: [] }); await q.screenshot({ path: `${out}/w${w}-${tab}.png` }); await q.close(); };
await Promise.all([[320, 640, 'devices'], [320, 640, 'home'], [320, 640, 'router'], [390, 844, 'schedules'], [768, 1024, 'devices']].map(size)); await Promise.all([[844, 390, 'devices'], [390, 844, 'router'], [1024, 768, 'router'], [1440, 900, 'home'], [1920, 1080, 'schedules']].map(size));
is('no errors on the page', errs, []); await b.close(); srv.close(); home.stop(); sp.close(); dc.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
