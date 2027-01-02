import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { measure, steady, SpeedTest } from '../src/speed.mjs';
import { serve } from '../src/server.mjs';
import { available, mbps, quality } from '../web/traffic.js';
import { affected, overlaps } from '../web/planner.js';
import { Box } from '../src/router/web.mjs';

assert.equal(mbps(125), 1);
assert.equal(available({ kind: 'tv', measured: true, online: true, down: 0, up: 0 }), true);
assert.equal(available({ kind: 'tv', measured: false, online: true }), false);
assert.equal(available({ kind: 'tv', measured: true, online: true, blocked: true }), false);
// Connection quality: respects upload and keeps unknown latency unknown.
{
  const lowUp = quality({ stage: 'done', down: 120, up: 0.05, ping: 12 });
  assert.notEqual(lowUp.cls, 'v-great', '0.05 Mbps upload is never an excellent line');
  assert.notEqual(lowUp.cls, 'v-good');
  assert.equal(lowUp.uses.video.level, 'great');
  assert.equal(lowUp.uses.calls.level, 'poor');
  assert.equal(lowUp.uses.gaming.level, 'poor');
  const noPing = quality({ stage: 'done', down: 120, up: 30 });
  assert.notEqual(noPing.cls, 'v-great', 'missing latency is never assumed to be 50 ms');
  assert.equal(noPing.uses.gaming.level, 'unknown');
  assert.equal(noPing.uses.calls.level, 'unknown');
  assert.match(noPing.uses.gaming.text[0], /άγνωστη/);
  const great = quality({ stage: 'done', down: 120, up: 30, ping: 12 });
  assert.equal(great.cls, 'v-great');
  assert.deepEqual([great.uses.video.level, great.uses.calls.level, great.uses.gaming.level], ['great', 'great', 'great']);
  const slow = quality({ stage: 'done', down: 8, up: 1, ping: 90 });
  assert.equal(slow.cls, 'v-slow');
}
const box = new Box('127.0.0.1');
assert.equal(box.rate('a', 0, 0).rates, false);
box.last.get('a').at -= 3000;
assert.equal(box.rate('a', 0, 0).rates, true);
box.last.get('a').at -= 3000;
const reading = box.rate('a', 375000, 750000);
assert.ok(Math.abs(mbps(reading.down) - 1) < .02 && Math.abs(mbps(reading.up) - 2) < .04);
assert.equal(box.rate('a', 100, null).rates, false);

const sun = { days: [0], start: '22:30', end: '07:00' };
assert.equal(overlaps(sun, { days: [1], start: '06:30', end: '08:00' }), true);
assert.equal(overlaps(sun, { days: [1], start: '07:00', end: '08:00' }), false);
assert.equal(overlaps(sun, { ...sun, days: [1] }), false);
const clients = [{ id: 'a', room: 'hall' }, { id: 'b', protected: true, room: 'hall' }, { id: 'c', fixed: true }, { id: 'd', kind: 'router' }, { id: 'e', behind: true }];
assert.deepEqual(affected({ all: true }, clients), [clients[0]]);
assert.deepEqual(affected({ ids: ['b'] }, clients), [clients[1]]);
assert.deepEqual(affected({ rooms: ['hall'] }, clients), [clients[0]]);

// A line of known speed (MB/s for each request), played in real time. hold: how long the server keeps request n waiting.
const line = (down, up, { hold = () => 0, stuck = () => false, seen = {} } = {}) => async (dir, bytes, signal, take) => {
  if (!bytes) return 14;
  const n = seen[dir] = (seen[dir] || 0) + 1, rate = (dir === 'down' ? down : up) * 1000;
  seen.bytes = (seen.bytes || 0) + bytes; seen.most = Math.max(seen.most || 0, dir === 'down' ? bytes : 0);
  await wait(hold(dir, n), null, { signal });
  if (stuck(dir, n)) await wait(60000, null, { signal });
  const start = performance.now(); let last = start, left = bytes;
  while (left > 0) {
    await wait(10, null, { signal });
    const now = performance.now(), part = Math.min(left, (now - last) * rate);
    if (dir === 'down') take(last, now, part);
    left -= part; last = now;
  }
  if (dir === 'up') take(start, last, bytes);
};
const near = (got, want, off = .15) => assert.ok(Math.abs(got / want - 1) < off, `${got} is not near ${want}`);
const go = (...a) => { const stages = [], parts = []; return measure(new AbortController().signal, s => { stages.push(s.stage); if (s.part) parts.push(s.part); }, line(...a), 1).then(r => ({ ...r, stages: [...new Set(stages)], parts })); };
const seen = {}, [plain, held, one, slow] = await Promise.all([
  go(2.5, .625, { seen }),                                                                  // 4 requests: 80 down, 20 up
  go(2.5, .625, { hold: (dir, n) => dir === 'down' ? n * 120 : 0 }),                        // the server answers late
  go(2.5, .625, { stuck: (dir, n) => n === 2 }),                                            // one request never ends
  go(.05, .03),                                                                             // 1.6 down, about 1 up
]);
near(plain.down, 80); near(plain.up, 20); assert.equal(plain.ping, 14);
assert.deepEqual(plain.stages, ['down', 'up']);
assert.ok(plain.parts.length && plain.parts.every(x => x > 0 && x <= 1));
near(held.down, 80, .2);
near(one.down, 60, .2); assert.ok(one.up > 10, 'one stuck request does not become the result');
near(slow.down, 1.6); near(slow.up, .96, .35);
assert.ok(seen.most <= 10e6, 'the server refuses bigger downloads');
const fast = {}; await measure(new AbortController().signal, () => {}, line(400, 200, { seen: fast }), 1);
assert.ok(fast.bytes <= 60e6, `${fast.bytes} is more than what is promised on the screen`);
assert.ok(Math.abs(steady([{ from: 0, to: 1000, bytes: 1e6 }], 0, 1000) - 8) < .01);
await assert.rejects(() => measure(new AbortController().signal, () => {}, async (dir, n) => { if (n) throw Error('lost'); return 9; }, 1), /lost/);
const sample = { ping: 14, down: 80, up: 8 };

