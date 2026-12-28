// The house: knows every device, talks to the router and the televisions, keeps the timers.
import { EventEmitter } from 'node:events';
import { Deco, RouterError, mac } from './router/deco.mjs';
import { findCentral } from './router/find.mjs';
import { whereAmI, look, wake, arpTable } from './scan.mjs';
import { describe, powerWay } from './label.mjs';
import { AndroidTv, Pairing, TvError } from './tv/androidtv.mjs';
import { SamsungPairing, press, reachable } from './tv/samsung-h.mjs';

const day = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const MONTH = 30 * 864e5;
// A sleepy device says less the second time. What it said before stays until it says something new.
const empty = v => v === undefined || v === null || v === '' || v === false || (typeof v === 'object' && !Object.values(v).some(x => !empty(x)));
export const learn = (old = {}, now = {}) => { const r = { ...old }; for (const [k, v] of Object.entries(now)) { if (empty(v)) { r[k] ??= v; continue; } r[k] = v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' ? learn(r[k], v) : v; } return r; };
const fault = (code, message) => Object.assign(new Error(message || code), { code });

export class Home extends EventEmitter {
  constructor(keep, { makers = {}, router = null, where = whereAmI, scan = look, table = arpTable, ports = {}, find = findCentral } = {}) {
    super(); Object.assign(this, { keep, makers, given: router, where, scan, table, ports, find }); this.live = new Map(); this.blocked = new Set(); this.hints = new Map(); this.tvs = new Map(); this.pairing = new Map(); this.samsung = new Map();
    this.router = { found: false, ready: false, need: null, error: null, name: '', kind: '', flow: true, behind: false, between: '' }; this.watchers = 0; this.nodes = []; this.scanning = false;
  }
  maker(m) { return (this.makers[m.replace(/:/g, '').slice(0, 6)] || '').split('\n')[0]; }

  async start() {
    for (const k of Object.values(this.keep.d.devices)) if (/^Unnamed /.test(k.rn || '')) k.rn = '';
    this.me = await this.where(); if (this.me) await this.#connect(); else this.router.error = 'nonet';
    this.look(); this.#openTvs(); this.#loop(); this.clock = setInterval(() => this.#timers(), 5000); this.push();
  }
  // Everything is asked from the central router of the house. A second router in between only carries.
  async #connect() {
    const c = this.given ? { box: this.given, name: '', kind: this.given.kind, host: this.me.router, behind: !!this.given.behind, between: this.given.between || '' } : await this.find(this.me.router, { kept: this.keep.d.central });
    this.box = c?.box || null; this.live = new Map(); this.last = 0; this.askedBlocked = 0; this.canBlock = undefined; this.nodes = [];
    Object.assign(this.router, { found: !!c, ready: false, need: c ? 'password' : null, error: c ? null : 'router', why: '', left: null, name: c?.name || '', kind: c?.kind || '', flow: c ? c.box.constructor.flow !== false : false, behind: !!c?.behind, between: c?.between || '', host: c?.host || '' });
    if (!c) return this.push(); if (!this.given) this.keep.d.central = c.host; this.push();
    const env = process.env.ROUTER_PASSWORD, p = env || (this.keep.d.forRouter === c.kind && await this.keep.password()); if (p) await this.login(p, env ? undefined : null, (env && process.env.ROUTER_USER) || this.keep.d.user).catch(e => { if (env) console.error('router sign-in:', e.code); });
  }
  // The computer may move to another network: the Deco leaves, or stops being a router of its own. Then the search starts again by itself.
  async #moved() {
    if (Date.now() - (this.askedWhere || 0) < 15000) return; this.askedWhere = Date.now(); const now = await this.where().catch(() => null);
    if (!now) { if (this.router.error !== 'nonet') { this.router.error = 'nonet'; this.push(); } return; } const same = this.me && now.ip === this.me.ip && now.router === this.me.router; if (same && this.router.error !== 'nonet' && (this.box || Date.now() - (this.lastTry || 0) < 60000)) return;
    this.lastTry = Date.now(); this.me = now; await this.#connect(); if (!same) { this.emit('moved'); this.look(); }
  }
  stop() { clearInterval(this.clock); clearTimeout(this.next); this.tvs.forEach(t => t.stop()); this.keep.saveNow(); this.stopped = true; }

  /* ---- router ---- */
  async login(password, remember, user) {
    if (!this.box) throw fault('router'); const box = this.box, name = String(user || 'admin').trim().slice(0, 40);
    try { await box.login(password, name); } catch (e) { this.router.ready = false; this.router.need = 'password'; this.router.error = e.code; this.router.why = `${e.code}: ${e.message}`; this.router.left = e.left ?? null; this.push(); if (e.code === 'password' && remember === null) await this.keep.setPassword(null); throw e; } if (box !== this.box) return true;
    this.router.found = true; this.router.ready = true; this.router.need = null; this.router.error = null; this.router.why = ''; this.router.name ||= 'TP-Link Deco'; this.keep.d.forRouter = box.kind; this.keep.d.user = name;
    if (remember === true) this.router.kept = await this.keep.setPassword(password).catch(() => false); if (remember === false) await this.keep.setPassword(null);
    try { this.nodes = await box.nodes(); const m = this.nodes.find(n => n.main); if (m?.model) this.router.name = 'TP-Link Deco ' + m.model; } catch {}
    await this.refresh(); return true;
  }
  async forget() { await this.keep.setPassword(null); if (this.box) { this.box.stok = null; this.box.in = false; this.box.password = null; } this.router.ready = false; this.router.need = 'password'; this.push(); }

  async refresh() {
    if (!this.router.ready) return;
    try {
      const box = this.box, list = await box.clients(); if (box !== this.box) return; const now = Date.now(), dt = this.last ? Math.min(90, (now - this.last) / 1000) : 0; this.last = now;
      if (!this.askedBlocked || now - this.askedBlocked > 20000) { try { const b = await box.blocked(); this.blocked = new Set(b.map(x => x.mac)); b.forEach(x => { const k = this.keep.dev(x.mac); if (!k.first && !/^Unnamed /.test(x.name)) k.rn ||= x.name; else if (/^Unnamed /.test(k.rn || '')) k.rn = ''; k.rt ||= x.type; k.seen ||= now; }); this.canBlock = true; this.askedBlocked = now; } catch (e) { if (e.code === 'unsupported' || e.code === 'router') { this.canBlock = false; this.router.why = `block list: ${e.code} ${e.message}`; } else throw e; } }
      const today = this.keep.d.usage[day()] ||= {}; this.live = new Map();
      for (const c of list) { if (!c.mac || !c.online) continue; this.live.set(c.mac, c); const k = this.keep.dev(c.mac); k.rn = c.name || k.rn; k.rt = c.type || k.rt; k.ip = c.ip || k.ip; k.seen = now; k.first ||= now; if (dt) today[c.mac] = Math.round((today[c.mac] || 0) + (c.down + c.up) * dt); }
      const days = Object.keys(this.keep.d.usage).sort(); while (days.length > 31) delete this.keep.d.usage[days.shift()];
      this.router.error = null; this.keep.save();
    } catch (e) { if (e.code === 'password' || e.code === 'locked') { this.router.ready = false; this.router.need = 'password'; } this.router.error = e.code || 'router'; this.router.why = `clients: ${e.code} ${e.message}`; }
    this.push();
  }
  #loop() { clearTimeout(this.next); if (this.stopped) return; this.next = setTimeout(async () => { try { await this.#moved(); await this.refresh(); if ((!this.router.ready || this.router.behind) && this.me) await this.#quick(); } catch (e) { console.error('round:', e.message); } this.#loop(); }, this.watchers ? 3000 : 45000); }
  // Without the router password the app still knows who is around.
  async #quick() { try { const t = await this.table(this.me.ip), now = Date.now(); for (const [ip, m] of t) if (this.hints.has(m)) { const k = this.keep.dev(m); k.ip = ip; k.seen = now; } } catch {} }
  watch(n) { this.watchers += n; if (n > 0) { this.refresh(); this.#loop(); if (Date.now() - (this.looked || 0) > 300000) this.look(); } }

  /* ---- looking around ---- */
  async look() {
    if (this.scanning || !this.me) return; this.scanning = true; this.push();
    try { const f = await this.scan(this.me.ip), now = Date.now(); this.looked = now;
      // A second Deco unit answers the same question as the first.
      if (!this.given) await Promise.all([...f.values()].filter(x => !x.hints.deco && x.ip !== this.me.router && /tp-?link/i.test(this.maker(x.mac))).map(async x => { if (await Deco.probe(x.ip)) x.hints.deco = true; }));
      for (const x of f.values()) if (x.ip === this.me.router || x.hints.deco) this.keep.dev(x.mac).unit = true;
      for (const { ip, mac: m, hints } of f.values()) { const rich = Object.keys(hints.text || {}).length || hints.samsung || hints.upnp || hints.droid || hints.deco; this.hints.set(m, learn(this.hints.get(m), hints)); const k = this.keep.dev(m); if (k.ip !== ip) for (const o of Object.values(this.keep.d.devices)) if (o !== k && o.ip === ip) o.ip = ''; k.ip = ip; k.seen = now; k.first ||= now; if (rich) k.hints = learn(k.hints, hints); }
      const s = this.keep.dev(this.me.mac); s.ip = this.me.ip; s.seen = now; s.first ||= now; this.keep.save(); this.#openTvs();
    } catch (e) { console.error('scan:', e.message); } this.scanning = false; this.push();
  }

  /* ---- televisions ---- */
  #way(m) { return powerWay(this.hints.get(m)) || powerWay(this.keep.d.devices[m]?.hints); }
  #openTvs() { for (const [m, c] of Object.entries(this.keep.d.tv)) if (c.way === 'androidtv') { const ip = this.keep.d.devices[m]?.ip, t = this.tvs.get(m); if (!ip) continue; if (t && t.host === ip) { t.retry(); continue; } t?.stop(); this.tvs.set(m, new AndroidTv(ip, this.keep.d.remote, { port: this.ports.droid, onState: () => this.push() })); } else if (c.way === 'samsung-h') this.#askSamsung(m); }
  async #askSamsung(m) { const ip = this.keep.d.devices[m]?.ip, s = this.samsung.get(m) || {}; if (!ip) return; const up = !!await reachable(ip, this.ports.samsungInfo); if (!(s.off && up && Date.now() - s.off < 180000)) { if (s.on !== up) { this.samsung.set(m, { on: up }); this.push(); } } }
  #power(m) {
    const way = this.#way(m) || this.keep.d.tv[m]?.way; if (!way) return null; const c = this.keep.d.tv[m];
    if (!c) return { way, paired: false, state: 'unknown' }; if (way === 'androidtv') { const t = this.tvs.get(m); return { way, paired: !t?.unpaired, state: t?.linked ? (t.on ? 'on' : 'off') : 'away' }; }
    const s = this.samsung.get(m); return { way, paired: true, state: s?.on === false ? 'off' : s?.on ? 'on' : 'unknown' };
  }
  async pairStart(m) {
    const way = this.#way(m), ip = this.keep.d.devices[m]?.ip; if (!way || !ip) throw fault('cannot'); this.pairing.get(m)?.close();
    this.pairing.set(m, way === 'androidtv' ? await Pairing.start(ip, this.keep.d.remote, { port: this.ports.droidPair }) : await SamsungPairing.start(ip, this.keep.d.remote, { port: this.ports.samsungPair })); return { way, length: way === 'androidtv' ? 6 : 4 };
  }
  async pairCode(m, code) {
    const p = this.pairing.get(m), way = this.#way(m); if (!p) throw fault('expired'); const r = await p.finish(code); this.pairing.delete(m);
    this.keep.d.tv[m] = way === 'androidtv' ? { way } : { way, ...r }; this.keep.saveNow(); if (way === 'androidtv') { this.tvs.get(m)?.stop(); this.tvs.delete(m); } this.#openTvs(); this.push(); return true;
  }
  pairStop(m) { this.pairing.get(m)?.close(); this.pairing.delete(m); }
  async power(m, on) {
    const c = this.keep.d.tv[m]; if (!c) throw fault('pair'); const ip = this.keep.d.devices[m]?.ip;
    if (on && this.blocked.has(m)) await this.net([m], true);
    if (c.way === 'androidtv') {
      const t = this.tvs.get(m); if (!t) throw fault('away'); if (on && !t.linked) { await wake(m, this.me.ip); t.retry(); for (let i = 0; i < 60 && !t.linked; i++) { await new Promise(r => setTimeout(r, 250)); if (i % 12 === 11) t.retry(); } }
      if (!t.linked) { if (!on) return true; throw fault('away'); } if (!await t.power(on)) throw fault('noanswer'); this.push(); return true;
    }
    if (on) { await wake(m, this.me.ip); if (await reachable(ip, this.ports.samsungInfo)) await press(ip, c, ['KEY_POWERON'], { port: this.ports.samsung }).catch(() => {}); this.samsung.set(m, { on: true }); this.push(); return true; }
    if (!await reachable(ip, this.ports.samsungInfo)) { this.samsung.set(m, { on: false }); this.push(); return true; }
    await press(ip, c, ['KEY_POWEROFF'], { port: this.ports.samsung }); this.samsung.set(m, { on: false, off: Date.now() }); this.push(); return true;
  }

  /* ---- the switch ---- */
  #deco(m) { return !!(this.hints.get(m)?.deco || this.keep.d.devices[m]?.hints?.deco) && /tp-?link/i.test(this.maker(m)); }
  // One router box has several addresses in a row. Cutting any of them could cut the whole house.
  #unit(m) { const k = this.keep.d.devices; return !!k[m]?.unit || Object.entries(k).some(([o, d]) => d.unit && o.slice(0, 14) === m.slice(0, 14) && this.maker(o) === this.maker(m)); }
  #carried(m) { return this.router.behind && !this.live.has(m) && !this.blocked.has(m); }
  #fixed(m) { return m === this.me?.mac || this.#deco(m) || this.#unit(m) || this.nodes.some(n => n.mac === m) || this.keep.d.devices[m]?.ip === this.me?.router; }
  async net(ids, on, minutes = 0) {
    if (!this.router.ready) throw fault('password'); const list = [...new Set(ids.map(mac))].filter(m => on || !this.#fixed(m)); if (!list.length) throw fault('self'); if (!on && list.some(m => this.#carried(m))) throw fault('behind');
    const v = new Map(this.#all().map(d => [d.id, d])), r = await this.box.setBlocked(list.map(m => ({ mac: m, name: v.get(m)?.name?.[1] || 'device', type: this.keep.d.devices[m]?.rt })), !on);
    this.blocked = r.blocked; this.canBlock = true; this.askedBlocked = Date.now();
    for (const m of list) { if (r.missed.includes(m)) continue; if (!on && minutes > 0) this.keep.d.until[m] = Date.now() + minutes * 60000; else delete this.keep.d.until[m]; } this.keep.saveNow(); this.push();
    if (on) setTimeout(() => { this.#openTvs(); }, 9000).unref?.(); if (r.missed.length) throw Object.assign(fault('notall'), { missed: r.missed }); return true;
  }
  // "Close": switch the television itself off first, then cut its internet, so it cannot simply be opened again.
  async close(ids, minutes = 0) { const list = ids.map(mac); await Promise.all(list.filter(m => this.keep.d.tv[m]).map(m => this.power(m, false).catch(() => {}))); return this.net(list, false, minutes); }
  peek(name) { if (!this.box?.peek) throw fault('unsupported'); return this.box.peek(String(name)); }
  async #timers() { if (!this.router.ready || this.busyTimers) return; const due = Object.entries(this.keep.d.until).filter(([, t]) => t <= Date.now()).map(([m]) => m); if (!due.length) return; this.busyTimers = true; try { await this.net(due, true); } catch {} this.busyTimers = false; }

  edit(m, { name, kind, room }) { m = mac(m); const k = this.keep.dev(m); if (name !== undefined) k.name = String(name).trim().slice(0, 40) || undefined; if (kind) k.kind = String(kind).slice(0, 12); if (room) k.room = String(room).slice(0, 12); this.keep.save(); this.push(); return true; }

  /* ---- what the screen sees ---- */
  #all() {
    const now = Date.now(), out = [], use = this.keep.d.usage[day()] || {}, nodes = new Map(this.nodes.map(n => [n.mac, n]));
    for (const m of new Set([...Object.keys(this.keep.d.devices), ...this.live.keys(), ...this.blocked, ...nodes.keys()])) {
      const k = this.keep.d.devices[m] || {}, l = this.live.get(m), node = nodes.get(m) || (k.ip === this.me?.router && k.ip && { main: !this.router.behind, name: this.router.behind ? this.router.between : this.router.name }) || ((this.#deco(m) || this.#unit(m)) && { main: false }), h = this.hints.get(m), blocked = this.blocked.has(m); if (!l && !blocked && !node && now - (k.seen || 0) > MONTH) continue;
      const hints = learn(k.hints, h), d = describe({ mac: m, routerName: node?.name || k.rn, routerType: k.rt, maker: this.maker(m), hints, self: m === this.me?.mac, node: !!node, main: node?.main });
      const here = !blocked && (!!l || (!!node && (node.main !== false || now - (k.seen || 0) < 864e5)) || m === this.me?.mac || ((!this.router.ready || this.router.behind) && now - (k.seen || 0) < 90000));
      out.push({ id: m, kind: k.kind || d.kind, name: k.name ? [k.name, k.name] : d.name, given: !!k.name, maker: d.maker, model: d.model, said: node ? '' : d.said, room: k.room || d.room, guess: d.guess && !k.name && !k.kind, online: here, seen: k.seen || 0, blocked, until: blocked ? this.keep.d.until[m] || 0 : 0, down: l?.down || 0, up: l?.up || 0, today: use[m] || 0, ip: k.ip || '', wired: !!l?.wired, power: this.#power(m), fixed: this.#fixed(m), behind: this.#carried(m) && !node && m !== this.me?.mac, self: m === this.me?.mac, main: !!node?.main });
    }
    if (this.router.behind) out.push({ id: 'central', kind: 'router', name: [`Κεντρικό router · ${this.router.name}`, `Main router · ${this.router.name}`], given: true, maker: '', model: '', said: '', room: 'hall', guess: false, online: true, seen: now, blocked: false, until: 0, down: 0, up: 0, today: 0, ip: this.router.host, wired: true, power: null, fixed: true, self: false, still: true, main: true });
    const seen = new Map(); for (const d of out.sort((a, b) => (this.keep.d.devices[a.id]?.first || 0) - (this.keep.d.devices[b.id]?.first || 0) || (a.id < b.id ? -1 : 1))) { const key = d.name[0], n = (seen.get(key) || 0) + 1; seen.set(key, n); if (n > 1) d.name = d.name.map(x => `${x} ${n}`); }
    return out;
  }
  view(askerIp) { const devices = this.#all(), mine = devices.find(d => d.ip && d.ip === askerIp); return { v: 1, router: { ...this.router, canBlock: this.canBlock !== false, page: this.router.host ? `https://${this.router.host}/` : null }, scanning: this.scanning, devices, mine: mine?.id || null, down: devices.reduce((s, d) => s + d.down, 0), up: devices.reduce((s, d) => s + d.up, 0), at: Date.now() }; }
  push() { if (this.waiting) return; this.waiting = setTimeout(() => { this.waiting = null; this.emit('change'); }, 60); }
}
export { RouterError, TvError };
