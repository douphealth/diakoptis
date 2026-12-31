// What is closed stays closed: across two networks, a reset router, a busy router and devices that are out of the house.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Keep } from '../src/keep.mjs';
import { Home } from '../src/home.mjs';
import { Deco } from '../src/router/deco.mjs';
import { fakeDeco, HOUSE } from './fake-deco.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-hold-')), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(20); } return false; };
class Box {
  constructor(kind, host, list) { Object.assign(this, { kind, host, name: kind === 'deco' ? 'TP-Link Deco' : 'Speedport Plus 2', list, bl: new Set(), calls: 0, down: false, busy: 0 }); this.constructor = { flow: kind === 'deco' }; }
  async login(p) { if (this.busy-- > 0) throw Object.assign(new Error('busy'), { code: 'busy' }); if (p !== 'ok') throw Object.assign(new Error('bad'), { code: 'password' }); this.password = p; return true; }
  #up() { if (this.down) throw Object.assign(new Error('timeout'), { code: 'away' }); }
  async clients() { this.#up(); return this.list.map(c => ({ online: true, ...c })).filter(c => !this.bl.has(c.mac)); }
  async blocked() { this.#up(); return [...this.bl].map(mac => ({ mac, name: '', type: '' })); }
  async nodes() { return []; }
  async setBlocked(want, on) { this.#up(); this.calls++; for (const d of want) on ? this.bl.add(d.mac) : this.bl.delete(d.mac); return { blocked: new Set(this.bl), missed: [] }; }
}
const PC = '10:00:00:00:00:01', SW = 'BC:CE:25:00:00:02', PH = '6A:00:00:00:00:03', TB = '6A:00:00:00:00:04', OUT = ['6A:00:00:00:00:11', '6A:00:00:00:00:12', '6A:00:00:00:00:13', '6A:00:00:00:00:14', '6A:00:00:00:00:15'];
const make = (name, more = {}) => {
  const keep = new Keep(path.join(dir, name));
  const sp = new Box('speedport', '192.168.1.1', [{ mac: TB, ip: '192.168.1.30', name: 'Tablet' }]);
  const dc = new Box('deco', '192.168.68.1', [{ mac: PC, ip: '192.168.68.10', name: 'PC' }, { mac: SW, ip: '192.168.68.20', name: 'Switch' }, { mac: PH, ip: '192.168.68.21', name: 'Phone' }]);
  const base = { where: async () => ({ ip: '192.168.68.10', mac: PC, router: '192.168.68.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {} };
  const home = new Home(keep, more.find ? { ...base, find: more.find(sp, dc) } : { ...base, router: sp, meshRouter: dc });
  return { keep, sp, dc, home, see: m => home.view().devices.find(d => d.id === m) };
};
const both = async h => { await h.login('ok', false, 'admin', 'primary'); await h.login('ok', false, 'admin', 'mesh'); };

try {
  await Promise.all([
    // A closed device that jumps to the other Wi-Fi is closed there too, and one opened behind our back closes again.
    (async () => {
      const { sp, dc, home, keep, see } = make('jump'); await home.start(); await both(home);
      await home.net([SW], false, 0, { force: true });
      assert.ok(dc.bl.has(SW)); assert.ok(!sp.bl.has(SW), 'no rule where it does not live'); assert.equal(see(SW).held, true);
      sp.list.push({ mac: SW, ip: '192.168.1.44', name: 'Switch' }); await home.refresh(); assert.ok(await until(() => sp.bl.has(SW)), 'follows it to the other network');
      dc.bl.clear(); home.meshAskedBlocked = 0; await home.refresh(); assert.ok(await until(() => dc.bl.has(SW)), 'survives a router that forgot'); assert.ok(keep.d.log.some(e => /ξανάκλεισε/.test(e.text[0])));
      await home.net([SW], true, 0, { force: true }); await home.refresh(); await wait(60);
      assert.equal(sp.bl.size + dc.bl.size, 0, 'opens on both and stays open'); assert.deepEqual(keep.d.held, {}); home.stop();
    })(),
    // A Deco that has forgotten us is signed in to again, without anyone noticing.
    (async () => {
      const f = await fakeDeco({ clients: HOUSE }), d = new Deco('127.0.0.1', { port: f.port }); await d.login('let-me-in');
      for (const how of ['sealed', 'plain']) { f.state.expired = how; assert.equal((await d.clients()).length, HOUSE.length, how); }
      f.state.expired = 'sealed'; const r = await d.setBlocked([{ mac: HOUSE[2].mac, name: 'Switch' }], true); assert.deepEqual(r.missed, []); assert.equal(f.state.blocked.size, 1); assert.equal(f.state.logins, 4);
      await assert.rejects(new Deco('127.0.0.1', { port: f.port }).login('wrong'), e => e.code === 'password'); f.close();
    })(),
    // A real Deco needs seconds for its list of devices. A press does not wait behind it, nobody asks for the same list twice, and one lost sign-in is renewed once.
    (async () => {
      const f = await fakeDeco({ clients: HOUSE }), d = new Deco('127.0.0.1', { port: f.port }), keep = new Keep(path.join(dir, 'slow')), id = HOUSE[2].mac.replace(/-/g, ':');
      const home = new Home(keep, { where: async () => ({ ip: '192.168.50.2', mac: PC, router: '192.168.50.1' }), scan: async () => new Map(), table: async () => new Map(), ping: async () => 3, poke: async () => {}, router: d });
      await home.start(); await home.login('let-me-in', false, 'admin', 'primary'); f.state.slow = 1500;
      const t = Date.now(), all = Promise.all([1, 2, 3, 4].map(() => home.refresh())); await wait(100); await home.net([id], false); const took = Date.now() - t;
      assert.ok(took < 1200, 'the press waited for the list: ' + took + ' ms'); assert.equal(f.state.blocked.size, 1); await all; assert.equal(f.state.lists, 1, 'one list for everyone who asked'); assert.equal(home.isCut(id), true);
      f.state.slow = 0; const before = f.state.logins; f.state.stok = null; const [l, r] = await Promise.all([d.clients(), d.setBlocked([{ mac: id }], false)]);
      assert.equal(l.length >= HOUSE.length - 1, true); assert.deepEqual(r.missed, []); assert.equal(f.state.logins, before + 1, 'one new sign-in for both'); home.stop(); f.close();
    })(),
    // A timer ends when it says, not at the next round of the clock.
    (async () => {
      const { dc, home, keep } = make('sharp'); await home.start(); const t = Date.now(); await both(home); await home.net([SW], false, 1, { force: true }); keep.d.until[SW] = t + 5800;
      assert.ok(await until(() => !dc.bl.has(SW), 9000)); const late = Date.now() - t - 5800; assert.ok(late >= 0 && late < 1500, 'opened ' + late + ' ms late'); home.stop();
    })(),
    // Two orders at once, from two phones: the last one counts.
    (async () => {
      const { dc, home, keep } = make('order'); await home.start(); await both(home); const real = dc.setBlocked.bind(dc); dc.setBlocked = async (w, on) => { await wait(120); return real(w, on); };
      // One after the other on purpose: two timers of 10 and 20 ms may ring in the other order on a busy computer.
      const press = async (...l) => { const all = []; for (const on of l) { all.push(home.net([SW], on)); await wait(10); } await Promise.all(all); };
      await press(false, true); assert.equal(dc.bl.size, 0, 'the later opening wins'); assert.deepEqual(keep.d.held, {});
      await press(false, true, false); assert.ok(dc.bl.has(SW), 'the later closing wins'); assert.ok(keep.d.held[SW]); home.stop();
    })(),
    // The list of the router was read just before a press and arrives after it: the press is not forgotten.
    (async () => {
      const { sp, dc, home } = make('stale'); await home.start(); await both(home); await home.net([SW], false); await home.net([TB], false);
      for (const [b, m, k] of [[dc, SW, 'meshAskedBlocked'], [sp, TB, 'askedBlocked']]) {
        const real = b.blocked.bind(b); let read = false; b.blocked = async () => { const l = await real(); read = true; await wait(150); return l; };
        home[k] = 0; const r = home.refresh(); await until(() => read); await home.net([m], true); await r; b.blocked = real;
        assert.equal(home.isCut(m), false, 'an old list is not believed'); await home.net([m], false); assert.ok(b.bl.has(m), 'and the next press counts');
      }
      home.stop();
    })(),
    // One router away: the other still does its part. What could not be opened is opened when it is back.
    (async () => {
      const { sp, dc, home, keep } = make('half'); sp.list.push({ mac: PH, ip: '192.168.1.45', name: 'Phone' }); await home.start(); await both(home);
      await home.net([PH], false, 0, { force: true }); assert.ok(sp.bl.has(PH) && dc.bl.has(PH));
      home.router.ready = false; await home.net([PH], true, 0, { force: true }).catch(() => {}); assert.ok(!dc.bl.has(PH));
      home.router.ready = true; await home.net([PH], true, 0, { force: true }); assert.ok(!sp.bl.has(PH));
      sp.down = true; await assert.rejects(home.net([TB], false, 0, { force: true }), { code: 'away' }); assert.equal(keep.d.held[TB], undefined, 'a refused cut is not remembered');
      sp.down = false; home.stop();
    })(),
    // A room with people out of the house: those at home first, the rest right after, all open again with one press.
    (async () => {
      const { sp, home, keep, see } = make('room'); for (const [i, m] of OUT.entries()) keep.d.devices[m] = { ip: '192.168.1.' + (60 + i), via: 'main', seen: Date.now() - 36e5, first: 1, rn: 'Guest' + i };
      await home.start(); await both(home); await home.net([TB, ...OUT], false, 0);
      assert.ok(sp.bl.has(TB)); assert.equal(see(OUT[4]).blocked, true, 'shown as closed at once'); assert.ok(await until(() => OUT.every(m => sp.bl.has(m))), 'all rules arrive');
      await home.net([TB, ...OUT], true, 0); await wait(500); await home.refresh(); await wait(60); assert.equal(sp.bl.size, 0); home.stop();
    })(),
    // The Deco is not signed in: the picture tells the truth about who is where.
    (async () => {
      const { sp, home, keep, see } = make('truth'); const now = Date.now();
      keep.d.devices[SW] = { ip: '192.168.68.20', seen: now, first: 1 }; keep.d.devices[OUT[0]] = { ip: '192.168.1.61', seen: now - 36e5, first: 2 }; sp.bl.add(SW);
      await home.start(); await home.login('ok', false, 'admin', 'primary');
      assert.deepEqual([see(SW).blocked, see(SW).behind, see(SW).online], [false, true, true], 'a rule on the Speedport does nothing behind the Deco');
      assert.equal(see(OUT[0]).behind, false, 'a phone of the Speedport is not hidden'); await assert.rejects(home.net([SW], false), { code: 'behind' });
      // Signing in later must not lock out the whole family.
      await home.setPrefs({ guardNewDevices: true }); await home.login('ok', false, 'admin', 'mesh'); await wait(60); assert.equal(home.meshBlocked.size, 0); assert.equal(home.view().devices.filter(d => d.isNew).length, 0); home.stop();
    })(),
    // A router that was busy when we asked is asked again, and a Speedport that was missing is found again.
    (async () => {
      let n = 0; const { dc, home, keep } = make('again', { find: (sp, dc) => async () => ({ primary: n++ ? { box: sp, kind: 'speedport', name: sp.name, host: sp.host } : { box: dc, kind: 'deco', name: dc.name, host: dc.host }, mesh: n > 1 ? { box: dc, kind: 'deco', name: dc.name, host: dc.host } : null, doubleNat: n > 1, behind: false, between: '' }) });
      keep.d.central = '192.168.1.1'; keep.d.gate = '192.168.68.1'; keep.d.forRouter = 'speedport'; keep.password = async () => 'ok'; keep.meshPassword = async () => 'ok'; keep.setPassword = keep.setMeshPassword = async () => true; dc.busy = 1;
      await home.start(); assert.equal(home.anyReady, false); home.watch(1); assert.ok(await until(() => home.router.kind === 'speedport' && home.router.ready && home.mesh.ready, 9000), 'both come back without a hand'); home.stop();
    })(),
  ]);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('hold & recovery tests passed');
process.exit(0);
