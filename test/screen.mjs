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
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f)); fs.mkdirSync(out, { recursive: true });
let bad = 0; const is = (n, a, b = true) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `  got ${JSON.stringify(a)?.slice(0, 220)}  want ${JSON.stringify(b)?.slice(0, 220)}`)); };
const wait = ms => new Promise(r => setTimeout(r, ms)), NS = 'BC:CE:25:10:20:25', TV = '60:35:73:10:20:3B', PC = '02:11:22:33:44:55', X14 = 'A2:00:00:00:00:02', AWAY = 'A2:00:00:00:00:09', dash = m => m.replace(/:/g, '-');
const sp = await fakeSpeedport({ hosts: [{ mac: '84:D8:1B:10:20:6D', ip: '192.168.1.244', name: 'decoMeshM4R' }, { mac: X14, ip: '192.168.1.6', name: 'Xiaomi-14T' }] });
const dc = await fakeDeco({ clients: [{ mac: dash(NS), ip: '192.168.68.103', name: 'Nintendo Switch', client_type: 'game_console', down_speed: 900, up_speed: 9, connection_type: ['band5'] }, { mac: dash(TV), ip: '192.168.68.106', name: 'MiTV', client_type: 'tv', down_speed: 1450, up_speed: 22, connection_type: ['band5'] }, { mac: dash(PC), ip: '192.168.68.108', name: 'LAPTOP', client_type: 'pc', down_speed: 230, up_speed: 40, connection_type: ['band5'] }], nodes: [{ mac: '84-D8-1B-10-20-6C', device_ip: '192.168.68.1', nickname: 'living_room', device_model: 'M4R', role: 'master', group_status: 'connected' }, { mac: '6C-5A-B0-10-20-2C', device_ip: '192.168.68.250', nickname: 'bedroom', device_model: 'M4R', role: 'slave', group_status: 'connected' }] });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-walk-')), keep = new Keep(dir), me = { ip: '192.168.68.108', mac: PC, router: '192.168.68.1' };
keep.d.devices[AWAY] = { ip: '192.168.1.60', rn: 'OnePlus-7T', via: 'main', seen: Date.now() - 36e5, first: 1 };
const near = [['192.168.68.1', '84:D8:1B:10:20:6C', { deco: true, upnp: { model: 'M4R' } }], ['192.168.68.103', NS, {}], ['192.168.68.106', TV, { upnp: { maker: 'Xiaomi', model: 'MiTV-AESP0' }, lg: true }]];
const find = async () => ({ primary: { host: '192.168.1.1', name: 'Speedport Plus 2', kind: 'speedport', box: new Speedport('127.0.0.1', { port: sp.port, plain: true }) }, mesh: { host: '192.168.68.1', name: 'TP-Link Deco', kind: 'deco', box: new Deco('127.0.0.1', { port: dc.port }) }, doubleNat: true, behind: false, between: 'TP-Link Deco' });
const home = new Home(keep, { makers: { '84D81B': 'TP-Link', '6C5AB0': 'TP-Link', BCCE25: 'Nintendo' }, where: async () => me, find, poke: async () => {}, ping: async () => 5, scan: async () => new Map(near.map(([ip, mac, hints]) => [ip, { ip, mac, hints }])), table: async () => new Map(near.map(([ip, m]) => [ip, m])) });
const srv = serve(home, keep, { port: 0 }), port = await srv.listen(); await home.start(); const url = `http://127.0.0.1:${port}/`;
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run', '--lang=el'] }), errs = [];
const open = async (w, h, extra = {}) => { const c = await b.createBrowserContext(), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/409/.test(m.text())) errs.push(m.text()); }); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, ...extra }); return p; };
const p = await open(390, 844, { deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const txt = s => p.$eval(s, e => e.textContent.trim()).catch(() => null), until = async (f, a, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, a).catch(() => false)) return true; await wait(60); } return false; };
const tap = async s => { try { await p.$eval(s, e => e.scrollIntoView({ block: 'center' })); await wait(80); await p.evaluate(q => document.querySelector(q).click(), s); } catch (e) { is('can press ' + s, e.message); } }, shot = n => p.screenshot({ path: `${out}/${n}.png` });
const type = async (s, v) => { await p.$eval(s, e => { e.value = ''; }); await p.type(s, v); };

