// The things that must never go wrong quietly: closed for good by accident, opened by accident, a program that falls, a router asked too often.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Keep } from '../src/keep.mjs';
import { Home, scheduleNext, scheduleWindowKey } from '../src/home.mjs';
import { serve } from '../src/server.mjs';
import { standGuard } from '../src/guard.mjs';
import { Netgear } from '../src/router/netgear.mjs';
import { probeTitle } from '../src/router/find.mjs';
import { Updater } from '../src/update.mjs';
import { writeShortcut, shortcutPointsTo } from '../src/shortcut.mjs';
import { autostart, setAutostart } from '../src/autostart.mjs';
import { whereAmI } from '../src/scan.mjs';
import { zip } from '../build.mjs';
import crypto from 'node:crypto';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-care-')), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(25); } return false; };
const away = () => Object.assign(new Error('timeout'), { code: 'away' });
class Box {
  constructor(kind, host, list) { Object.assign(this, { kind, host, name: kind, list, bl: new Set(), calls: 0, lose: 0, deaf: false }); this.constructor = { flow: false }; }
  async login() { return true; }
  async clients() { return this.list.filter(c => !this.bl.has(c.mac)).map(c => ({ online: true, down: 0, up: 0, ...c })); }
  async blocked() { if (this.deaf) throw away(); return [...this.bl].map(mac => ({ mac, name: '', type: '' })); }
  async nodes() { return []; }
  async setBlocked(want, on) {
    this.calls++; const missed = want.filter(d => d.mac === this.stubborn).map(d => d.mac); for (const d of want) if (!missed.includes(d.mac)) on ? this.bl.add(d.mac) : this.bl.delete(d.mac);
    if (this.lose-- > 0) throw away(); return { blocked: new Set(this.bl), missed };
  }
}
const PC = '10:00:00:00:00:01', TV = 'BC:CE:25:00:00:02', TAB = '6A:00:00:00:00:03', PHONE = '6A:00:00:00:00:04', NEW = '6A:00:00:00:00:05', DECO = '50:C7:BF:00:00:09', M = 60000;
const make = async (name, start = '2026-12-29T15:00:00') => {
  const keep = new Keep(path.join(dir, name)), t = { now: new Date(start).getTime() };
  const box = new Box('speedport', '192.168.1.1', [{ mac: PC, ip: '192.168.1.10' }, { mac: TV, ip: '192.168.1.20', name: 'TV' }, { mac: TAB, ip: '192.168.1.21', name: 'iPad' }, { mac: PHONE, ip: '192.168.1.22', name: 'iPhone' }]);
  const home = new Home(keep, { router: box, clock: () => new Date(t.now), where: async () => ({ ip: '192.168.1.10', mac: PC, router: '192.168.1.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {} });
  const notes = []; home.on('note', n => notes.push(n));
  await home.start(); clearInterval(home.clock); clearTimeout(home.next); home.stopped = true; await home.login('ok', false, 'admin', 'primary');
  return { keep, box, home, t, notes, see: m => home.view().devices.find(d => d.id === m) };
};
const got = (port, p, raw) => new Promise(r => { const s = net.connect(port, '127.0.0.1', () => s.write(raw || `GET ${p} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`)); let t = ''; s.on('data', d => t += d); s.on('close', () => r(Number(/^HTTP\/1\.1 (\d+)/.exec(t)?.[1]) || 0)); s.on('error', () => r(0)); });

try {
  await Promise.all([
    // An odd address asked by anyone on the computer does not take the program down.
    (async () => { const { home, keep } = await make('odd'), s = serve(home, keep, { port: 0, lan: () => '', notes: { tell: async () => {} } }), p = await s.listen(); assert.equal(await got(p, '//'), 400); assert.equal(await got(p, '/%'), 400); assert.equal(await got(p, '/'), 200); await assert.rejects(s.setPhone(true), { code: 'nonet' }); s.close(); home.stop(); })(),

    // SSE stream cleanup never leaks watchers, and broadcast shares one view across multiple streams.
    (async () => {
      const { home, keep } = await make('sse'), s = serve(home, keep, { port: 0, notes: { tell: async () => {} } }), p = await s.listen();
      const open = () => new Promise((ok, no) => { const q = http.get({ host: '127.0.0.1', port: p, path: '/api/live', headers: { 'X-Home': '1' } }, r => { r.once('data', () => ok(q)); }); q.on('error', no); });
      const c1 = await open(), c2 = await open(); assert.equal(home.watchers, 2);
      c1.destroy(); c2.destroy(); assert.ok(await until(() => home.watchers === 0), 'watchers return to 0');
      s.close(); home.stop();
    })(),

    // Timer ending at the exact start of a schedule hands over silently without opening and re-closing on the router; protecting or deleting a person opens what their schedule/limit cut.
    (async () => {
      const { home, box, keep, t } = await make('handover', '2026-12-29T21:00:00');
      await home.net([TAB], false, 60); keep.d.until[TAB] = Date.now() - 1000;
      const sch = home.saveSchedule({ name: 'Νύχτα', start: '22:00', end: '07:00', target: { kinds: ['tablet'] } });
      t.now = new Date('2026-12-29T22:00:00').getTime();
      const calls = box.calls; await home.tick(); assert.equal(box.calls, calls, 'stays closed without a flicker'); assert.ok(box.bl.has(TAB)); assert.deepEqual([keep.d.until[TAB], keep.d.schedCut[TAB]], [undefined, sch.id], 'now it belongs to the schedule');
      home.edit(TAB, { protected: true }); assert.ok(await until(() => !box.bl.has(TAB)), 'protecting opens what a schedule had closed');
      home.deleteSchedule(sch.id);
      const p = home.savePerson({ name: 'Παιδί', kid: true, deviceIds: [PHONE], limit: { on: true, week: 10, weekend: 10 } });
      const sc2 = home.saveSchedule({ name: 'Ώρα', start: '21:00', end: '23:00', target: { people: [p.id] } });
      assert.ok(await until(() => box.bl.has(PHONE)));
      home.deletePerson(p.id);
      assert.ok(await until(() => !box.bl.has(PHONE)), 'deleting person opens their scheduled devices');
      assert.deepEqual(keep.d.schedules.find(x => x.id === sc2.id).target.people, [], 'stale person id cleaned from schedule');
      home.stop();
    })(),

    // The name of an unknown router is read from a long page too, and from one that never ends.
    (async () => {
      const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.write('<html><head><title>Big\n Router 9000</title></head><body>' + 'x'.repeat(30000)); }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
      const from = Date.now(); assert.equal(await probeTitle('127.0.0.1', [[http, srv.address().port]]), 'Big Router 9000'); assert.ok(Date.now() - from < 1500, 'without waiting for the end'); srv.close(); srv.closeAllConnections();
    })(),

    // Opened while the computer sits on the Wi-Fi that does not see the Deco: it opens as soon as the Deco is back.
    (async () => {
      const { home, keep, box } = await make('otherwifi'), dc = new Box('deco', '192.168.68.1', [{ mac: PHONE, ip: '192.168.68.22' }]); dc.bl.add(TAB);
      keep.d.devices[TAB].ip = '192.168.68.21'; keep.d.held[TAB] = Date.now(); keep.d.meshHost = '192.168.68.1'; box.list = box.list.filter(c => c.mac !== TAB); home.live.delete(TAB);
      await home.net([TAB], true, 0, { force: true }); await home.hold(); assert.ok(keep.d.release[TAB], 'remembered, not forgotten');
      home.meshBox = dc; Object.assign(home.mesh, { found: true, ready: true, host: '192.168.68.1' }); await home.refresh(); assert.ok(await until(() => !dc.bl.has(TAB)), 'opens when the Deco is back');
      await home.hold(); await home.hold(); assert.equal(keep.d.release[TAB], undefined); home.stop();
    })(),

    // One press for many leaves alone what was closed for longer, and does not let strangers in.
    (async () => {
      const { home, keep, box } = await make('longer'); await home.net([TV], false, 0); const day = Date.now() + 600 * M; await home.net([TAB], false, 600);
      await home.net([TV, TAB, PHONE], false, 60); assert.equal(keep.d.until[TV], undefined, 'closed for good stays so'); assert.ok(Math.abs(keep.d.until[TAB] - day) < 5000, 'the longer time stays'); assert.ok(keep.d.until[PHONE]);
      const sc = home.saveScene({ name: 'Ώρα', mode: 'cut', minutes: 30, target: { all: true } }); await home.runScene(sc.id); assert.equal(keep.d.until[TV], undefined);
      keep.d.devices[NEW] = { first: 1, seen: Date.now(), guardBlocked: true }; keep.d.held[NEW] = 1; box.bl.add(NEW); home.blocked.add(NEW);
      await home.runScene('open-all'); assert.deepEqual([...box.bl], [NEW], 'everything opens but the stranger'); assert.equal((await home.runScene('open-all')).already, true); home.stop();
    })(),

    // A schedule that is thrown away opens what it had closed.
    (async () => {
      const { home, box, keep } = await make('gone'); const s = home.saveSchedule({ name: 'Ύπνος', start: '14:00', end: '16:00', target: { ids: [TAB] } }); assert.ok(await until(() => box.bl.has(TAB)));
      home.deleteSchedule(s.id); assert.ok(await until(() => !box.bl.has(TAB)), 'opens'); assert.deepEqual(keep.d.schedCut, {}); assert.deepEqual(keep.d.held, {}); home.stop();
    })(),

    // Only this evening: later, or not at all. Tomorrow is as always.
    (async () => {
      const { home, box, t, keep, see } = await make('tonight', '2026-12-29T20:00:00'); const s = home.saveSchedule({ name: 'Ύπνος', start: '21:00', end: '07:00', target: { ids: [TAB] } });
      await home.tonight(s.id, { more: 30 }); t.now = new Date('2026-12-29T21:10:00').getTime(); await home.runSchedules(); assert.ok(!box.bl.has(TAB), 'half an hour later'); t.now = new Date('2026-12-29T21:31:00').getTime(); await home.runSchedules(); assert.ok(box.bl.has(TAB));
      const n = await home.tonight(s.id, { more: 30 }); assert.ok(!box.bl.has(TAB), 'opens for half an hour more'); assert.equal(new Date(n.start).toTimeString().slice(0, 5), '22:01'); t.now = new Date('2026-12-29T22:02:00').getTime(); await home.runSchedules(); assert.ok(box.bl.has(TAB));
      await home.tonight(s.id, { skip: true }); assert.ok(!box.bl.has(TAB), 'not tonight'); assert.equal(home.view().schedules[0].next.skip, true); t.now = new Date('2026-12-30T06:00:00').getTime(); await home.runSchedules(); assert.ok(!box.bl.has(TAB), 'all night');
      t.now = new Date('2026-12-30T21:01:00').getTime(); await home.runSchedules(); assert.ok(box.bl.has(TAB), 'tomorrow as always'); assert.ok(see(TAB).schedBy);
      await home.tonight(s.id, { skip: true }); await home.tonight(s.id, { clear: true }); assert.ok(box.bl.has(TAB), 'taken back'); home.stop();
      const w = { enabled: true, start: '23:45', end: '06:00', days: [2] }, at = x => new Date(x), ex = { day: '2026-12-29', shift: 30 };
      assert.deepEqual([scheduleWindowKey(w, at('2026-12-30T00:05:00')), scheduleWindowKey(w, at('2026-12-30T00:05:00'), ex), scheduleWindowKey(w, at('2026-12-30T00:20:00'), ex)], ['2026-12-29@23:45', null, '2026-12-29@23:45'], 'also past midnight');
      assert.equal(scheduleNext(w, at('2026-12-30T07:00:00')).day, '2027-01-05', 'the next one is in a week'); assert.equal(scheduleNext({ ...w, enabled: false }), null); assert.equal(scheduleNext({ ...w, end: '23:45' }), null);
    })(),

    // Open for an hour, then back to what it was: for good, for the time that was left, or as the schedule says.
    (async () => {
      const { home, keep, box, see, t } = await make('lend'); const over = m => { keep.d.ends[m].at = 1; };
      await home.net([TV], false); await home.later.openFor([TV], 60); assert.ok(!box.bl.has(TV)); assert.ok(see(TV).end.free && see(TV).end.at > Date.now() + 59 * M); over(TV); await home.later.run(); assert.ok(box.bl.has(TV)); assert.equal(keep.d.until[TV], undefined, 'for good again');
      await home.net([TAB], false, 120); const end = keep.d.until[TAB]; await home.later.openFor([TAB], 30); assert.equal(keep.d.until[TAB], undefined); over(TAB); await home.later.run(); assert.ok(Math.abs(keep.d.until[TAB] - end) < 50, 'the time that was left');
      await home.net([PHONE], false, 1); await home.later.openFor([PHONE], 30); keep.d.ends[PHONE].until = 2; over(PHONE); await home.later.run(); assert.ok(!box.bl.has(PHONE), 'its time is over anyway');
      const s = home.saveSchedule({ name: 'Μελέτη', start: '14:00', end: '16:00', target: { ids: [PHONE] } }); assert.ok(await until(() => box.bl.has(PHONE))); await home.later.openFor([PHONE], 30); await home.runSchedules(); assert.ok(!box.bl.has(PHONE), 'the schedule waits'); over(PHONE); await home.later.run(); assert.ok(await until(() => box.bl.has(PHONE)), 'and takes over again'); assert.ok(await until(() => keep.d.schedCut[PHONE] === s.id));
      await home.later.openFor([PHONE], 30); t.now = new Date('2026-12-29T16:30:00').getTime(); await home.runSchedules(); over(PHONE); await home.later.run(); await wait(60); assert.ok(!box.bl.has(PHONE), 'the schedule is over: stays open');
      // A press by hand is the last word, and the time can be changed or taken back.
      await home.later.openFor([TV], 30); await home.net([TV], false, 0); assert.equal(keep.d.ends[TV], undefined); await home.later.openFor([TV], 30); home.extendTimer([TV], 15); assert.ok(see(TV).end.at > Date.now() + 44 * M); home.extendTimer([TV], 0); assert.equal(see(TV).end, null); assert.equal(see(TV).blocked, false);
      await assert.rejects(home.later.openFor([PC], 30), { code: 'self' }); await assert.rejects(home.later.openFor([TV], 0), { code: 'invalid' }); home.stop();
    })(),

    // Closes in ten minutes: known beforehand, done on time, also when the router does not answer at that moment.
    (async () => {
      const { home, keep, box, see } = await make('soon'); await home.later.closeIn([TV, TAB], 10, 60); assert.equal(box.bl.size, 0); assert.equal(see(TV).end.free, false); keep.d.ends[TV].at = keep.d.ends[TAB].at = 1; await home.later.run(); assert.equal(box.bl.size, 2); assert.ok(keep.d.until[TV] > Date.now() + 59 * M); assert.ok(keep.d.log[0].text[0].includes('όπως είχες ορίσει'));
      await assert.rejects(home.later.closeIn([TV], 10), { code: 'already' });
      await home.later.closeIn([PHONE], 10); keep.d.ends[PHONE].at = 1; box.lose = 1; box.deaf = true; await home.later.run(); assert.ok(keep.d.held[PHONE], 'not forgotten'); home.stop();
    })(),

    // Back exactly as it was, AND a newer decision on one device is never undone by an older Undo.
    (async () => {
      const { home, keep, box, see } = await make('undo'); await home.net([TV], false); await home.net([TAB], false, 90); const before = [TV, TAB, PHONE].map(see), left = keep.d.until[TAB];
      await home.net([TV, TAB, PHONE], true); assert.equal(box.bl.size, 0); await home.restore(before.map(d => ({ id: d.id, blocked: d.blocked, until: d.until, schedBy: d.schedBy, end: d.end }))); assert.deepEqual([...box.bl].sort(), [TAB, TV].sort()); assert.deepEqual([keep.d.until[TV], keep.d.until[TAB]], [undefined, left]);
      const open = [see(PHONE)]; await home.net([PHONE], false, 60); await home.restore(open); assert.ok(!box.bl.has(PHONE)); await home.restore([{ id: 'nonsense', blocked: true }, null]);
      // Parent A enables Study on TV + TAB; Parent B sets an independent 15m pause on TAB; Parent A's Undo opens ONLY TV and preserves TAB's 15m pause.
      await home.net([TV, TAB], true);
      const snapA = [TV, TAB].map(see);
      const studyRes = await home.runScene('study');
      assert.deepEqual([...box.bl].sort(), [TAB, TV].sort());
      const tBeforeB = Date.now();
      await home.net([TAB], false, 15, { force: true });
      const tabUntilB = keep.d.until[TAB];
      assert.ok(Math.abs(tabUntilB - (tBeforeB + 15 * M)) < 5000, 'Parent B set 15m pause on TAB');
      const undoList = snapA.map(d => ({ id: d.id, blocked: d.blocked, until: d.until, schedBy: d.schedBy, end: d.end, expectedActionId: studyRes.actionId, expectedRev: studyRes.revs[d.id] }));
      const undoRes = await home.restore(undoList, { actionId: studyRes.actionId });
      assert.deepEqual(undoRes.restored, [TV], 'only untouched TV is restored');
      assert.deepEqual(undoRes.skipped, [TAB], 'TAB with newer 15m pause is skipped');
      assert.ok(!box.bl.has(TV), 'TV opened');
      assert.ok(box.bl.has(TAB), 'TAB stays paused');
      assert.equal(keep.d.until[TAB], tabUntilB, 'TAB 15m timer intact');
      // Same protection even with raw pre-action snapshot rev (without explicit actionId).
      await home.net([TV, TAB], true);
      const rawSnap = [TV, TAB].map(see);
      await home.runScene('study');
      await home.net([TAB], false, 15, { force: true });
      const rawUndo = await home.restore(rawSnap);
      assert.deepEqual(rawUndo.restored, [TV]);
      assert.deepEqual(rawUndo.skipped, [TAB]);
      assert.ok(!box.bl.has(TV) && box.bl.has(TAB));
      home.stop();
    })(),

    // A stranger is called locked out only when it is, and the router is asked again until it is.
    (async () => {
      const { home, box, keep, notes } = await make('guard'); await home.setPrefs({ guardNewDevices: true }); box.stubborn = NEW; box.list.push({ mac: NEW, ip: '192.168.1.99' }); await home.refresh();
      assert.ok(await until(() => notes.some(n => n.title[1] === 'Unknown device on the Wi-Fi'))); assert.ok(!notes.some(n => /locked out/.test(n.title[1]))); const calls = box.calls; await home.refresh(); await wait(40); assert.equal(box.calls, calls, 'not again at once');
      box.stubborn = ''; home.holdTries.clear(); await home.refresh(); assert.ok(await until(() => box.bl.has(NEW)), 'tried again'); assert.ok(await until(() => notes.some(n => /locked out/.test(n.title[1])))); assert.ok(home.view().devices.find(d => d.id === NEW).guardBlocked); home.stop();
    })(),

    // The router did it, but its answer was lost: the time is kept.
    (async () => {
      const { home, box, keep } = await make('lost'); box.lose = 1; await home.net([TV], false, 30); assert.ok(keep.d.until[TV], 'looked again');
      box.lose = 1; box.deaf = true; await assert.rejects(home.net([TAB], false, 30), { code: 'away' }); assert.equal(keep.d.held[TAB], undefined); box.deaf = false; home.askedBlocked = 0; await home.refresh(); assert.ok(keep.d.held[TAB] && keep.d.until[TAB], 'and later, when it answers'); home.stop();
    })(),

    // A router that refuses is not asked every five seconds.
    (async () => { const { home, box } = await make('calm'); box.stubborn = TAB; home.saveSchedule({ name: 'x', start: '14:00', end: '16:00', target: { ids: [TAB] } }); await until(() => box.calls); await wait(700); const c = box.calls; for (let i = 0; i < 5; i++) await home.runSchedules(); assert.equal(box.calls, c); home.stop(); })(),

    // The school laptop does not use up the child's time, and does not close with it. Sleep time still counts for it.
    (async () => {
      const { home, box, keep, t } = await make('school'); const p = home.savePerson({ name: 'Νίκος', kid: true, deviceIds: [TAB, TV], limit: { on: true, week: 10, weekend: 10 } }); home.edit(TAB, { uncounted: true });
      box.list = box.list.filter(c => c.mac !== TV); for (let i = 0; i < 60; i++) { t.now += 20000; await home.refresh(); } assert.equal(home.view().people[0].time.used, 0, 'only the laptop was in use');
      box.list.push({ mac: TV, ip: '192.168.1.20' }); for (let i = 0; i < 40; i++) { t.now += 20000; await home.refresh(); } await home.runSchedules(); assert.ok(box.bl.has(TV) && !box.bl.has(TAB));
      home.saveSchedule({ name: 'Ύπνος', start: '14:00', end: '23:00', target: { people: [p.id] } }); assert.ok(await until(() => box.bl.has(TAB))); assert.equal(home.view().devices.find(d => d.id === TAB).uncounted, true); assert.equal(home.story(TAB).days.length, 7); assert.ok(home.story(TV).events.length); assert.ok(home.story(TV).days[6].min > 5); home.stop();
    })(),

    // A big list stays quick, and forgotten phones leave it.
    (async () => {
      const { home, keep } = await make('many'), now = Date.now(); for (let i = 0; i < 400; i++) keep.d.devices[`6A:11:00:00:${(i >> 8).toString(16).padStart(2, '0')}:${(i & 255).toString(16).padStart(2, '0')}`.toUpperCase()] = { ip: `192.168.68.${i % 250}`, first: 1, seen: now - (i < 200 ? 0 : 90 * 864e5), ...(i === 399 ? { name: 'Θείος' } : {}) };
      const ms = Math.min(...Array.from({ length: 6 }, () => { const a = performance.now(); home.view(); return performance.now() - a; })); assert.ok(ms < 60, `one look at 400 devices takes ${ms.toFixed(0)} ms`);
      home.pruned = 0; await home.refresh(); assert.equal(Object.keys(keep.d.devices).filter(m => m.startsWith('6A:11')).length, 201, 'the old ones without a name are gone'); home.stop();
    })(),

    // Nothing new, nothing written.
    (async () => { const k = new Keep(path.join(dir, 'disk')); k.saveNow(); const a = fs.statSync(k.file).mtimeMs; await wait(30); for (let i = 0; i < 5; i++) k.saveNow(); assert.equal(fs.statSync(k.file).mtimeMs, a); k.d.x = 1; k.save(60000); await wait(500); assert.ok(!fs.readFileSync(k.file, 'utf8').includes('"x"')); k.save(); await wait(600); assert.ok(fs.readFileSync(k.file, 'utf8').includes('"x"')); })(),

    // The saved password goes only to a house we know, and one refusal does not throw it away.
    (async () => {
      const keep = new Keep(path.join(dir, 'house')); let tries = 0, code = null, gate = 'AA:AA:AA:00:00:01', beside = []; keep.password = async () => keep.gone ? null : 'secret'; keep.setPassword = async p => { if (!p) keep.gone = true; return true; }; keep.meshPassword = async () => null; keep.d.forRouter = 'speedport';
      const box = () => { const b = new Box('speedport', '192.168.1.1', []); b.login = async () => { tries++; if (code) throw Object.assign(new Error('no'), { code }); return true; }; return b; };
      const run = async () => { const h = new Home(keep, { where: async () => ({ ip: '192.168.1.10', mac: PC, router: '192.168.1.1' }), find: async () => ({ primary: { box: box(), kind: 'speedport', name: 'S', host: '192.168.1.1' }, mesh: null }), scan: async () => new Map(), table: async () => new Map([['192.168.1.1', gate], ...beside]), ping: async () => 3, poke: async () => {} }); await h.start(); await wait(20); h.stop(); return h.router.ready; };
      assert.equal(await run(), true); assert.deepEqual(keep.d.homes, ['AA:AA:AA:00:00:01']); gate = 'BB:BB:BB:00:00:01'; const n = tries; assert.equal(await run(), false); assert.equal(tries, n, 'a stranger never hears it'); assert.ok(!keep.gone);
      keep.d.devices[DECO] = { ip: '192.168.1.44', rn: 'decoMeshM4R', via: 'main', seen: Date.now(), first: 1 }; keep.d.devices[TAB] = { ip: '192.168.1.45', rn: 'iPad', via: 'main', seen: Date.now(), first: 1 }; beside = [['192.168.1.45', TAB]]; assert.equal(await run(), false, 'a tablet that travels with us is no proof'); assert.equal(tries, n);
      beside = [['192.168.1.44', DECO]]; assert.equal(await run(), true, 'the other Wi-Fi of the same house'); assert.deepEqual(keep.d.homes, ['BB:BB:BB:00:00:01', 'AA:AA:AA:00:00:01']); keep.d.homes = ['AA:AA:AA:00:00:01']; delete keep.d.devices[DECO];
      gate = 'AA:AA:AA:00:00:01'; code = 'password'; await run(); assert.ok(!keep.gone, 'once may be a mistake'); await run(); assert.ok(keep.gone, 'twice is not');
    })(),

    // One wrong password is one try.
    (async () => {
      let asked = 0; const s = http.createServer((q, r) => { q.resume(); q.on('end', () => { asked++; r.end('<x><ResponseCode>401</ResponseCode></x>'); }); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); const w = { port: s.address().port, tls: false };
      await assert.rejects(new Netgear('127.0.0.1', { ways: [w, w, w, w] }).login('wrong', 'admin'), { code: 'password' }); assert.equal(asked, 1); s.close();
    })(),

    // The program falls: it writes why, lets go of the door and starts again.
    (async () => {
      const d = path.join(dir, 'fall'), proc = new EventEmitter(); fs.mkdirSync(d); let left = 0, again = 0, exit = 0; proc.exit = c => { exit = c; }; const say = console.error; standGuard({ dir: d }, { leave: () => left++, again: n => { again = n; }, proc, wait: 20 }); console.error = say;
      proc.emit('unhandledRejection', new Error('small')); await wait(40); assert.equal(left, 0); proc.emit('uncaughtException', new Error('big')); proc.emit('uncaughtException', new Error('big two')); assert.ok(await until(() => exit)); assert.deepEqual([left, again, exit], [1, 1, 1]); const log = fs.readFileSync(path.join(d, 'problems.log'), 'utf8'); assert.ok(/unhandled: Error: small/.test(log) && /fell: Error: big/.test(log));
    })(),

    // A new version that does not start gives its place back to the old one and records honest rolled_back state.
    (async () => {
      const at = path.join(dir, 'Diakoptis'), old = path.join(at, '.old'), port = 18000 + Math.floor(Math.random() * 2000), env = { ...process.env, PORT: String(port), NO_OPEN: '1', HOME_REMOTE_DATA: path.join(dir, 'data') }; fs.mkdirSync(old, { recursive: true });
      for (const to of [at, old]) { for (const f of ['src', 'web']) fs.cpSync(path.join(root, f), path.join(to, f), { recursive: true }); for (const f of ['start.mjs', 'package.json']) fs.copyFileSync(path.join(root, f), path.join(to, f)); }
      const oldVer = JSON.parse(fs.readFileSync(path.join(old, 'package.json'), 'utf8')).version;
      fs.writeFileSync(path.join(at, 'package.json'), fs.readFileSync(path.join(at, 'package.json'), 'utf8').replace(`"${oldVer}"`, '"99.0.0"'));
      fs.writeFileSync(path.join(at, 'src', 'server.mjs'), 'throw new Error("broken")'); const c = spawn(process.execPath, [path.join(at, 'start.mjs'), '--quiet'], { env, stdio: 'ignore' }); await new Promise(r => c.on('close', r));
      const ask = (p, o = {}) => fetch(`http://127.0.0.1:${port}/${p}`, { headers: { 'X-Home': '1' }, ...o }).then(r => r.json(), () => null); assert.equal((await ask('api/version'))?.version, oldVer, 'the old one answers'); assert.ok(!fs.existsSync(old));
      // Verify Updater reports honest states: downloading -> downloaded -> restarting, then verified or rolled_back.
      const keepU = new Keep(path.join(dir, 'upd-keep')), uDir = path.join(dir, 'upd-app');
      fs.mkdirSync(path.join(uDir, 'src'), { recursive: true }); fs.mkdirSync(path.join(uDir, 'web'), { recursive: true });
      fs.writeFileSync(path.join(uDir, 'package.json'), JSON.stringify({ version: '2.3.0', homepage: 'https://example.test' }));
      fs.writeFileSync(path.join(uDir, 'start.mjs'), '// ok'); fs.writeFileSync(path.join(uDir, 'src/server.mjs'), '// ok'); fs.writeFileSync(path.join(uDir, 'web/index.html'), 'ok');
      const pkg = zip([['Diakoptis/package.json', Buffer.from(JSON.stringify({ version: '2.3.1' }))], ['Diakoptis/start.mjs', Buffer.from('// new')], ['Diakoptis/src/server.mjs', Buffer.from('// new')], ['Diakoptis/web/index.html', Buffer.from('new')]]);
      const sha = crypto.createHash('sha256').update(pkg).digest('hex'), states = [];
      let restarted = false;
      const upd = new Updater(keepU, { version: '2.3.0', site: 'https://example.test', dir: uDir, restart: () => { restarted = true; }, onChange: () => states.push(upd.view.state), get: async u => new Response(u.endsWith('version.json') ? JSON.stringify({ version: '2.3.1', file: 'download/app.zip', sha256: sha }) : pkg) });
      const res = await upd.apply();
      assert.equal(res.state, 'restarting', 'never claims installed before restart verification');
      assert.ok(states.includes('downloading') && states.includes('downloaded') && states.includes('restarting'), 'observed states: ' + states.join(','));
      const afterGood = new Updater(keepU, { version: '2.3.1', site: 'https://example.test', dir: uDir });
      assert.equal(afterGood.view.state, 'verified', 'new version startup marks verified');
      fs.writeFileSync(path.join(uDir, '.update-state.json'), JSON.stringify({ state: 'rolled_back', target: '2.3.2', version: '2.3.1', at: Date.now() }));
      const afterRollback = new Updater(keepU, { version: '2.3.1', site: 'https://example.test', dir: uDir });
      assert.equal(afterRollback.view.state, 'rolled_back', 'rollback marker is surfaced honestly');
      await wait(350); assert.equal(restarted, true);
      await ask('api/do', { method: 'POST', body: '{"act":"quit"}' }); assert.ok(await until(async () => !await ask('api/version')));
    })(),

    // Antivirus-safe architecture: pure-Node AES-256-GCM vault, pure-JS Windows shortcuts, Startup-folder autostart, and zero LOLBins.
    (async () => {
      const vDir = path.join(dir, 'vault-test');
      const k1 = new Keep(vDir);
      assert.equal(await k1.setPassword('my-router-secret'), true);
      assert.equal(await k1.setMeshPassword('my-deco-secret'), true);
      const rawJson = fs.readFileSync(path.join(vDir, 'home.json'), 'utf8');
      assert.ok(!rawJson.includes('my-router-secret') && !rawJson.includes('my-deco-secret'), 'plaintext never written to home.json');
      assert.ok(k1.d.sealed.startsWith('v2:') && k1.d.sealedMesh.startsWith('v2:'), 'stored with v2 AES-256-GCM');
      assert.ok(fs.existsSync(path.join(vDir, '.vault')), 'separate per-user vault key created');
      assert.ok(!JSON.stringify(k1.exportSafe()).includes('sealed'), 'exportSafe never includes encrypted secrets');
      const k2 = new Keep(vDir);
      assert.equal(await k2.password(), 'my-router-secret');
      assert.equal(await k2.meshPassword(), 'my-deco-secret');
      k2.d.sealed = '01000000d08c9ddf0115d1118c7a00c04fc297eb'; // legacy DPAPI hex
      assert.equal(await k2.password(), null, 'legacy DPAPI returns null without spawning PowerShell');
      await k2.setPassword(null); assert.equal(await k2.password(), null);

      const sDir = path.join(dir, 'Πρόγραμμα'), lnkFile = path.join(sDir, 'Διακόπτης.lnk');
      writeShortcut(lnkFile, { target: 'C:\\Program Files\\nodejs\\node.exe', args: `"${path.join(sDir, 'start.mjs')}"`, dir: sDir, icon: path.join(sDir, 'icon.ico'), show: 7 });
      assert.ok(shortcutPointsTo(lnkFile, path.join(sDir, 'start.mjs')), 'pure-JS shortcut preserves Greek UTF-16LE paths');
      assert.ok(shortcutPointsTo(lnkFile, path.join(sDir, 'icon.ico')));
      if (process.platform === 'win32') {
        const prev = process.env.HOME_REMOTE_STARTUP;
        process.env.HOME_REMOTE_STARTUP = path.join(dir, 'startup');
        try {
          assert.equal(await autostart(), false);
          assert.equal(await setAutostart(true, { lang: 'el' }), true);
          assert.equal(await autostart(), true);
          assert.ok(fs.existsSync(path.join(process.env.HOME_REMOTE_STARTUP, 'Διακόπτης.lnk')));
          assert.equal(await setAutostart(false), false);
          assert.equal(await autostart(), false);
        } finally { if (prev === undefined) delete process.env.HOME_REMOTE_STARTUP; else process.env.HOME_REMOTE_STARTUP = prev; }
      }

      // Guardrail: runtime files & installer must never re-introduce AV/EDR LOLBin triggers.
      const forbidden = /\b(EncodedCommand|rundll32|reg\.exe|cmd\.exe|SecureStringToBSTR|AppUserModelId)\b|Add-Type\s+(?!-AssemblyName)/i;
      for (const rel of ['start.mjs', 'src/notify.mjs', 'src/keep.mjs', 'src/autostart.mjs', 'src/wifi.mjs', 'windows/start.ps1']) {
        const src = fs.readFileSync(path.join(root, rel), 'utf8');
        const stripped = src.replace(/^\s*(?:\/\/|#).*$/gm, '');
        assert.ok(!forbidden.test(stripped), `${rel} must not contain AV/EDR LOLBin trigger: ${stripped.match(forbidden)?.[0]}`);
      }
      // Verify windows/start.ps1 keeps its UTF-8 BOM for PowerShell 5.1 Greek literals.
      const psRaw = fs.readFileSync(path.join(root, 'windows/start.ps1'));
      assert.deepEqual([...psRaw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'windows/start.ps1 keeps UTF-8 BOM');
    })(),

    // Honest scene cut counts (2 already paused + 3 newly paused -> newlyClosed=3, alreadyClosed=2, never "5 closed")
    // and graceful network-unavailable mode when os.networkInterfaces() throws.
    (async () => {
      const kSc = new Keep(path.join(dir, 'scene-split'));
      const devs = [
        { mac: PC, ip: '192.168.1.10', name: 'PC' },
        { mac: TV, ip: '192.168.1.20', name: 'Samsung TV' },
        { mac: TAB, ip: '192.168.1.21', name: 'iPad' },
        { mac: '6A:00:00:00:00:06', ip: '192.168.1.22', name: 'PlayStation' },
        { mac: '6A:00:00:00:00:07', ip: '192.168.1.23', name: 'Apple TV' },
        { mac: '6A:00:00:00:00:08', ip: '192.168.1.24', name: 'Mi Box' },
      ];
      const bx = new Box('speedport', '192.168.1.1', devs);
      const hm = new Home(kSc, { router: bx, where: async () => ({ ip: '192.168.1.10', mac: PC, router: '192.168.1.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 5, poke: async () => {} });
      await hm.start(); await hm.login('ok', false);
      for (const [m, kind] of [[TV, 'tv'], [TAB, 'tablet'], ['6A:00:00:00:00:06', 'console'], ['6A:00:00:00:00:07', 'box'], ['6A:00:00:00:00:08', 'box']]) hm.edit(m, { kind });
      // Pause 2 of the 5 Study devices first (1 longer 240m, 1 shorter 30m)
      await hm.net([TV], false, 240, { force: true });
      await hm.net([TAB], false, 30, { force: true });
      const before = JSON.stringify([hm.keep.d.log, hm.keep.d.until, hm.keep.d.held]);
      const forecast = hm.previewScene('study');
      assert.equal(forecast.known, true);
      assert.deepEqual([forecast.newly,forecast.already,forecast.kept], [3,2,1]);
      assert.equal(JSON.stringify([hm.keep.d.log, hm.keep.d.until, hm.keep.d.held]),before);
      assert.equal(hm.previewScene('study',{ askerId:TAB }).rows.find(r=>r.id===TAB).reason,'controller');
      const savedRead = hm.last; hm.last = Date.now()-120001;
      assert.equal(hm.previewScene('study').known,false,'do not forecast from a stale reading'); hm.last=savedRead;
      const res = await hm.runScene('study');
      assert.equal(res.newlyClosed, 3, 'exactly 3 newly closed devices');
      assert.equal(res.alreadyClosed, 2, 'exactly 2 were already paused');
      assert.equal(res.keptLonger, 1, '1 longer pause preserved');
      hm.stop();

      // Graceful network-unavailable mode when os.networkInterfaces() throws in a restricted runner
      assert.equal(await whereAmI({ interfaces: () => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); } }), null);
      const kNoNet = new Keep(path.join(dir, 'nonet'));
      let netReady = false;
      const hmNoNet = new Home(kNoNet, {
        router: new Box('speedport', '192.168.1.1', [{ mac: PC, ip: '192.168.1.10' }]),
        where: async () => { if (!netReady) throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); return { ip: '192.168.1.10', mac: PC, router: '192.168.1.1' }; },
        scan: async () => new Map(), table: async () => new Map(), ping: async () => 5, poke: async () => {},
      });
      await hmNoNet.start();
      const vOff = hmNoNet.view();
      assert.equal(vOff.router.error, 'nonet', 'enters graceful nonet mode without crashing');
      assert.equal(vOff.devices.filter(d => d.kind !== 'router').length, 0, 'invents zero phantom devices');
      netReady = true;
      const retry = await hmNoNet.retryNetwork();
      assert.equal(retry.ok, true, 'retryNetwork recovers cleanly once interfaces return');
      await hmNoNet.login('ok',false);
      const realRefresh=hmNoNet.refresh.bind(hmNoNet); let reads=0;
      hmNoNet.refresh=async()=>{reads++;return realRefresh();};
      netReady=false;
      const lost=await hmNoNet.retryNetwork();
      assert.deepEqual(lost,{ok:false,error:'nonet',controllerReady:false});
      assert.equal(reads,0,'no stale refresh after losing a previously detected connection');
      assert.equal(hmNoNet.view().router.ready,false);
      assert.equal(hmNoNet.me,null);
      assert.equal(hmNoNet.previewScene('study').known,false);
      assert.deepEqual(await hmNoNet.retryNetwork(),lost,'cold and previously online agree');
      netReady=true; const back=await hmNoNet.retryNetwork();
      assert.equal(back.ok,true); assert.equal(back.controllerReady,false,'finding a LAN is not authenticated control');
      await hmNoNet.login('ok',false); assert.equal(hmNoNet.anyReady,true);
      hmNoNet.stop();
    })(),
  ]);
} finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
console.log('care tests passed'); process.exit(0);
