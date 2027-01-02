// Time for each person, the child's own page, Wi-Fi points that go off, and messages: against invented routers and an invented clock.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Keep } from '../src/keep.mjs';
import { Home } from '../src/home.mjs';
import { serve } from '../src/server.mjs';
import { Notifier, toastXml } from '../src/notify.mjs';
import { dayKey } from '../src/family.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-family-')), wait = ms => new Promise(r => setTimeout(r, ms));
class Box {
  constructor(kind, host, list) { Object.assign(this, { kind, host, name: kind, list, bl: new Set(), spots: [], late: 0 }); this.constructor = { flow: kind === 'deco' }; }
  async login() { return true; }
  async clients() { if (this.late-- > 0) throw Object.assign(new Error('timeout'), { code: 'away' }); return this.list.filter(c => !this.bl.has(c.mac)).map(c => ({ online: true, down: 0, up: 0, ...c })); }
  async blocked() { return [...this.bl].map(mac => ({ mac, name: '', type: '' })); }
  async nodes() { return this.spots; }
  async setBlocked(want, on) {
    if (this.delay) await wait(this.delay);
    if (this.failOnce) { this.failOnce = false; throw Object.assign(new Error('timeout'), { code: 'away' }); }
    const missed = want.filter(d => d.mac === this.stubborn).map(d => d.mac);
    for (const d of want) if (!missed.includes(d.mac)) on ? this.bl.add(d.mac) : this.bl.delete(d.mac);
    return { blocked: new Set(this.bl), missed };
  }
}
const PC = '10:00:00:00:00:01', PS = 'BC:CE:25:00:00:02', TAB = '6A:00:00:00:00:03', MUM = '6A:00:00:00:00:04', OLD = '6A:00:00:00:00:05';
const make = async (name, start = '2026-12-29T15:00:00', more = {}) => {
  const keep = new Keep(path.join(dir, name)), t = { now: new Date(start).getTime() };
  const sp = new Box('speedport', '192.168.1.1', [{ mac: OLD, ip: '192.168.1.40', name: 'Old box' }]);
  const dc = new Box('deco', '192.168.68.1', [{ mac: PC, ip: '192.168.68.10' }, { mac: PS, ip: '192.168.68.20', name: 'PlayStation' }, { mac: TAB, ip: '192.168.68.21', name: 'iPad' }, { mac: MUM, ip: '192.168.68.22', name: 'iPhone' }]);
  const home = new Home(keep, { router: sp, meshRouter: dc, clock: () => new Date(t.now), where: async () => ({ ip: '127.0.0.1', mac: PC, router: '192.168.68.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {}, ...more });
  const notes = []; home.on('note', n => notes.push(n));
  await home.start(); clearInterval(home.clock); clearTimeout(home.next); home.stopped = true;
  await home.login('ok', false, 'admin', 'primary'); await home.login('ok', false, 'admin', 'mesh');
  const nikos = home.savePerson({ name: 'Νίκος', kid: true, deviceIds: [PS, TAB], limit: { on: true, week: 60, weekend: 120 } });
  const flow = (m, kb) => { dc.list.find(c => c.mac === m).down = kb; };
  // Minutes go by, with the house looked at every twenty seconds as in real life.
  const pass = async min => { for (let i = 0; i < min * 3; i++) { t.now += 20000; home.inFlightNet = 0; await home.refresh(); } await home.runSchedules(); };
  const time = (p = nikos) => home.view().people.find(x => x.id === p.id).time;
  return { keep, sp, dc, home, t, notes, nikos, flow, pass, time };
};
const near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m}: ${a} is not about ${b}`);

try {
  await Promise.all([
    // Only real use counts, two devices at once count once, and at zero everything of that person closes. The rest of the house does not notice.
    (async () => {
      const { home, dc, keep, t, notes, nikos, flow, pass, time } = await make('count');
      await pass(30); assert.equal(time().used, 0, 'connected but quiet is not use');
      flow(TAB, 90); await pass(1 / 3); flow(TAB, 0); await pass(10); assert.equal(time().used, 0, 'one short burst is not use');
      flow(PS, 800); flow(TAB, 300); await pass(30); near(time().used, 30, 1, 'both together'); assert.equal(time().active, true); near(time().left, 30, 1, 'left');
      flow(MUM, 900); await pass(31); assert.equal(time().out, true); assert.deepEqual([...dc.bl].sort(), [TAB, PS].sort()); assert.ok(!dc.bl.has(MUM));
      assert.equal(home.view().devices.find(d => d.id === PS).schedBy, 'limit:' + nikos.id); assert.equal(notes.filter(n => n.type === 'limit').length, 1, 'said once');
      const used = time().used; await pass(20); assert.equal(time().used, used, 'closed time does not count'); assert.equal(notes.filter(n => n.type === 'limit').length, 1);
      // Half an hour as a reward, then it closes again.
      await home.family.give(nikos.id, 30); assert.equal(dc.bl.size, 0, 'opens at once'); near(time().left, 30, 1, 'thirty more'); await pass(33); assert.equal(dc.bl.size, 2, 'closes when they are over');
      // Taken back.
      const g = await home.family.give(nikos.id, 60); assert.equal(dc.bl.size, 0); await home.family.setBonus(nikos.id, g.before); assert.equal(dc.bl.size, 2, 'undo');
      // A new day begins at five, not at midnight.
      t.now = new Date('2026-12-30T01:00:00').getTime(); await home.runSchedules(); assert.equal(dc.bl.size, 2, 'still closed after midnight');
      t.now = new Date('2026-12-30T05:01:00').getTime(); await home.runSchedules(); assert.equal(dc.bl.size, 0, 'a new day'); assert.deepEqual(keep.d.held, {}); assert.equal(time().used, 0);
      // The week in numbers.
      const w = home.view().people[0].week; assert.equal(w.days.length, 7); near(w.days[5].min, 95, 6, 'yesterday'); assert.equal(w.days[5].limit, 60); assert.equal(w.top.length, 2); assert.equal(w.prev, null, 'nothing to compare with yet');
      home.stop();
    })(),
    // The parent has the last word: opened by hand stays open today, closed by hand stays closed tomorrow. Also after a restart.
    (async () => {
      const { home, dc, keep, t, nikos, flow, pass, time } = await make('hand'); flow(PS, 500); await pass(62); assert.equal(dc.bl.size, 2);
      await home.net([TAB], true, 0, { force: true }); await home.runSchedules(); assert.ok(!dc.bl.has(TAB) && dc.bl.has(PS), 'opened by hand');
      const again = new Home(keep, { router: home.box, meshRouter: dc, clock: () => new Date(t.now), where: home.where }); assert.equal(again.overrides.get(`limit:${nikos.id}:${TAB}`), dayKey(t.now), 'remembered');
      await home.net([PS], false, 0, { force: true }); t.now += 864e5; await home.runSchedules(); assert.ok(dc.bl.has(PS), 'closed by hand is not opened by a new day');
      await home.family.give(nikos.id, 30); assert.equal(dc.bl.size, 0, 'more time opens it'); keep.d.pass[nikos.id].until = 1; await home.later.run(); assert.deepEqual([...dc.bl], [PS], 'and it closes again afterwards');
      await home.family.freeToday(nikos.id, true); assert.equal(time().left, null); await home.family.freeToday(nikos.id, false); assert.notEqual(time().left, null);
      home.savePerson({ id: nikos.id, name: 'Νίκος' }); assert.equal(keep.d.people[0].limit.week, 60, 'a new colour does not lose the limit'); home.stop();
    })(),
    // Schedules and daily time together: neither opens what the other keeps closed. A device that refuses does not confuse the rest.
    (async () => {
      const { home, dc, keep, t, nikos, flow, pass } = await make('both', '2026-12-29T20:00:00'); flow(PS, 500); await pass(62);
      home.saveSchedule({ name: 'Ύπνος', start: '21:00', end: '23:00', target: { people: [nikos.id] } }); await home.runSchedules(); assert.equal(dc.bl.size, 2);
      t.now = new Date('2026-12-29T23:05:00').getTime(); await home.runSchedules(); assert.equal(dc.bl.size, 2, 'the schedule ended, the time is still over');
      t.now = new Date('2026-12-30T21:30:00').getTime(); await home.runSchedules(); assert.equal(dc.bl.size, 2); assert.equal(home.sleeping(nikos.id), true);
      await home.family.give(nikos.id, 30); await home.runSchedules(); assert.equal(dc.bl.size, 0, 'half an hour past bedtime'); keep.d.pass[nikos.id].until = 1; await home.later.run(); await home.runSchedules(); assert.equal(dc.bl.size, 2, 'then to bed');
      keep.d.until[PS] = 1; t.now += 1000; assert.ok(home.auto.has(PS));
      t.now = new Date('2026-12-30T23:05:00').getTime(); keep.d.until = {}; await home.runSchedules(); assert.equal(dc.bl.size, 0);
      dc.stubborn = TAB; t.now = new Date('2026-12-31T21:30:00').getTime(); await home.runSchedules(); assert.ok(dc.bl.has(PS)); assert.ok(keep.d.schedCut[PS]);
      dc.stubborn = ''; t.now = new Date('2026-12-31T23:05:00').getTime(); await home.runSchedules(); assert.equal(dc.bl.size, 0, 'opens again although one had refused'); home.stop();
    })(),
    // A router that is late once is not reported. A Wi-Fi point that goes off is, once, with a way to say "I know".
    (async () => {
      const { home, dc, keep, notes } = await make('spots'); const look = async () => { home.spotsAt = 0; await home.refresh(); await wait(30); };
      dc.late = 2; await home.refresh(); await home.refresh(); assert.equal(home.mesh.error, null); dc.late = 3; for (let i = 0; i < 3; i++) await home.refresh(); assert.equal(home.mesh.error, 'away'); await home.refresh(); assert.equal(home.mesh.error, null);
      const A = 'AA:00:00:00:00:01', B = 'AA:00:00:00:00:02'; dc.spots = [{ mac: A, name: 'Living Room', main: true, online: true }, { mac: B, name: 'Bedroom', main: false, online: true }]; await look();
      const v = home.view(); assert.deepEqual(v.devices.find(d => d.id === A).name, ['Deco · Living Room', 'Deco · Living Room']); assert.equal(v.devices.filter(d => d.main).length, 1, 'one main router');
      dc.spots[1].online = false; await look(); assert.equal(notes.length, 0, 'one miss is nothing'); await look(); await look(); assert.equal(notes.filter(n => n.type === 'spot').length, 1);
      assert.ok(home.view().mesh.nodes[1].off); assert.equal(home.view().devices.find(d => d.id === B).online, false); home.spotKnown(B); assert.equal(home.view().mesh.nodes[1].known, true);
      dc.spots[1].online = true; await look(); assert.equal(home.view().mesh.nodes[1].off, 0); assert.deepEqual(keep.d.spots, {}); home.stop();
    })(),
    // The line goes down and comes back.
    (async () => {
      let up = true; const { home, notes } = await make('line', undefined, { ping: async h => /^(1\.1|8\.8)/.test(h) && !up ? null : 3 }); await home.healthCheck(); up = false; await home.healthCheck(); assert.equal(notes.length, 0); await home.healthCheck(); await home.healthCheck();
      assert.ok(home.view().wanDown); up = true; await home.healthCheck(); assert.equal(home.view().wanDown, 0); assert.deepEqual(notes.map(n => n.title[1]), ['The internet is down', 'The internet is back']); home.stop();
    })(),
    // The child's key: sees its own time, asks, and can do nothing else.
    (async () => {
      const { home, keep, dc, nikos, flow, pass, time, t } = await make('kid'), sent = [], shown = [];
      const notes = new Notifier(keep, { show: async (...a) => { shown.push(a); return true; }, send: async (u, o) => { sent.push([u, JSON.parse(o.body)]); return { ok: true }; } });
      const s = serve(home, keep, { port: 0, phonePort: 0, notes, far: () => '127.0.0.2' }), port = await s.listen();
      const call = (host, p, body, key, url = '/api/do') => new Promise((ok, no) => { const q = http.request({ host, port: p, path: url, method: body ? 'POST' : 'GET', headers: { 'X-Home': '1', ...(key ? { 'X-Key': key } : {}) } }, r => { let x = ''; r.on('data', d => { x += d; if (url === '/api/live') { ok({ code: r.statusCode, v: JSON.parse(x.slice(6).split('\n')[0]), text: x }); q.destroy(); } }); r.on('end', () => ok({ code: r.statusCode, ...(x ? JSON.parse(x) : {}) })); }); q.on('error', no); q.end(body && JSON.stringify(body)); });
      const mine = b => call('127.0.0.1', port, b);
      const link = new URL((await mine({ act: 'kidLink', id: nikos.id })).result.link), key = link.hash.slice(1), kp = +link.port, kid = (b, url) => call('127.0.0.1', kp, b, key, url); assert.equal(link.pathname, '/kid.html');
      const page = await kid(null, '/api/live'); assert.equal(page.v.name, 'Νίκος'); assert.equal(page.v.time.left, 60); for (const no of ['devices', 'people', 'prefs', 'log', key, PS, keep.d.phoneKey]) assert.ok(!page.text.includes(no), 'the child page must not carry ' + no);
      for (const act of ['net', 'giveTime', 'answerAsk', 'prefs', 'savePerson', 'kidLink', 'phone', 'exportBackup']) assert.equal((await kid({ act, id: nikos.id, ids: [PS], on: true, minutes: 600 })).code, 400, act);
      assert.equal((await call('127.0.0.1', kp, { act: 'ask' }, 'x'.repeat(22))).code, 401);
      flow(PS, 500); await pass(61); assert.equal(time().out, true); assert.equal((await kid(null, '/api/live')).v.closed, true);
      assert.equal((await kid({ act: 'ask', minutes: 30, why: 'game' })).result, 30); assert.equal((await kid({ act: 'ask', minutes: 30 })).error, 'asked', 'one at a time'); const a = home.view().asks[0]; assert.equal(a.why, 'game');
      await wait(20); assert.equal(shown.length, 2, 'time is up, and the question'); assert.equal(sent.length, 0, 'nothing leaves the house unless switched on');
      assert.equal((await mine({ act: 'answerAsk', id: a.id, yes: true })).code, 200); assert.equal(dc.bl.size, 0); assert.equal(home.view().asks.length, 0); assert.equal((await kid(null, '/api/live')).v.ask.answer, 'yes');
      await kid({ act: 'ask', minutes: 15, why: '<b>' }); assert.equal(home.view().asks[0].why, 'other'); await mine({ act: 'answerAsk', id: home.view().asks[0].id, yes: false }); assert.equal((await kid({ act: 'ask', minutes: 15 })).error, 'soon');
      // To the phone: only when switched on, and never a name.
      await mine({ act: 'push', on: true }); notes.recent.clear(); home.notify('ask', ['Νίκος: θέλει 30', 'x'], ['b', 'b'], ['Ένα παιδί ζητάει χρόνο.', 'x']); await wait(20); assert.equal(sent.length, 1); assert.ok(!JSON.stringify(sent).includes('Νίκος')); assert.match(sent[0][1].topic, /^diakoptis-[0-9a-f]{30}$/);
      assert.equal((await call('127.0.0.1', kp, { act: 'push', on: false }, keep.d.phoneKey)).error, 'computer'); assert.equal(JSON.stringify(keep.exportSafe()).includes(key), false); assert.equal(JSON.stringify(keep.exportSafe()).includes(keep.d.push.topic), false);
      // The private network: same key, its own address, and no other name for it.
      const fl = new URL(s.farLink()); assert.equal(fl.hostname, '127.0.0.2'); assert.equal((await call('127.0.0.2', +fl.port, null, keep.d.phoneKey, '/api/version')).code, 200); assert.equal((await call('127.0.0.2', +fl.port, null, '', '/api/version')).code, 401);
      const fresh = (await mine({ act: 'kidLink', id: nikos.id, fresh: true })).result.link; assert.notEqual(new URL(fresh).hash.slice(1), key); assert.equal((await kid({ act: 'ask' })).code, 401, 'the old link is dead');
      s.close(); home.stop();
    })(),
    // Two concurrent parent approvals and single-parent retry after router failure both credit ONCE (60 -> 75, 1 record).
    (async () => {
      const { home, dc, nikos, time } = await make('double-credit');
      await home.net([PS], false, 0, { force: true });
      const a1 = home.family.ask(nikos.id, 15, 'game');
      dc.delay = 60;
      const [r1, r2] = await Promise.all([home.family.answer(a1.id, true), home.family.answer(a1.id, true)]);
      assert.equal(r1.answer, 'yes'); assert.equal(r2.answer, 'yes');
      assert.equal(time().left, 75, 'two concurrent approvals yield 75m, not 90m');
      assert.equal(time().bonus, 15);
      assert.equal(home.family.grantsOf(nikos.id).length, 1, 'exactly one credit record');
      assert.ok(!dc.bl.has(PS), 'device unblocked');
      home.stop();
    })(),
    (async () => {
      const { home, dc, nikos, time } = await make('retry-credit');
      await home.net([PS], false, 0, { force: true });
      const a1 = home.family.ask(nikos.id, 15, 'study');
      dc.failOnce = true;
      await assert.rejects(() => home.family.answer(a1.id, true), { code: 'away' });
      assert.equal(time().left, 75, 'credit recorded once even when router command fails');
      assert.equal(home.family.grantsOf(nikos.id).length, 1);
      assert.ok(dc.bl.has(PS), 'still closed on router until retried');
      // Retry: retries only the router command, does NOT credit again!
      const done = await home.family.answer(a1.id, true);
      assert.equal(done.answer, 'yes');
      assert.equal(time().left, 75, 'retry still leaves 75m, not 90m');
      assert.equal(home.family.grantsOf(nikos.id).length, 1, 'still one credit record');
      assert.ok(!dc.bl.has(PS), 'router unblock succeeded on retry');
      home.stop();
    })(),
    // Undoing one parent's extra time by grant ID preserves another parent's grant (15 + 30 -> undo 15 -> 30, not 0).
    (async () => {
      const { home, dc, keep, nikos, time } = await make('undo-grant', '2026-12-29T21:30:00');
      const gA = await home.family.give(nikos.id, 15);
      const gB = await home.family.give(nikos.id, 30);
      assert.equal(time().bonus, 45);
      assert.equal(home.family.grantsOf(nikos.id).length, 2);
      await home.family.undoGrant(gA.grantId);
      assert.equal(time().bonus, 30, 'Parent B +30m preserved after Parent A undo');
      assert.equal(time().left, 90);
      assert.deepEqual(home.family.grantsOf(nikos.id).map(g => g.id), [gB.grantId]);
      // Repeat undo is idempotent and does not touch gB
      await home.family.undoGrant(gA.grantId);
      assert.equal(time().bonus, 30);
      // Same when bedtime pass is active: undoing A's +15 leaves B's +30 pass alive
      home.saveSchedule({ name: 'Ύπνος', start: '21:00', end: '23:00', target: { people: [nikos.id] } });
      await home.runSchedules(); assert.equal(dc.bl.size, 2);
      const pA = await home.family.give(nikos.id, 15);
      const pB = await home.family.give(nikos.id, 30);
      assert.equal(dc.bl.size, 0);
      await home.family.undoGrant(pA.grantId);
      assert.ok(keep.d.pass[nikos.id].until > Date.now() + 25 * 60000, 'Parent B 30m pass remains active');
      assert.equal(dc.bl.size, 0);
      await home.family.undoGrant(pB.grantId);
      assert.equal(dc.bl.size, 2, 'closing once all passes are undone');
      home.stop();
    })(),
  ]);
  assert.match(toastXml('<a> & "b"', 'c', 'http://127.0.0.1/?a&b'), /&lt;a&gt; &amp; &quot;b&quot;/);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('family tests passed');
process.exit(0);
