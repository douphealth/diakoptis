// What comes next, why something is closed, what the program noticed by itself, and the same things in the make-believe house.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keep } from '../src/keep.mjs';
import { Habit } from '../src/habit.mjs';
import { Home } from '../src/home.mjs';
import { comes, deviceResume, groupResume, why, LINE } from '../web/next.js';
import { Demo } from '../web/demo.js';

const M = 60000, H = 60 * M, at = s => new Date(s).getTime(), clock = t => new Date(t).toTimeString().slice(0, 5);

// The list: in order, devices that change together on one line, and nothing for what stays as it is.
{
  const now = at('2026-12-29T20:00:00'), d = (id, more) => ({ id, name: [id, id], kind: 'tv', blocked: false, until: 0, end: null, ...more });
  const l = comes({
    devices: [d('a', { blocked: true, until: now + H }), d('b', { blocked: true, until: now + H + 5000 }), d('c', { blocked: true }), d('e', { end: { at: now + 10 * M, free: false, minutes: 0 } }), d('f', { end: { at: now + 20 * M, free: true } }), d('g'), d('t', { twin: true, blocked: true, until: now + H }), d('late', { blocked: true, until: now - M })],
    schedules: [{ id: 's1', name: 'Ύπνος', enabled: true, next: { start: now + 2 * H, end: now + 11 * H, shift: 0 } }, { id: 's2', name: 'Off', enabled: false, next: { start: now + H, end: now + 2 * H } }, { id: 's3', name: 'Διάβασμα', enabled: true, activeNow: true, next: { start: now - H, end: now + 3 * H } }, { id: 's4', name: 'Αύριο', enabled: true, next: { start: now + 23 * H, end: now + 25 * H } }, { id: 's5', name: 'Χωρίς', enabled: true, next: { start: now + 4 * H, end: now + 5 * H, skip: true } }],
    people: [{ id: 'p', name: 'Νίκος', time: { active: true, left: 45 } }, { id: 'q', name: 'Εύα', time: { active: false, left: 45 } }, { id: 'r', name: 'Άρης', time: { active: true, left: 45, free: true } }],
  }, now);
  assert.deepEqual(l.map(x => x.kind), ['close', 'back', 'limit', 'open', 'sched', 'sched-end', 'sched-skip']);
  assert.deepEqual(l.find(x => x.kind === 'open').ids, ['a', 'b']); assert.deepEqual(l.find(x => x.kind === 'open').names, ['a, b', 'a, b']);
  for (const x of l) { const w = LINE[x.kind](x.names); assert.equal(w.length, 2); for (const s of w) assert.ok(s && !/undefined/.test(s), s); }
  assert.deepEqual(comes({}, now), []);
}

// One honest sentence, whoever closed it.
{
  const now = at('2026-12-29T20:00:00'), v = { people: [{ id: 'p', name: 'Νίκος' }], schedules: [{ id: 's', name: 'Ύπνος', end: '07:00' }] }, w = d => why(d, v, clock, now);
  assert.match(w({ blocked: false })[0], /^Ανοιχτό/); assert.match(w({ blocked: false, end: { at: now + H, free: true } })[0], /ως τις 21:00.*κλείνει πάλι/); assert.match(w({ blocked: false, end: { at: now + H } })[1], /Closes by itself at 21:00/);
  assert.match(w({ blocked: true, cutAt: now - H })[0], /από τις 19:00, μέχρι να το ανοίξεις/); assert.match(w({ blocked: true, cutAt: now - 5 * 24 * H })[0], /24 Δεκεμβρίου/); assert.match(w({ blocked: true, until: now + H })[0], /Ανοίγει μόνο του στις 21:00/);
  assert.match(w({ blocked: true, schedBy: 'limit:p' })[0], /Τελείωσε ο χρόνος \(Νίκος\)/); assert.match(w({ blocked: true, schedBy: 's' })[0], /«Ύπνος».*07:00/); assert.match(w({ blocked: true, guardBlocked: true })[1], /Locked out/); assert.match(w({ blocked: true, schedBy: 'gone' })[0], /μέχρι να το ανοίξεις/);
  // Room & device resume description stay consistent: schedule-paused devices say "until 07:00", never "until you open it".
  const dSch1 = { blocked: true, until: 0, schedBy: 's' }, dSch2 = { blocked: true, until: 0, schedBy: 's' };
  assert.equal(deviceResume(dSch1, v, clock, now).label, '07:00');
  assert.deepEqual(groupResume([dSch1, dSch2], v, clock, now), ['Από το πρόγραμμα, ως 07:00', 'By schedule, until 07:00']);
  const dTim = { blocked: true, until: at('2026-12-30T07:00:00'), schedBy: '' };
  assert.deepEqual(groupResume([dSch1, dTim], v, clock, now), ['Κλειστό ως 07:00', 'Closed until 07:00']);
  const dMan = { blocked: true, until: 0, schedBy: '' };
  assert.deepEqual(groupResume([dSch1, dMan], v, clock, now), ['Κλειστό μέχρι να το ανοίξεις', 'Closed until you open it']);
  const dLim = { blocked: true, until: 0, schedBy: 'limit:p' };
  assert.deepEqual(groupResume([dLim], v, clock, now), ['Τελείωσε ο χρόνος για σήμερα', 'Time is up for today']);
}