const originalFetch = globalThis.fetch;
try {
  let calls = 0;
  globalThis.fetch = async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(new URL(url).origin, 'https://speed.cloudflare.com');
    assert.equal(opts.headers['X-Key'], undefined);
    calls++;
    return new Response(new Uint8Array(0), { headers: { 'Content-Type': 'application/octet-stream' } });
  };
  await assert.rejects(() => measure(new AbortController().signal, () => {}), /incomplete/);
  assert.ok(calls <= 15, 'an incomplete download is rejected before upload');
  globalThis.fetch = async () => new Response('sign in', { headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(() => measure(new AbortController().signal, () => {}), /response/, 'a hotel sign-in page is not a line');
  globalThis.fetch = async () => new Response(new Uint8Array(0), { headers: { 'Content-Type': 'application/octet-stream', 'Server-Timing': 'cfSpeedEdge;dur=3, cfSpeedWorker;dur=5000' } });
  let ping; await assert.rejects(() => measure(new AbortController().signal, s => { ping = s.ping; }), /incomplete/);
  assert.equal(ping, 1, 'the wait of the server is not the latency of the line');
} finally { globalThis.fetch = originalFetch; }

const pause = signal => wait(1000, null, { signal });
const run = new SpeedTest(() => {}, pause);
assert.equal(run.view.stage, 'idle');
assert.equal(run.start(), true);
assert.equal(run.start(), false, 'no duplicate transfer');
run.stop(); await run.done;
assert.equal(run.view.stage, 'stopped');
assert.equal(run.view.history.length, 0);
const short = new SpeedTest(() => {}, pause, 15);
short.start(); await short.done;
assert.equal(short.view.stage, 'error');
const history = new SpeedTest(() => {}, async () => sample);
for (let i = 0; i < 7; i++) { history.start(); await history.done; }
assert.equal(history.view.history.length, 5);
history.run = async (signal, report) => { report({ stage: 'up', down: 80, ping: 14 }); throw Error('upload'); };
history.start(); await history.done;
assert.equal(history.view.stage, 'error');
assert.equal(history.view.failed, 'up');
assert.equal(history.view.down, 80);
assert.equal(history.view.up, undefined);
assert.equal(history.view.history.length, 5);

// Test both the local program and a paired phone, without contacting any external service.
const home = Object.assign(new EventEmitter(), {
  push() { this.emit('change'); }, watch() {}, view() { return { devices: [] }; },
  family: { kidOf: (same, key) => key === 'kid' ? 'child' : null, kidView: () => ({}) },
});
const keep = { d: { phoneKey: 'owner', prefs: {} }, saveNow() {} };
let count = 0;
const server = serve(home, keep, { port: 0, phonePort: 0, lan: () => '127.0.0.1', far: () => '',
  measure: async (signal, report) => { count++; report({ stage: 'down', ping: 14 }); await wait(60, null, { signal }); return sample; } });
try {
  const local = `http://127.0.0.1:${await server.listen()}`;
  await server.setPhone(true);
  const remote = new URL(server.phoneLink()).origin;
  const post = (url, key, act = 'startSpeed') => fetch(url + '/api/do', {
    method: 'POST', headers: { 'X-Home': '1', 'X-Key': key }, body: JSON.stringify({ act }),
  });
  const read = async (url, key) => {
    const r = await fetch(url + '/api/live', { headers: { 'X-Home': '1', 'X-Key': key } });
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    const { value } = await reader.read(); await reader.cancel();
    return JSON.parse(value.split('\n')[0].slice(6));
  };
  assert.equal((await read(local, '')).speedTest.stage, 'idle');
  assert.equal((await read(remote, 'kid')).speedTest, undefined);
  assert.equal((await post(remote, 'kid')).status, 400);
  assert.equal((await post(remote, 'bad')).status, 401);
  assert.equal(count, 0);
  assert.equal((await post(remote, 'owner')).status, 200);
  await wait(120);
  assert.equal(count, 1);
  assert.equal((await read(local, '')).speedTest.history[0].down, 80);
  assert.equal((await post(local, '')).status, 200);
  assert.equal((await post(remote, 'owner', 'stopSpeed')).status, 200);
  await wait(40);
  assert.equal((await read(remote, 'owner')).speedTest.stage, 'stopped');
} finally { server.close(); }
console.log('ok traffic, speed test, schedules and access from a phone');
