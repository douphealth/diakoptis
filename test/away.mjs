// From anywhere: the lock, the rooms of the relay, letting a phone in and taking it back, messages, tasks and a limit for each day. Against an invented house.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keep } from '../src/keep.mjs';
import { Home } from '../src/home.mjs';
import { serve } from '../src/server.mjs';
import { Notifier } from '../src/notify.mjs';
import { cleanSub, newVapid, pass, seal } from '../src/webpush.mjs';
import { filterReport, filterState } from '../src/filter.mjs';
import { answer, cleanCode, fresh, greet, newCode, roomOf, showCode } from '../web/seal.js';
import { cleanLimit } from '../src/family.mjs';
import { fakeRelay } from './fake-relay.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-away-')), wait = ms => new Promise(r => setTimeout(r, ms)), ok = n => console.log('ok   ' + n);
const until = async (f, what, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { const r = await f(); if (r) return r; await wait(10); } assert.fail('waited for: ' + what); };
// What the browser has and Node does not.
const room = new Map(); globalThis.localStorage = { getItem: k => room.get(k) ?? null, setItem: (k, v) => room.set(k, String(v)), removeItem: k => room.delete(k) };
globalThis.document = { hidden: false, querySelector: () => ({ content: 'wss://relay' }), addEventListener() {} }; globalThis.addEventListener = () => {};
const relay = fakeRelay(); globalThis.WebSocket = relay.Socket; const { Remote, join, saved } = await import('../web/remote.js');