// The same thing done by hand on three evenings is offered. Not after two, not when a schedule does it already, not again after a no.
{
  let now = 0; const plan = [], home = { getNow: () => new Date(now), keep: { d: { devices: { A: {}, B: {}, C: {} }, schedules: plan }, saveNow() {} }, push() {}, resolveTarget: t => t.ids }, h = new Habit(home), on = (s, ids, min = 0) => { now = at(s); h.note(ids, min); };
  on('2026-12-20T23:05:00', ['A', 'B']); on('2026-12-21T22:50:00', ['A', 'B']); on('2026-12-21T22:55:00', ['A']); assert.equal(h.view(), null, 'twice is not a habit');
  on('2026-12-22T15:00:00', ['A']); assert.equal(h.view(), null, 'nor at another hour'); on('2026-12-23T00:20:00', ['C']); on('2026-12-23T23:10:00', ['A', 'B']);
  assert.deepEqual(h.view(), { ids: ['A', 'B'], days: 3, start: '23:00', end: '07:00' });
  on('2026-12-24T18:00:00', ['C'], 30); assert.equal(home.keep.d.habits.C.length, 1, 'half an hour is a pause, not a habit');
  plan.push({ target: { ids: ['A', 'B'] } }); assert.equal(h.view(), null, 'the schedule does it'); plan.pop(); assert.ok(h.view()); h.no(['A', 'B']); assert.equal(h.view(), null, 'no means no');
  now += 60 * 24 * H; h.seen = null; assert.equal(h.view(), null); assert.deepEqual(home.keep.d.habits, {}, 'old days are forgotten');
  for (const s of ['2027-02-01', '2027-02-02', '2027-02-03']) on(s + 'T00:10:00', ['C']); assert.deepEqual(h.view(), { ids: ['C'], days: 3, start: '00:15', end: '07:00' }, 'after midnight belongs to the evening before');
  delete home.keep.d.devices.C; h.seen = null; assert.equal(h.view(), null, 'nor for what is gone');
  assert.deepEqual(new Habit({ keep: { d: { habits: [], habitNo: 'x' } } }).home.keep.d, { habits: {}, habitNo: {} });
}

// In the program itself: closing by hand is counted, undo also takes back "closes in ten minutes".
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-next-')), keep = new Keep(dir), bl = new Set(), PC = '10:00:00:00:00:01', TV = 'BC:CE:25:00:00:02', t = { now: at('2026-12-29T23:00:00') };
  class Box { constructor() { Object.assign(this, { kind: 'speedport', host: '192.168.1.1', name: 'x' }); } async login() { return true; } async clients() { return [{ mac: PC, ip: '192.168.1.10', online: true }, { mac: TV, ip: '192.168.1.20', name: 'TV', online: !bl.has(TV) }]; } async blocked() { return [...bl].map(mac => ({ mac, name: '', type: '' })); } async nodes() { return []; } async setBlocked(w, on) { for (const d of w) on ? bl.add(d.mac) : bl.delete(d.mac); return { blocked: new Set(bl), missed: [] }; } }
  const home = new Home(keep, { router: new Box(), clock: () => new Date(t.now), where: async () => ({ ip: '192.168.1.10', mac: PC, router: '192.168.1.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {} });
  await home.start(); clearInterval(home.clock); clearTimeout(home.next); home.stopped = true; await home.login('ok', false, 'admin', 'primary'); const see = () => home.view().devices.find(d => d.id === TV);
  for (let i = 0; i < 3; i++) { await home.net([TV], false); await home.net([TV], true); t.now += 24 * H; } t.now -= 24 * H; home.habit.seen = null; assert.deepEqual(home.view().hint, { ids: [TV], days: 3, start: '23:00', end: '07:00' });
  home.habit.no([TV]); assert.equal(home.view().hint, null);
  const before = [see()]; await home.later.closeIn([TV], 10, 0); assert.ok(see().end); await home.restore(before); assert.equal(see().end, null, 'undo takes it back');
  await home.net([TV], false); const shut = [see()]; await home.later.openFor([TV], 30); assert.ok(!bl.has(TV) && see().end.free); await home.restore(shut); assert.ok(bl.has(TV)); assert.equal(see().end, null, 'closed for good again'); home.stop(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}

// The make-believe house does the same.
{
  let v; const demo = new Demo(x => { v = x; }), see = id => v.devices.find(d => d.id === id); assert.deepEqual(v.hint.ids, ['tv2']); assert.ok(comes(v).length >= 2);
  await demo.act('net', { ids: ['ps'], on: false, minutes: 0 }); const shut = [see('ps')]; await demo.act('openFor', { ids: ['ps'], minutes: 60 }); assert.equal(see('ps').blocked, false); assert.ok(comes(v).some(x => x.kind === 'back' && x.ids.includes('ps'))); await demo.act('restore', { list: shut }); assert.equal(see('ps').blocked, true); assert.equal(see('ps').end, null);
  const was = [see('tab')]; await demo.act('closeIn', { ids: ['tab'], wait: 10, minutes: 60 }); assert.ok(comes(v).some(x => x.kind === 'close' && x.ids.includes('tab'))); await demo.act('restore', { list: was }); assert.equal(see('tab').end, null);
  const s = v.schedules[0], start = s.next.start; await demo.act('tonight', { id: s.id, more: 30 }); assert.equal(v.schedules[0].next.start - start, 30 * M); await demo.act('tonight', { id: s.id, skip: true }); assert.equal(v.schedules[0].next.skip, true); await demo.act('tonight', { id: s.id, clear: true }); assert.equal(v.schedules[0].next.start, start);
  assert.equal((await demo.act('story', { id: 'tab' })).days.length, 7); await demo.act('edit', { id: 'tab', uncounted: true }); assert.equal(see('tab').uncounted, true);
  await demo.act('saveSchedule', { schedule: { name: 'TV', days: [0, 1, 2, 3, 4, 5, 6], start: '23:00', end: '07:00', target: { ids: ['tv2'] } } }); assert.equal(v.hint, null, 'said yes: not asked again');
}
console.log('next tests passed'); process.exit(0);
