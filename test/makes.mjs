// The whole program in a home with each make of router, alone and with a Deco behind it: find, sign in, close, open, restart.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DRIVERS, findTopology } from '../src/router/find.mjs';
import { MAKES, SUPPORTED, makeOf } from '../web/makes.js';
import { Home } from '../src/home.mjs';
import { Keep } from '../src/keep.mjs';
import { FAKES, A, B, PASS, standAt } from './fake-routers.mjs';
import { fakeDeco } from './fake-deco.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-makes-')), ON = 'AA:BB:CC:00:00:77', GATE = '127.0.0.1', FAR = '127.0.1.1', two = process.platform !== 'darwin';
assert.deepEqual(DRIVERS.map(D => D.kind).filter(k => !MAKES[k]?.where || !MAKES[k].why.length), [], 'every make tells where its password is'); assert.equal(SUPPORTED.length, DRIVERS.length + 2); assert.ok(makeOf('something new').where.length === 2);

async function build(D, deco) {
  standAt(deco ? FAR : GATE); const f = await FAKES[D.kind](), dc = deco && await fakeDeco({ clients: [{ mac: ON.replaceAll(':', '-'), ip: '192.168.68.103', name: 'Console', client_type: 'game_console', connection_type: ['band5'] }], nodes: [{ mac: '84-D8-1B-10-20-6C', device_ip: '192.168.68.1', nickname: 'living_room', device_model: 'M4R', role: 'master', group_status: 'connected' }] });
  return { D, deco, f, dc };
}
async function live({ D, deco, f, dc }) {
  const others = Object.fromEntries(DRIVERS.map(X => [X.kind, { port: f.port, tls: false }])), keep = new Keep(path.join(dir, D.kind + !!deco));
  const home = new Home(keep, { where: async () => ({ ip: '127.0.0.9', mac: '02:00:00:00:00:09', router: GATE }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {}, find: (g, o) => findTopology(g, { ...o, others, speedport: { port: 1, plain: true }, deco: { port: dc ? dc.port : 1 }, way: async () => deco ? [GATE, FAR] : [GATE] }) });
  try {
    await home.start(); let v = home.view(GATE);
    assert.deepEqual([v.router.kind, v.router.ready, !!v.mesh?.found], [D.kind, false, !!deco], 'found, and waits for the password'); assert.equal(v.router.host, deco ? FAR : GATE);
    await assert.rejects(home.login('nope', false, undefined, 'primary'), e => e.code === 'password'); await home.login(PASS, false, undefined, 'primary'); if (deco) await home.login('let-me-in', false, undefined, 'mesh');
    v = home.view(GATE); assert.equal(v.router.ready, true); assert.equal(v.router.canRestart, !!home.box.restart); const dev = id => home.view(GATE).devices.find(d => d.id === id), ids = deco ? [A, ON] : [A, B];
    assert.ok(ids.every(i => dev(i)?.online && !dev(i).blocked), 'both here and open');
    await home.close(ids); assert.ok(ids.every(i => dev(i).blocked), 'both closed'); assert.ok((await home.box.blocked()).some(q => q.mac === A), 'on the router itself'); if (deco) assert.deepEqual([...dc.state.blocked.keys()], [ON.replaceAll(':', '-')]);
    await home.refresh(); assert.ok(ids.every(i => dev(i).blocked), 'and it holds');
    if (home.box.restart) { await home.restartRouter(); assert.deepEqual(f.st.log.filter(x => x === 'reboot'), ['reboot']); } else await assert.rejects(home.restartRouter(), e => e.code === 'unsupported');
    await home.net(ids, true); assert.ok(ids.every(i => !dev(i).blocked), 'both open'); assert.ok(!(await home.box.blocked()).some(q => ids.includes(q.mac)), 'nothing left on the router'); if (deco) assert.equal(dc.state.blocked.size, 0);
    assert.ok(home.view(GATE).log.every(l => !JSON.stringify(l).includes(PASS)), 'the password is nowhere in the story');
    console.log('ok  ', D.label, deco ? '+ Deco' : '');
  } catch (e) { process.exitCode = 1; console.log('FAIL', D.label, deco ? '+ Deco' : '', '\n   ', String(e.stack).split('\n').filter(l => l.trim()).slice(0, 10).join('\n    ')); } finally { home.stop(); f.close(); if (dc) dc.close(); }
}
// Homes do not share anything, so they can live at the same time.
const homes = []; for (const D of DRIVERS) for (const deco of two ? [false, true] : [false]) homes.push(await build(D, deco));
await Promise.all(homes.map(live));
fs.rmSync(dir, { recursive: true, force: true }); console.log(process.exitCode ? 'makes FAILED' : 'makes passed'); process.exit();