await p.goto(url, { waitUntil: 'domcontentloaded' });
is('names the router at once', await until(() => /Speedport Plus 2/.test(document.querySelector('.chain')?.textContent)));
is('and the Deco with its model', await until(() => /Deco M4R/.test(document.querySelector('.chain')?.textContent)));
await until(() => !!document.querySelector('#pw')); await tap('#eye');
home.mesh.found && await p.evaluate(() => 0);
await home.login('Label-Pass1!', false, 'admin', 'primary');
is('asks for the one password that is missing', await until(() => /ξεκλείδωσε το Deco/i.test(document.querySelector('#login h2')?.textContent)));
is('shows who is home before that', await until(i => !!document.querySelector(`#house [data-id="${i}"]`), NS)); is('without pretending to control it', [await p.$(`[data-net="${NS}"]`), !!await p.$(`[data-row="${NS}"] [data-unlock]`)], [null, true]);
await wait(600); await shot('1-unlock');
await type('#pw', 'wifi-key'); await tap('#login button.btn'); is('a wrong password is explained', await until(() => /χωρίς κωδικό/.test(document.querySelector('.why')?.textContent)));
await type('#pw', 'let-me-in'); await tap('#keep'); await tap('#login button.btn'); is('everything unlocked', await until(i => !document.querySelector('#login') && !!document.querySelector(`[data-net="${i}"]`), NS));
is('two Wi-Fi points', await until(() => /2 σημεία/.test(document.querySelector('.chain')?.textContent))); await wait(500); await p.evaluate(() => scrollTo(0, 0)); await shot('2-in');