/* ---- the lock by itself ---- */
{
  const key = fresh(), a = await greet('me', key), h = await answer(a.hello, id => id === 'me' ? key : null), p = await a.finish(h.reply);
  h.seal.squeeze = true; const big = { k: 'view', v: { list: Array.from({ length: 300 }, (_, i) => 'συσκευή ' + i) } }, c = await h.seal.lock(big); assert.ok(c.length < JSON.stringify(big).length / 2, 'large pictures travel small'); assert.deepEqual(await p.open(c), big);
  const w = await p.lock({ k: 'do', n: 1 }); assert.deepEqual(await h.seal.open(w), { k: 'do', n: 1 }); await assert.rejects(h.seal.open(w), 'the same message does not open twice');
  const b = await greet('me', fresh()), x = await answer(b.hello, () => key), q = await b.finish(x.reply); await assert.rejects(x.seal.open(await q.lock({ k: 'hi' })), 'another key opens nothing');
  assert.equal(await answer(a.hello, () => null), null); await assert.rejects(answer(new Uint8Array([0, 1, 2]), () => key));
  const e = await greet('me', key), y = await answer(e.hello, () => key), z = await e.finish(y.reply), t = await z.lock({ k: 'do' }); t[t.length - 1] ^= 1; await assert.rejects(y.seal.open(t), 'a changed message does not open');
  const code = newCode(); assert.equal(cleanCode(showCode(code).toLowerCase()), code); for (const s of ['', 'ABC', 'ABCD-EFGH-IJKL', null]) assert.equal(cleanCode(s), ''); assert.equal((await roomOf('a')).length, 32);
  ok('the lock holds');
}
/* ---- messages to a phone: what the phone would open ---- */
{
  const me = crypto.createECDH('prime256v1'); me.generateKeys(); const auth = crypto.randomBytes(16), sub = cleanSub({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: me.getPublicKey('base64url'), auth: auth.toString('base64url') } }); assert.ok(sub);
  const m = seal(sub, 'Νίκος'), salt = m.subarray(0, 16), pub = m.subarray(21, 86), h = (k, d) => crypto.createHmac('sha256', k).update(d).digest(), grow = (s, i, f, n) => h(h(s, i), Buffer.concat([Buffer.from(f), Buffer.from([1])])).subarray(0, n);
  const ikm = grow(auth, me.computeSecret(pub), Buffer.concat([Buffer.from('WebPush: info\0'), me.getPublicKey(), pub]), 32), d = crypto.createDecipheriv('aes-128-gcm', grow(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), grow(salt, ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(m.subarray(-16));
  assert.equal(Buffer.concat([d.update(m.subarray(86, -16)), d.final()]).toString(), 'Νίκος\x02');
  // The example of RFC 8291, letter for letter.
  const own = crypto.createECDH('prime256v1'); own.setPrivateKey(Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url'));
  assert.equal(seal({ keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, 'When I grow up, I want to be a watermelon', { salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), own }).toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  const v = newVapid(), [, jwt] = /t=([^,]+)/.exec(pass(v, sub.endpoint)), [a, b, s] = jwt.split('.'), raw = Buffer.from(v.pub, 'base64url'); assert.ok(crypto.verify('sha256', Buffer.from(a + '.' + b), { key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))); assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://fcm.googleapis.com');
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://192.168.1.1/x', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.example/x', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x']) assert.equal(cleanSub({ ...sub, endpoint }), null, endpoint);
  ok('messages are sealed the way phones expect, and go nowhere else');
}
assert.deepEqual(
  await Promise.all([['on', 'on'], ['on', 'off'], ['on', 'unknown'], ['off', 'on'], ['off', 'off'], ['unknown', 'unknown'], ['unknown', 'off']].map(([h, p]) => filterState('10.0.0.1', async s => s ? h : p))),
  ['on', 'partial', 'partial', 'pc', 'off', 'unknown', 'off'],
);
assert.deepEqual(await filterReport('10.0.0.1', async s => s ? 'on' : 'off'), { state: 'partial', router: 'on', pc: 'off' });
ok('the filter reports router and computer separately and never overstates coverage');

/* ---- a whole house ---- */
const PC = '10:00:00:00:00:01', TAB = '6A:00:00:00:00:03', MUM = '6A:00:00:00:00:04';
class Box { constructor(list) { Object.assign(this, { kind: 'deco', host: '192.168.68.1', name: 'Deco', list, bl: new Set() }); this.constructor = { flow: true }; } async login() { return true; } async clients() { return this.list.filter(c => !this.bl.has(c.mac)).map(c => ({ online: true, down: 0, up: 0, ...c })); } async blocked() { return [...this.bl].map(mac => ({ mac, name: '', type: '' })); } async nodes() { return []; } async setBlocked(want, on) { for (const d of want) on ? this.bl.add(d.mac) : this.bl.delete(d.mac); return { blocked: new Set(this.bl), missed: [] }; } }
const keep = new Keep(dir), t = { now: new Date('2027-01-03T15:00:00').getTime() }, box = new Box([{ mac: PC, ip: '192.168.68.10' }, { mac: TAB, ip: '192.168.68.21', name: 'iPad' }, { mac: MUM, ip: '192.168.68.22', name: 'iPhone' }]); // a Sunday
const home = new Home(keep, { router: box, clock: () => new Date(t.now), where: async () => ({ ip: '127.0.0.1', mac: PC, router: '192.168.68.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {}, ports: async () => [] });
const notes = new Notifier(keep, { show: async () => true }), srv = serve(home, keep, { port: 0, phonePort: 0, notes, relay: 'wss://relay', Socket: relay.Socket, firstWait: 20, filter: async () => ({ state: 'partial', router: 'on', pc: 'off' }), lan: () => '127.0.0.1' }), port = await srv.listen(), sent = []; srv.outside.post = async (v, sub, note) => { sent.push({ to: sub.endpoint.split('/').at(-1), ...note }); return sub.endpoint.endsWith('old') ? 'gone' : 'sent'; };
const pc = async (act, b = {}) => { const r = await fetch(`http://127.0.0.1:${port}/api/do`, { method: 'POST', headers: { 'X-Home': '1' }, body: JSON.stringify({ act, ...b }) }), j = await r.json(); if (!r.ok) throw j; return j.result; };
const fails = async (p, code) => { const e = await p.then(() => null, x => x); assert.equal(e?.error, code); };
const phone = () => { const p = { views: [], down: [] }; p.wire = new Remote(v => p.views.push(v), w => p.down.push(w)); Object.defineProperty(p, 'v', { get: () => p.views.at(-1) }); return p; };
try {
  await home.start(); clearInterval(home.clock); clearTimeout(home.next); home.stopped = true; await home.login('ok', false, 'admin', 'primary');
  const nikos = await pc('savePerson', { person: { name: 'Νίκος', kid: true, deviceIds: [TAB], limit: { on: true, week: 60, weekend: 120 } } });
  const before = relay.seen.length; assert.equal(relay.houses.size, 0, 'nothing calls out until the owner asks');
  const r = await pc('pairPhone'); assert.match(r.link, /^https:\/\/diakoptis\.pages\.dev\/app\/#p=\w{12}$/); await until(() => srv.outside.pairing.line.up, 'the pairing line');
  await fails(join(newCode(), 'x'), 'code'); const me = await join(r.code, 'iPhone<script>'); assert.equal(me.kid, false); assert.deepEqual(saved(), me); await fails(join(r.code, 'second'), 'code'); ok('a code lets one phone in, once');
  const mum = phone(); await until(() => mum.v, 'the house on the phone'); assert.equal(mum.v.local, false); assert.equal(mum.v.devices.length, 3); assert.equal(mum.v.away.me, me.id); assert.equal(mum.v.away.pairing, undefined); assert.equal(mum.v.away.phones[0].name, 'iPhonescript');
  await mum.wire.act('phoneName', { id: me.id, name: 'Μαμά' }); await mum.wire.act('net', { ids: [TAB], on: false, force: true }); assert.ok(box.bl.has(TAB)); await until(() => mum.v.devices.find(d => d.id === TAB).blocked, 'the phone to see it'); await mum.wire.act('net', { ids: [TAB], on: true, force: true }); assert.ok(!box.bl.has(TAB)); ok('a phone far away closes and opens');
  for (const a of ['login', 'quit', 'applyUpdate', 'exportBackup', 'pairPhone', 'awayOn', 'phone']) await fails(mum.wire.act(a, { on: true }), 'computer'); await fails(mum.wire.act('constructor'), 'act');
  const flat = Buffer.concat(relay.seen.slice(before)).toString('latin1'); for (const w of ['iPad', 'devices', Buffer.from('Νίκος').toString('latin1'), TAB, keep.d.away.secret, me.key]) assert.ok(!flat.includes(w), 'the relay could read ' + w); ok('the relay reads nothing');
  /* the child's phone: remote parent sees pairing session lifecycle & expiry without secret code leak */
  const mine = localStorage.getItem('diakoptis.home');
  const kExp = await mum.wire.act('pairPhone', { kid: nikos.id });
  await until(() => mum.v.away.pairStatus?.id === kExp.id, 'remote parent sees active pairStatus');
  assert.equal(mum.v.away.pairing, undefined, 'secret code is never broadcast to remote phones');
  srv.outside.stopPair(); srv.outside.changed();
  await until(() => mum.v.away.pairStatus === null, 'remote parent sees expired/stopped pairing');
  const k = await mum.wire.act('pairPhone', { kid: nikos.id }); await until(() => srv.outside.pairing.line.up, 'the second pairing line'); const kidKeys = await join(k.code, 'Android'); assert.equal(kidKeys.kid, true); const kid = phone(); await until(() => kid.v, 'the child’s page');
  await until(() => mum.v.away.paired?.id === k.id && mum.v.away.paired.phoneId === kidKeys.id, 'remote parent gets exact pairing confirmation');
  assert.deepEqual([kid.v.kid, kid.v.name, 'devices' in kid.v], [true, 'Νίκος', false]); for (const a of ['net', 'phoneOut', 'giveTime', 'pairPhone']) await fails(kid.wire.act(a, { ids: [TAB], on: true, id: me.id }), 'act'); ok('a child’s phone can only look and ask');
  const { id: task } = await mum.wire.act('saveTask', { task: { pid: nikos.id, name: 'Δωμάτιο', minutes: 15 } }); await until(() => kid.v.tasks.length, 'the task'); await fails(mum.wire.act('saveTask', { task: { pid: nikos.id, name: ' ', minutes: 15 } }), 'invalid');
  const sub = n => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: newVapid().pub, auth: crypto.randomBytes(16).toString('base64url') } }); await mum.wire.push(sub('mum')); await kid.wire.push(sub('kid')); await fails(kid.wire.push({ endpoint: 'https://192.168.68.1/', keys: {} }), 'invalid'); await kid.wire.act('pushTry'); assert.equal(sent.pop().to, 'kid');
  await kid.wire.act('taskDone', { id: task }); await until(() => sent.find(s => s.to === 'mum' && /Δωμάτιο/.test(s.title)), 'the message to the parent'); await fails(kid.wire.act('taskDone', { id: task }), 'asked'); await until(() => mum.v.asks.length, 'the question');
  await kid.wire.act('ask', { minutes: 30, why: 'game' }); await until(() => mum.v.asks.length === 2, 'a second question next to it'); const a = mum.v.asks.find(x => x.task); await mum.wire.act('answerAsk', { id: a.id, yes: true }); await until(() => kid.v.tasks[0].state === 'yes' && kid.v.time.bonus === 15, 'the reward'); assert.ok(sent.some(s => s.to === 'kid' && /\+15/.test(s.title))); assert.equal(kid.v.ask.answer, '', 'the other question still waits'); await mum.wire.act('answerAsk', { id: mum.v.asks.find(x => !x.task).id, yes: false }); ok('a task earns time');
  /* a limit for each day, and a word before the end */
  const days = [90, 10, 20, 30, 40, 50, 60]; await mum.wire.act('savePerson', { person: { id: nikos.id, name: 'Νίκος', limit: { on: true, week: 60, weekend: 120, days } } }); const P = keep.d.people[0]; assert.deepEqual([0, 1, 6].map(i => home.family.limitOf(P, t.now + i * 864e5)), [90, 10, 60]); assert.equal(cleanLimit({ on: true, days: [1, 2] }).days, undefined); assert.equal(cleanLimit({ days: [-5, 9999, 'x', 1, 1, 1, 1] }).days[1], 1440);
  home.family.using = new Set([nikos.id]); const key = '2027-01-03'; keep.d.time[key].p[nikos.id] = (90 + 15 - 7) * 60; sent.length = 0; home.family.remind(); home.family.remind(); await wait(20); assert.deepEqual(sent.map(s => [s.to, s.title]), [['kid', 'Μένουν 7 λεπτά']]); ok('every day has its own limit, and the child hears before the end');
  t.now = new Date('2027-01-03T19:05:00').getTime(); home.family.remind(); home.family.remind(); await wait(20); assert.deepEqual(sent.filter(s => s.tag === 'week').map(s => [s.to, s.body]), [['mum', 'Νίκος: 1ω 38λ']]); ok('the week arrives on Sunday evening, once');
  const fc = await mum.wire.act('filterCheck'); assert.deepEqual([fc.state, fc.router, fc.pc], ['partial', 'on', 'off']);
  /* trouble on the way */
  const n = mum.views.length; relay.kill(); await until(() => srv.outside.line?.up, 'the home to call again'); await until(() => mum.views.length > n, 'the phone to come back', 8000); await until(() => kid.wire.up, 'the child’s phone too', 8000); ok('the line comes back by itself');
  relay.tamper = c => { const b = new Uint8Array(c.slice(0)); if (b[0] === 1 || b[4] === 1) b[b.length - 1] ^= 1; return b.buffer; }; await fails(mum.wire.act('net', { ids: [MUM], on: false, force: true }), 'program'); relay.tamper = null; assert.ok(!box.bl.has(MUM), 'a changed order does nothing'); await until(() => mum.wire.up, 'after the trouble', 8000); ok('a changed message does nothing');
  /* taking it back */
  const safe = JSON.stringify(await pc('exportBackup')); for (const w of [me.key, keep.d.away.secret, keep.d.away.vapid.key.d]) assert.ok(!safe.includes(w)); assert.match(safe, /Δωμάτιο/);
  kid.down.length = 0; await pc('deletePerson', { id: nikos.id }); await until(() => kid.down.includes('key'), 'the child’s phone to be let go'); assert.equal(keep.d.away.phones.length, 1); assert.equal(keep.d.tasks.length, 0);
  mum.down.length = 0; await pc('phoneOut', { id: me.id }); await until(() => mum.down.includes('key'), 'the phone to be let go'); await fails(mum.wire.act('net', { ids: [TAB], on: false }), 'program'); localStorage.setItem('diakoptis.home', mine); const again = phone(); await until(() => again.down.includes('key'), 'the old key to be refused'); assert.equal(again.views.length, 0); ok('a phone that was removed stays out');
  await pc('awayOn', { on: false }); assert.equal(srv.outside.line, null); await wait(60); const q = relay.seen.length; await wait(120); assert.equal(relay.seen.length, q); ok('switched off means silent');
} finally { srv.close(); home.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log('from anywhere: all well'); process.exit(0);
