import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { measure, SpeedTest } from '../src/speed.mjs';
import { serve } from '../src/server.mjs';
import { available, mbps } from '../web/traffic.js';
import { affected, overlaps } from '../web/planner.js';
import { Box } from '../src/router/web.mjs';

assert.equal(mbps(125), 1);
assert.equal(available({ kind: 'tv', measured: true, online: true, down: 0, up: 0 }), true);
assert.equal(available({ kind: 'tv', measured: false, online: true }), false);
assert.equal(available({ kind: 'tv', measured: true, online: true, blocked: true }), false);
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

let ms = 0, data = 0;
const stages = [];
const sample = await measure(new AbortController().signal, s => stages.push(s.stage),
  async (dir, bytes) => { data += bytes; ms += bytes ? bytes / (dir === 'down' ? 10000 : 1000) : 14; }, () => ms);
assert.deepEqual(sample, { ping: 14, down: 80, up: 8 });
assert.deepEqual([...new Set(stages)], ['down', 'up']);
assert.ok(data > 0 && data <= 63000000);
let max = 0;
await measure(new AbortController().signal, () => {}, async (dir, n) => { max += n; }, () => 0);
assert.equal(max, 62375000);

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
  assert.equal(calls, 8, 'an incomplete download is rejected before upload');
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