await tap('.rm-card [data-roomcut="hall"]'); is('a room closes', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'false' && /μέχρι να το ανοίξεις/.test(document.querySelector('.rm-card.is-cut')?.textContent)));
is('also for the one who is out', await until(() => true) && await (async () => { for (let i = 0; i < 80 && sp.state.rules.length < 2; i++) await wait(60); return sp.state.rules.map(r => r.mac).sort(); })(), [X14, AWAY].sort());
await p.$eval('#rooms', e => e.scrollIntoView({ block: 'start' })); await wait(300); await shot('3-room'); await p.reload({ waitUntil: 'domcontentloaded' }); is('still closed after opening the page again', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'false'));
await tap('.rm-card [data-roomcut="hall"]'); is('and opens', await until(() => document.querySelector('.rm-card [data-roomcut="hall"]')?.getAttribute('aria-checked') === 'true')); await (async () => { for (let i = 0; i < 80 && sp.state.rules.length; i++) await wait(60); })(); is('no rule left behind', sp.state.rules, []);
await tap(`[data-net="${NS}"]`); is('one device closes', await until(i => /μέχρι να την ανοίξεις/.test(document.querySelector(`[data-row="${i}"] .st`)?.textContent), NS)); is('on the Deco', [...dc.state.blocked.keys()], [dash(NS)]);
sp.state.hosts.push({ mac: NS, ip: '192.168.1.77', name: 'Nintendo Switch' }); await (async () => { for (let i = 0; i < 160 && !sp.state.rules.length; i++) await wait(60); })(); is('cannot slip through the other Wi-Fi', sp.state.rules.map(r => r.mac), [NS]); sp.state.hosts.pop();
await tap('.undo'); is('undo opens it everywhere', await until(i => !document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut'), NS)); await wait(200); is('both routers clean', [sp.state.rules.length, dc.state.blocked.size], [0, 0]);
await p.$eval(`[data-net="${NS}"]`, e => e.scrollIntoView({ block: 'center' })); await wait(150); { const r = await p.$eval(`[data-net="${NS}"]`, e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }); await p.mouse.move(...r); await p.mouse.down(); home.edit(NS, { name: 'Switch' }); await wait(350); await p.mouse.up(); }
is('a press counts even if news arrives under the finger', await until(i => document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut') && /^Switch$/.test(document.querySelector(`[data-row="${i}"] b`).textContent), NS)); home.edit(NS, { name: '' }); await wait(200); await tap(`[data-net="${NS}"]`); await until(i => !document.querySelector(`[data-row="${i}"]`)?.classList.contains('cut'), NS); for (let i = 0; i < 80 && dc.state.blocked.size; i++) await wait(60);
await tap('.master-card [data-all]'); is('the whole house closes', await until(() => /ησύχασε/.test(document.querySelector('#headline').textContent))); await wait(500); await p.evaluate(() => scrollTo(0, 0)); await shot('4-quiet'); await (async () => { for (let i = 0; i < 80 && sp.state.rules.length < 2; i++) await wait(60); })();
await tap('.master-card [data-all]'); is('and opens', await until(() => !document.querySelector('.row.cut'))); await wait(300); is('nothing left closed', [sp.state.rules.length, dc.state.blocked.size, Object.keys(keep.d.held).length], [0, 0, 0]);
await tap(`[data-card="${NS}"]`); await until(() => document.querySelector('dialog').open); await wait(300); await shot('5-card'); await type('#eName', 'Switch του Νίκου'); await p.select('#eRoom', 'living'); await tap('#cEdit .btn[style]'); is('own name and room', await until(i => document.querySelector(`[data-g="living"] [data-row="${i}"] b`)?.textContent === 'Switch του Νίκου', NS));
await tap('#langBtn'); is('English', await until(() => /devices are online/.test(document.querySelector('#headline').textContent))); await tap('#langBtn');
await tap('.hop[data-tab="router"]'); is('the router page opens from the picture', await until(() => /Τα routers του σπιτιού/.test(document.querySelector('#workspace').textContent))); await wait(700); await shot('6-router');

const size = async ([w, h, tab]) => { const q = await open(w, h, w < 640 ? { isMobile: true, hasTouch: true } : {}); await q.evaluateOnNewDocument(t => localStorage.setItem('diakoptis.tab', t), tab); await q.goto(url, { waitUntil: 'domcontentloaded' }); await q.waitForSelector('.rm-card'); await wait(700); const r = await q.evaluate(w => ({ over: document.documentElement.scrollWidth - w, wide: [...document.querySelectorAll('body *')].filter(e => !e.closest('svg') && e.getBoundingClientRect().right > w + 1 && getComputedStyle(e.parentElement).overflowX === 'visible').map(e => e.id + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)).slice(0, 6), small: w < 640 ? [...document.querySelectorAll('button,input,select,summary')].filter(e => e.offsetParent && e.type !== 'checkbox' && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.className + e.textContent.slice(0, 20) + e.offsetWidth + 'x' + e.offsetHeight) : [], tiny: [...document.querySelectorAll('body *')].filter(e => !e.closest('svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.className) }), w); is(`${w}×${h} ${tab} fits`, r, { over: 0, wide: [], small: [], tiny: [] }); await q.screenshot({ path: `${out}/w${w}-${tab}.png` }); await q.close(); };
await Promise.all([[320, 640, 'devices'], [390, 844, 'schedules'], [390, 844, 'router'], [768, 1024, 'devices']].map(size)); await Promise.all([[844, 390, 'devices'], [1024, 768, 'router'], [1440, 900, 'devices'], [1920, 1080, 'schedules']].map(size));
is('no errors on the page', errs, []); await b.close(); srv.close(); home.stop(); sp.close(); dc.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
