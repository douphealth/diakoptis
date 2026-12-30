// The house: knows every device, talks to the router and the televisions, runs one-tap scenes, people profiles, timers, and schedules.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Deco, RouterError, mac } from './router/deco.mjs';
import { findCentral, probeTitle } from './router/find.mjs';
import { whereAmI, look, wake, arpTable, tcpPing } from './scan.mjs';
import { describe, powerWay } from './label.mjs';
import { AndroidTv, Pairing, TvError } from './tv/androidtv.mjs';
import { SamsungPairing, press, reachable } from './tv/samsung-h.mjs';
import { DEFAULT_SCENES } from './keep.mjs';

const day = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const MONTH = 30 * 864e5;
const empty = v => v === undefined || v === null || v === '' || v === false || (typeof v === 'object' && !Object.values(v).some(x => !empty(x)));
export const learn = (old = {}, now = {}) => { const r = { ...old }; for (const [k, v] of Object.entries(now)) { if (empty(v)) { r[k] ??= v; continue; } r[k] = v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' ? learn(r[k], v) : v; } return r; };
const fault = (code, message) => Object.assign(new Error(message || code), { code });
const parseHHMM = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); if (!m) return null; const h = +m[1], mi = +m[2]; return h >= 0 && h < 24 && mi >= 0 && mi < 60 ? h * 60 + mi : null; };
const minutesUntilHour = (h, now = new Date()) => { const d = new Date(now); d.setHours(h, 0, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return Math.max(1, Math.round((d - now) / 60000)); };

// Returns a deterministic window key (e.g. "2026-12-30@22:00") when `now` falls inside the schedule's window, or null.
export function scheduleWindowKey(sch, now = new Date()) {
  if (!sch?.enabled) return null;
  const s = parseHHMM(sch.start), e = parseHHMM(sch.end);
  if (s === null || e === null || s === e) return null;
  const days = Array.isArray(sch.days) && sch.days.length ? sch.days : [0, 1, 2, 3, 4, 5, 6];
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s < e) {
    if (cur >= s && cur < e && days.includes(now.getDay())) return `${day(now)}@${sch.start}`;
    return null;
  }
  // Overnight window (e.g. 22:00 -> 07:00)
  if (cur >= s && days.includes(now.getDay())) return `${day(now)}@${sch.start}`;
  if (cur < e) {
    const prev = new Date(now); prev.setDate(prev.getDate() - 1);
    if (days.includes(prev.getDay())) return `${day(prev)}@${sch.start}`;
  }
  return null;
}

export class Home extends EventEmitter {
  constructor(keep, { makers = {}, router = null, where = whereAmI, scan = look, table = arpTable, ports = {}, find = findCentral, ping = tcpPing, clock = () => new Date() } = {}) {
    super();
    Object.assign(this, { keep, makers, given: router, where, scan, table, ports, find, ping, getNow: clock });
    this.live = new Map(); this.blocked = new Set(); this.hints = new Map(); this.tvs = new Map(); this.pairing = new Map(); this.samsung = new Map();
    this.router = { found: false, ready: false, need: null, error: null, name: '', kind: '', flow: true, behind: false, between: '', detected: '' };
    this.watchers = 0; this.nodes = []; this.scanning = false;
    this.progress = null; this.health = null; this.activeScene = null;
    this.overrides = new Map(); // key `${schId}:${mac}` -> windowKey
    this.bootAt = Date.now();
    this.inFlightNet = 0;
  }
  maker(m) { return (this.makers[m.replace(/:/g, '').slice(0, 6)] || '').split('\n')[0]; }

  log(type, textEl, textEn, more = {}) {
    const entry = { at: Date.now(), type, text: [textEl, textEn], ...more };
    this.keep.d.log.unshift(entry);
    if (this.keep.d.log.length > 100) this.keep.d.log.length = 100;
    this.keep.save();
  }

  async start() {
    for (const k of Object.values(this.keep.d.devices)) if (/^Unnamed /.test(k.rn || '')) k.rn = '';
    this.me = await this.where();
    if (this.me) await this.#connect(); else this.router.error = 'nonet';
    this.look(); this.#openTvs(); this.#loop();
    this.clock = setInterval(() => { this.#timers(); this.runSchedules(); }, 5000);
    this.clock.unref?.();
    this.push();
  }

  // Everything is asked from the central router of the house. A second router in between only carries.
  async #connect() {
    const manual = this.keep.d.prefs?.manualRouter || '';
    const c = this.given
      ? { box: this.given, name: this.given.name || '', kind: this.given.kind, host: this.me.router, behind: !!this.given.behind, between: this.given.between || '' }
      : await this.find(this.me.router, { kept: this.keep.d.central, manual });
    this.box = c?.box || null; this.live = new Map(); this.last = 0; this.askedBlocked = 0; this.canBlock = undefined; this.nodes = [];
    const detected = !c && this.me?.router && !this.given ? await probeTitle(manual || this.me.router).catch(() => '') : '';
    Object.assign(this.router, {
      found: !!c, ready: false, need: c ? 'password' : null, error: c ? null : 'router', why: '', left: null,
      name: c?.name || '', kind: c?.kind || '', flow: c ? c.box.constructor.flow !== false : false,
      behind: !!c?.behind, between: c?.between || '', host: c?.host || manual || this.me?.router || '', detected,
    });
    if (!c) return this.push();
    if (!this.given) this.keep.d.central = c.host;
    this.push();
    const env = process.env.ROUTER_PASSWORD, p = env || (this.keep.d.forRouter === c.kind && await this.keep.password());
    if (p) await this.login(p, env ? undefined : null, (env && process.env.ROUTER_USER) || this.keep.d.user).catch(e => { if (env) console.error('router sign-in:', e.code); });
  }

  // The computer may move to another network: the Deco leaves, or stops being a router of its own. Then the search starts again by itself.
  async #moved() {
    if (Date.now() - (this.askedWhere || 0) < 15000) return; this.askedWhere = Date.now(); const now = await this.where().catch(() => null);
    if (!now) { if (this.router.error !== 'nonet') { this.router.error = 'nonet'; this.push(); } return; }
    const same = this.me && now.ip === this.me.ip && now.router === this.me.router;
    if (same && this.router.error !== 'nonet' && (this.box || Date.now() - (this.lastTry || 0) < 60000)) return;
    this.lastTry = Date.now(); this.me = now; await this.#connect(); if (!same) { this.emit('moved'); this.look(); }
  }
  stop() { clearInterval(this.clock); clearTimeout(this.next); this.tvs.forEach(t => t.stop()); this.keep.saveNow(); this.stopped = true; }

  /* ---- router ---- */
  async login(password, remember, user) {
    if (!this.box) throw fault('router'); const box = this.box, name = String(user || 'admin').trim().slice(0, 40);
    try { await box.login(password, name); } catch (e) { this.router.ready = false; this.router.need = 'password'; this.router.error = e.code; this.router.why = `${e.code}: ${e.message}`; this.router.left = e.left ?? null; this.push(); if (e.code === 'password' && remember === null) await this.keep.setPassword(null); throw e; }
    if (box !== this.box) return true;
    this.router.found = true; this.router.ready = true; this.router.need = null; this.router.error = null; this.router.why = ''; this.router.name ||= 'TP-Link Deco'; this.keep.d.forRouter = box.kind; this.keep.d.user = name;
    if (remember === true) this.router.kept = await this.keep.setPassword(password).catch(() => false);
    if (remember === false) await this.keep.setPassword(null);
    try { this.nodes = await box.nodes(); const m = this.nodes.find(n => n.main); if (m?.model) this.router.name = 'TP-Link Deco ' + m.model; } catch {}
    await this.refresh();
    this.healthCheck().catch(() => {});
    return true;
  }
  async forget() { await this.keep.setPassword(null); if (this.box) { this.box.stok = null; this.box.in = false; this.box.password = null; } this.router.ready = false; this.router.need = 'password'; this.push(); }

  async refresh() {
    if (!this.router.ready || this.inFlightNet > 0) return;
    try {
      const box = this.box, list = await box.clients(); if (box !== this.box) return;
      const now = Date.now(), dt = this.last ? Math.min(90, (now - this.last) / 1000) : 0; this.last = now;
      if (!this.askedBlocked || now - this.askedBlocked > 20000) {
        try {
          const b = await box.blocked(); this.blocked = new Set(b.map(x => x.mac));
          b.forEach(x => { const k = this.keep.dev(x.mac); if (!k.first && !/^Unnamed /.test(x.name)) k.rn ||= x.name; else if (/^Unnamed /.test(k.rn || '')) k.rn = ''; k.rt ||= x.type; k.seen ||= now; });
          this.canBlock = true; this.askedBlocked = now;
        } catch (e) { if (e.code === 'unsupported' || e.code === 'router') { this.canBlock = false; this.router.why = `block list: ${e.code} ${e.message}`; } else throw e; }
      }
      const today = this.keep.d.usage[day()] ||= {}; this.live = new Map();
      const postBoot = now - this.bootAt > 15000;
      for (const c of list) {
        if (!c.mac || !c.online) continue;
        this.live.set(c.mac, c);
        const existed = !!this.keep.d.devices[c.mac]?.first;
        const k = this.keep.dev(c.mac);
        k.rn = c.name || k.rn; k.rt = c.type || k.rt; k.ip = c.ip || k.ip; k.band = c.band || k.band; k.seen = now; k.first ||= now;
        if (!existed && postBoot && !this.#fixed(c.mac)) {
          k.newFlag = true;
          this.log('new', `Νέα συσκευή στο Wi-Fi: ${k.name || k.rn || c.mac}`, `New device joined Wi-Fi: ${k.name || k.rn || c.mac}`, { ids: [c.mac] });
        }
        if (dt) today[c.mac] = Math.round((today[c.mac] || 0) + (c.down + c.up) * dt);
      }
      const days = Object.keys(this.keep.d.usage).sort(); while (days.length > 31) delete this.keep.d.usage[days.shift()];
      this.router.error = null;
      if (box.lastMs != null) this.router.ms = box.lastMs;
      this.keep.save();
    } catch (e) {
      if (e.code === 'password' || e.code === 'locked') { this.router.ready = false; this.router.need = 'password'; }
      this.router.error = e.code || 'router'; this.router.why = `clients: ${e.code} ${e.message}`;
    }
    this.push();
  }
  #loop() {
    clearTimeout(this.next); if (this.stopped) return;
    this.next = setTimeout(async () => {
      try {
        await this.#moved();
        await this.refresh();
        if ((!this.router.ready || this.router.behind) && this.me) await this.#quick();
      } catch (e) { console.error('round:', e.message); }
      this.#loop();
    }, this.watchers ? 3500 : 45000);
  }
  async #quick() { try { const t = await this.table(this.me.ip), now = Date.now(); for (const [ip, m] of t) if (this.hints.has(m)) { const k = this.keep.dev(m); k.ip = ip; k.seen = now; } } catch {} }
  watch(n) { this.watchers += n; if (n > 0) { this.refresh(); this.#loop(); if (Date.now() - (this.looked || 0) > 300000) this.look(); } }

  /* ---- looking around ---- */
  async look() {
    if (this.scanning || !this.me) return; this.scanning = true; this.push();
    try {
      const f = await this.scan(this.me.ip), now = Date.now(); this.looked = now;
      if (!this.given) await Promise.all([...f.values()].filter(x => !x.hints.deco && x.ip !== this.me.router && /tp-?link/i.test(this.maker(x.mac))).map(async x => { if (await Deco.probe(x.ip)) x.hints.deco = true; }));
      for (const x of f.values()) if (x.ip === this.me.router || x.hints.deco) this.keep.dev(x.mac).unit = true;
      for (const { ip, mac: m, hints } of f.values()) {
        const rich = Object.keys(hints.text || {}).length || hints.samsung || hints.upnp || hints.droid || hints.deco;
        this.hints.set(m, learn(this.hints.get(m), hints));
        const k = this.keep.dev(m);
        if (k.ip !== ip) for (const o of Object.values(this.keep.d.devices)) if (o !== k && o.ip === ip) o.ip = '';
        k.ip = ip; k.seen = now; k.first ||= now; if (rich) k.hints = learn(k.hints, hints);
      }
      const s = this.keep.dev(this.me.mac); s.ip = this.me.ip; s.seen = now; s.first ||= now;
      this.keep.save(); this.#openTvs();
    } catch (e) { console.error('scan:', e.message); }
    this.scanning = false; this.push();
  }

  /* ---- network health diagnostics ---- */
  async healthCheck() {
    const host = this.router.host || this.me?.router;
    const routerMs = host ? (await this.ping(host, this.box?.port || 443, 1800) ?? await this.ping(host, 80, 1500)) : null;
    const wanMs = (await this.ping('1.1.1.1', 53, 2000)) ?? (await this.ping('8.8.8.8', 53, 2000));
    this.health = { at: Date.now(), routerOk: routerMs !== null, routerMs: routerMs ?? this.router.ms ?? null, wanOk: wanMs !== null, wanMs };
    this.push();
    return this.health;
  }

  /* ---- televisions & wake ---- */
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
      if (!t.linked) { if (!on) return true; throw fault('away'); } if (!await t.power(on)) throw fault('noanswer');
      this.log('tv', `${this.#labelOf(m)[0]}: ${on ? 'άναψε' : 'έκλεισε'}`, `${this.#labelOf(m)[1]}: switched ${on ? 'on' : 'off'}`);
      this.push(); return true;
    }
    if (on) { await wake(m, this.me.ip); if (await reachable(ip, this.ports.samsungInfo)) await press(ip, c, ['KEY_POWERON'], { port: this.ports.samsung }).catch(() => {}); this.samsung.set(m, { on: true }); this.log('tv', `${this.#labelOf(m)[0]}: άναψε`, `${this.#labelOf(m)[1]}: switched on`); this.push(); return true; }
    if (!await reachable(ip, this.ports.samsungInfo)) { this.samsung.set(m, { on: false }); this.push(); return true; }
    await press(ip, c, ['KEY_POWEROFF'], { port: this.ports.samsung }); this.samsung.set(m, { on: false, off: Date.now() });
    this.log('tv', `${this.#labelOf(m)[0]}: έκλεισε`, `${this.#labelOf(m)[1]}: switched off`);
    this.push(); return true;
  }

  async wakeDevice(m) {
    m = mac(m);
    if (!this.me?.ip) throw fault('nonet');
    await wake(m, this.me.ip);
    const n = this.#labelOf(m);
    this.log('wake', `Στάλθηκε σήμα αφύπνισης (WoL) στο ${n[0]}`, `Sent Wake-on-LAN to ${n[1]}`, { ids: [m] });
    return true;
  }

  /* ---- the switch ---- */
  #deco(m) { return !!(this.hints.get(m)?.deco || this.keep.d.devices[m]?.hints?.deco) && /tp-?link/i.test(this.maker(m)); }
  // One router box has several addresses in a row. Cutting any of them could cut the whole house.
  #unit(m) { const k = this.keep.d.devices; return !!k[m]?.unit || Object.entries(k).some(([o, d]) => d.unit && o.slice(0, 14) === m.slice(0, 14) && this.maker(o) === this.maker(m)); }
  #carried(m) { return this.router.behind && !this.live.has(m) && !this.blocked.has(m); }
  #fixed(m) { return m === this.me?.mac || this.#deco(m) || this.#unit(m) || this.nodes.some(n => n.mac === m) || this.keep.d.devices[m]?.ip === this.me?.router; }
  #labelOf(m) { const d = this.#all().find(x => x.id === m); return d?.name || [m, m]; }

  async net(ids, on, minutes = 0, { force = false, source = 'manual', label = null, skipLog = false } = {}) {
    if (!this.router.ready) throw fault('password');
    let list = [...new Set(ids.map(mac))].filter(m => on || !this.#fixed(m));
    // Respect user-protected devices in bulk operations unless explicitly forced (single-device card/row toggle).
    if (!on && !force && list.length > 1) list = list.filter(m => !this.keep.d.devices[m]?.protected);
    if (!list.length) throw fault('self');
    if (!on && list.some(m => this.#carried(m))) throw fault('behind');

    // Optimization: only send router changes for devices whose router blocked state actually differs!
    const needRouter = list.filter(m => this.blocked.has(m) !== !on);
    const v = new Map(this.#all().map(d => [d.id, d]));
    let missed = [];

    if (needRouter.length) {
      this.inFlightNet++;
      if (needRouter.length > 1) { this.progress = { done: 0, total: needRouter.length, on, label }; this.push(); }
      try {
        const r = await this.box.setBlocked(
          needRouter.map(m => ({ mac: m, name: v.get(m)?.name?.[1] || 'device', type: this.keep.d.devices[m]?.rt })),
          !on,
          { onProgress: (done, total) => { if (total > 1) { this.progress = { done, total, on, label }; this.push(); } } }
        );
        this.blocked = r.blocked; this.canBlock = true; this.askedBlocked = Date.now();
        missed = r.missed;
      } finally {
        this.inFlightNet--;
        this.progress = null;
      }
    }

    const now = this.getNow();
    for (const m of list) {
      if (missed.includes(m)) continue;
      if (!on && minutes > 0) this.keep.d.until[m] = Date.now() + minutes * 60000;
      else delete this.keep.d.until[m];

      // If user manually opens a device during an active schedule window, record an override so the schedule doesn't fight them.
      if (on && source === 'manual') {
        delete this.keep.d.schedCut[m];
        for (const sch of this.keep.d.schedules) {
          const wk = scheduleWindowKey(sch, now);
          if (wk) this.overrides.set(`${sch.id}:${m}`, wk);
        }
      }
      if (!on && source === 'manual') {
        // Clear any override if user manually cuts it again
        for (const sch of this.keep.d.schedules) this.overrides.delete(`${sch.id}:${m}`);
      }
    }

    if (source === 'manual') this.activeScene = null;
    if (!skipLog) {
      const changed = list.filter(m => !missed.includes(m));
      if (changed.length === 1) {
        const n = v.get(changed[0])?.name || [changed[0], changed[0]];
        this.log(on ? 'open' : 'cut',
          on ? `${n[0]}: άνοιξε το ίντερνετ` : `${n[0]}: κόπηκε${minutes ? ` (${minutes}λ)` : ''}`,
          on ? `${n[1]}: internet opened` : `${n[1]}: cut off${minutes ? ` (${minutes}m)` : ''}`, { ids: changed });
      } else if (changed.length > 1) {
        this.log(on ? 'open' : 'cut',
          on ? `Άνοιξαν ${changed.length} συσκευές` : `Κόπηκαν ${changed.length} συσκευές${minutes ? ` (${minutes}λ)` : ''}`,
          on ? `Opened ${changed.length} devices` : `Cut off ${changed.length} devices${minutes ? ` (${minutes}m)` : ''}`, { ids: changed });
      }
    }

    this.keep.saveNow(); this.push();
    if (on && needRouter.length) setTimeout(() => { this.#openTvs(); }, 9000).unref?.();
    if (missed.length) throw Object.assign(fault('notall'), { missed });
    return true;
  }

  // "Close": switch the television itself off first, then cut its internet, so it cannot simply be opened again.
  async close(ids, minutes = 0, opts = {}) {
    const list = ids.map(mac).filter(m => !this.#fixed(m) && (opts.force || ids.length === 1 || !this.keep.d.devices[m]?.protected));
    await Promise.all(list.filter(m => this.keep.d.tv[m]).map(m => this.power(m, false).catch(() => {})));
    return this.net(list, false, minutes, opts);
  }

  // Extend or clear auto-open countdown timers without unnecessary router roundtrips.
  extendTimer(ids, addMinutes) {
    const list = [...new Set(ids.map(mac))];
    const delta = Number(addMinutes) || 0;
    for (const m of list) {
      if (!this.blocked.has(m)) continue;
      if (delta === 0) delete this.keep.d.until[m];
      else {
        const base = Math.max(Date.now(), this.keep.d.until[m] || Date.now());
        this.keep.d.until[m] = base + delta * 60000;
      }
    }
    this.keep.saveNow(); this.push();
    return true;
  }

  /* ---- target resolution (for scenes, schedules, people) ---- */
  resolveTarget(target = {}, { includeProtected = false, excludeId = null, includeOffline = false } = {}) {
    const all = this.#all().filter(d => d.kind !== 'router' && !d.fixed && !d.behind);
    const pool = includeOffline ? all : all.filter(d => d.online || d.blocked);
    const t = target || {};
    let picked = [];
    if (t.all) {
      picked = pool;
    } else {
      const set = new Set();
      if (Array.isArray(t.kinds) && t.kinds.length) pool.filter(d => t.kinds.includes(d.kind)).forEach(d => set.add(d));
      if (Array.isArray(t.rooms) && t.rooms.length) pool.filter(d => t.rooms.includes(d.room)).forEach(d => set.add(d));
      if (Array.isArray(t.people) && t.people.length) pool.filter(d => d.owner && t.people.includes(d.owner)).forEach(d => set.add(d));
      if (Array.isArray(t.ids) && t.ids.length) all.filter(d => t.ids.includes(d.id)).forEach(d => set.add(d));
      picked = [...set];
    }
    const explicitIds = new Set(Array.isArray(t.ids) ? t.ids.map(mac) : []);
    return picked.filter(d => {
      if (excludeId && d.id === excludeId) return false;
      if (!includeProtected && d.protected && !explicitIds.has(d.id)) return false;
      return true;
    }).map(d => d.id);
  }

  /* ---- one-tap scenes ---- */
  async runScene(sceneId, { askerId = null } = {}) {
    const sc = this.keep.d.scenes.find(s => s.id === sceneId);
    if (!sc) throw fault('notfound');
    const on = sc.mode === 'open';
    const ids = this.resolveTarget(sc.target, { includeProtected: on, excludeId: on ? null : askerId, includeOffline: on });
    const filtered = on ? ids.filter(id => this.blocked.has(id)) : ids;
    if (!filtered.length) {
      this.activeScene = sc.id; this.push();
      return { ids: [], count: 0, already: true };
    }
    const minutes = !on ? (sc.untilHour != null ? minutesUntilHour(sc.untilHour, this.getNow()) : (Number(sc.minutes) || 0)) : 0;
    const label = Array.isArray(sc.name) ? sc.name[0] : sc.name;
    if (!on && sc.shutTvs) await this.close(filtered, minutes, { source: 'scene', label, skipLog: true });
    else await this.net(filtered, on, minutes, { source: 'scene', label, skipLog: true });
    this.activeScene = sc.id;
    const sn = Array.isArray(sc.name) ? sc.name : [sc.name, sc.name];
    this.log('scene', `Σενάριο «${sn[0]}» (${filtered.length} συσκευές)`, `Scene “${sn[1]}” (${filtered.length} devices)`, { ids: filtered, sceneId: sc.id });
    this.push();
    return { ids: filtered, count: filtered.length, on, minutes };
  }

  saveScene(data) {
    if (!data || typeof data !== 'object') throw fault('invalid');
    const id = data.id ? String(data.id).slice(0, 32) : 'sc-' + crypto.randomBytes(4).toString('hex');
    const rawName = Array.isArray(data.name) ? data.name : [String(data.name || '').trim(), String(data.name || '').trim()];
    if (!rawName[0]) throw fault('invalid');
    const sc = {
      id,
      builtin: !!data.builtin,
      name: [rawName[0].slice(0, 36), (rawName[1] || rawName[0]).slice(0, 36)],
      desc: data.desc ? (Array.isArray(data.desc) ? data.desc.slice(0, 2).map(x => String(x).slice(0, 80)) : [String(data.desc).slice(0, 80), String(data.desc).slice(0, 80)]) : undefined,
      icon: String(data.icon || 'zap').slice(0, 20),
      color: String(data.color || 'brick').slice(0, 16),
      mode: data.mode === 'open' ? 'open' : 'cut',
      target: data.target && typeof data.target === 'object' ? data.target : { all: true },
      minutes: Math.max(0, Math.min(1440, Number(data.minutes) || 0)),
      untilHour: data.untilHour != null && data.untilHour !== '' ? Math.max(0, Math.min(23, Number(data.untilHour))) : undefined,
      shutTvs: !!data.shutTvs,
    };
    const i = this.keep.d.scenes.findIndex(x => x.id === id);
    if (i >= 0) this.keep.d.scenes[i] = sc; else this.keep.d.scenes.push(sc);
    this.keep.saveNow(); this.push();
    return sc;
  }

  deleteScene(id) {
    if (id === '__reset__') { this.keep.d.scenes = DEFAULT_SCENES(); this.keep.saveNow(); this.push(); return true; }
    this.keep.d.scenes = this.keep.d.scenes.filter(s => s.id !== id);
    if (!this.keep.d.scenes.length) this.keep.d.scenes = DEFAULT_SCENES();
    this.keep.saveNow(); this.push();
    return true;
  }

  /* ---- family people / profiles ---- */
  savePerson(data) {
    const name = String(data?.name || '').trim().slice(0, 30);
    if (!name) throw fault('invalid');
    const id = data.id ? String(data.id).slice(0, 32) : 'p-' + crypto.randomBytes(4).toString('hex');
    const p = { id, name, color: String(data.color || 'gold').slice(0, 16), icon: String(data.icon || 'user').slice(0, 16) };
    const i = this.keep.d.people.findIndex(x => x.id === id);
    if (i >= 0) this.keep.d.people[i] = p; else this.keep.d.people.push(p);
    if (Array.isArray(data.deviceIds)) {
      const want = new Set(data.deviceIds.map(mac));
      for (const [m, k] of Object.entries(this.keep.d.devices)) {
        if (want.has(m)) k.owner = id;
        else if (k.owner === id) delete k.owner;
      }
    }
    this.keep.saveNow(); this.push();
    return p;
  }

  deletePerson(id) {
    this.keep.d.people = this.keep.d.people.filter(p => p.id !== id);
    for (const k of Object.values(this.keep.d.devices)) if (k.owner === id) delete k.owner;
    this.keep.saveNow(); this.push();
    return true;
  }

  /* ---- recurring schedules ---- */
  saveSchedule(data) {
    const name = String(data?.name || '').trim().slice(0, 40);
    if (!name || parseHHMM(data.start) === null || parseHHMM(data.end) === null) throw fault('invalid');
    const id = data.id ? String(data.id).slice(0, 32) : 'sch-' + crypto.randomBytes(4).toString('hex');
    const days = Array.isArray(data.days) && data.days.length ? [...new Set(data.days.map(Number).filter(n => n >= 0 && n <= 6))] : [0, 1, 2, 3, 4, 5, 6];
    const sch = {
      id, name, enabled: data.enabled !== false, days,
      start: String(data.start).slice(0, 5), end: String(data.end).slice(0, 5),
      target: data.target && typeof data.target === 'object' ? data.target : { all: true },
      shutTvs: !!data.shutTvs,
    };
    const i = this.keep.d.schedules.findIndex(x => x.id === id);
    if (i >= 0) this.keep.d.schedules[i] = sch; else this.keep.d.schedules.push(sch);
    this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {});
    return sch;
  }

  toggleSchedule(id, enabled) {
    const s = this.keep.d.schedules.find(x => x.id === id);
    if (!s) throw fault('notfound');
    s.enabled = !!enabled;
    this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {});
    return s;
  }

  deleteSchedule(id) {
    this.keep.d.schedules = this.keep.d.schedules.filter(x => x.id !== id);
    for (const [m, sid] of Object.entries(this.keep.d.schedCut)) if (sid === id) delete this.keep.d.schedCut[m];
    this.keep.saveNow(); this.push();
    return true;
  }

  async runSchedules() {
    if (!this.router.ready || this.busySchedules) return;
    this.busySchedules = true;
    try {
      const now = this.getNow();
      const shouldBeCutBy = new Map(); // mac -> { sch, wk }
      for (const sch of this.keep.d.schedules) {
        const wk = scheduleWindowKey(sch, now);
        if (!wk) continue;
        const ids = this.resolveTarget(sch.target, { includeProtected: false, includeOffline: true });
        for (const m of ids) {
          if (this.overrides.get(`${sch.id}:${m}`) === wk) continue;
          if (!shouldBeCutBy.has(m)) shouldBeCutBy.set(m, { sch, wk });
        }
      }

      // 1. Cut devices entering an active schedule window
      const toCutTvs = [], toCutNet = [];
      for (const [m, { sch }] of shouldBeCutBy) {
        if (!this.blocked.has(m)) {
          (sch.shutTvs ? toCutTvs : toCutNet).push({ m, sch });
        }
      }
      if (toCutTvs.length) {
        const ids = toCutTvs.map(x => x.m);
        try {
          await this.close(ids, 0, { source: 'schedule', skipLog: true });
          for (const { m, sch } of toCutTvs) this.keep.d.schedCut[m] = sch.id;
          this.log('schedule', `Πρόγραμμα «${toCutTvs[0].sch.name}»: κόπηκαν ${ids.length} συσκευές`, `Schedule “${toCutTvs[0].sch.name}”: cut ${ids.length} devices`, { ids });
        } catch {}
      }
      if (toCutNet.length) {
        const ids = toCutNet.map(x => x.m);
        try {
          await this.net(ids, false, 0, { source: 'schedule', skipLog: true });
          for (const { m, sch } of toCutNet) this.keep.d.schedCut[m] = sch.id;
          this.log('schedule', `Πρόγραμμα «${toCutNet[0].sch.name}»: κόπηκαν ${ids.length} συσκευές`, `Schedule “${toCutNet[0].sch.name}”: cut ${ids.length} devices`, { ids });
        } catch {}
      }

      // 2. Re-open devices whose schedule window ended (and aren't held by another schedule or manual timer)
      const toOpen = [];
      for (const [m, sid] of Object.entries(this.keep.d.schedCut)) {
        if (!shouldBeCutBy.has(m)) {
          if (this.blocked.has(m) && !this.keep.d.until[m]) toOpen.push(m);
          else delete this.keep.d.schedCut[m];
        }
      }
      if (toOpen.length) {
        try {
          await this.net(toOpen, true, 0, { source: 'schedule', skipLog: true });
          for (const m of toOpen) delete this.keep.d.schedCut[m];
          this.log('schedule', `Τέλος προγράμματος: άνοιξαν ${toOpen.length} συσκευές`, `Schedule ended: opened ${toOpen.length} devices`, { ids: toOpen });
        } catch {}
      }
      this.keep.save();
    } finally {
      this.busySchedules = false;
    }
  }

  peek(name) { if (!this.box?.peek) throw fault('unsupported'); return this.box.peek(String(name)); }
  async #timers() {
    if (!this.router.ready || this.busyTimers) return;
    const due = Object.entries(this.keep.d.until).filter(([, t]) => t <= Date.now()).map(([m]) => m);
    if (!due.length) return;
    this.busyTimers = true;
    try { await this.net(due, true, 0, { source: 'timer' }); } catch {}
    this.busyTimers = false;
  }

  /* ---- device editing, hygiene & prefs ---- */
  edit(m, { name, kind, room, owner, protected: prot, note }) {
    m = mac(m); const k = this.keep.dev(m);
    if (name !== undefined) k.name = String(name).trim().slice(0, 40) || undefined;
    if (kind) k.kind = String(kind).slice(0, 12);
    if (room) k.room = String(room).slice(0, 12);
    if (owner !== undefined) k.owner = String(owner).trim().slice(0, 32) || undefined;
    if (typeof prot === 'boolean') k.protected = prot;
    if (note !== undefined) k.note = String(note).trim().slice(0, 120) || undefined;
    delete k.newFlag;
    this.keep.save(); this.push();
    return true;
  }

  forgetDevice(m) {
    m = mac(m);
    if (this.live.has(m) || this.blocked.has(m) || this.#fixed(m)) throw fault('cannot');
    delete this.keep.d.devices[m]; delete this.keep.d.until[m]; delete this.keep.d.tv[m]; delete this.keep.d.schedCut[m];
    this.hints.delete(m);
    this.keep.saveNow(); this.push();
    return true;
  }

  ackNew(m) {
    if (m === '*') { for (const k of Object.values(this.keep.d.devices)) delete k.newFlag; }
    else { const k = this.keep.d.devices[mac(m)]; if (k) delete k.newFlag; }
    this.keep.save(); this.push();
    return true;
  }

  async setPrefs(p = {}) {
    let reconnect = false;
    if (['auto', 'day', 'night'].includes(p.theme)) this.keep.d.prefs.theme = p.theme;
    if (typeof p.alertNewDevices === 'boolean') this.keep.d.prefs.alertNewDevices = p.alertNewDevices;
    if (typeof p.manualRouter === 'string') {
      const clean = p.manualRouter.trim().slice(0, 40);
      if (clean !== (this.keep.d.prefs.manualRouter || '')) {
        this.keep.d.prefs.manualRouter = clean;
        reconnect = true;
      }
    }
    this.keep.saveNow();
    if (reconnect && this.me) await this.#connect();
    else this.push();
    return true;
  }

  /* ---- what the screen sees ---- */
  #all() {
    const now = Date.now(), out = [], use = this.keep.d.usage[day()] || {}, nodes = new Map(this.nodes.map(n => [n.mac, n]));
    for (const m of new Set([...Object.keys(this.keep.d.devices), ...this.live.keys(), ...this.blocked, ...nodes.keys()])) {
      const k = this.keep.d.devices[m] || {}, l = this.live.get(m), node = nodes.get(m) || (k.ip === this.me?.router && k.ip && { main: !this.router.behind, name: this.router.behind ? this.router.between : this.router.name }) || ((this.#deco(m) || this.#unit(m)) && { main: false }), h = this.hints.get(m), blocked = this.blocked.has(m);
      if (!l && !blocked && !node && !k.name && !k.owner && !k.protected && now - (k.seen || 0) > MONTH) continue;
      const hints = learn(k.hints, h), d = describe({ mac: m, routerName: node?.name || k.rn, routerType: k.rt, maker: this.maker(m), hints, self: m === this.me?.mac, node: !!node, main: node?.main });
      const here = !blocked && (!!l || (!!node && (node.main !== false || now - (k.seen || 0) < 864e5)) || m === this.me?.mac || ((!this.router.ready || this.router.behind) && now - (k.seen || 0) < 90000));
      const fixed = this.#fixed(m);
      out.push({
        id: m, kind: k.kind || d.kind, name: k.name ? [k.name, k.name] : d.name, given: !!k.name,
        maker: d.maker, model: d.model, said: node ? '' : d.said, room: k.room || d.room,
        owner: k.owner || '', protected: !!k.protected, note: k.note || '', isNew: !!(k.newFlag && !fixed && this.keep.d.prefs.alertNewDevices),
        guess: d.guess && !k.name && !k.kind, online: here, seen: k.seen || 0, blocked,
        until: blocked ? this.keep.d.until[m] || 0 : 0, schedBy: blocked ? this.keep.d.schedCut[m] || '' : '',
        down: l?.down || 0, up: l?.up || 0, today: use[m] || 0, ip: k.ip || '',
        wired: !!(l?.wired || k.band === 'wired'), band: l?.band || k.band || '',
        power: this.#power(m), fixed, behind: this.#carried(m) && !node && m !== this.me?.mac,
        self: m === this.me?.mac, main: !!node?.main,
      });
    }
    if (this.router.behind) out.push({ id: 'central', kind: 'router', name: [`Κεντρικό router · ${this.router.name}`, `Main router · ${this.router.name}`], given: true, maker: '', model: '', said: '', room: 'hall', owner: '', protected: false, note: '', isNew: false, guess: false, online: true, seen: now, blocked: false, until: 0, schedBy: '', down: 0, up: 0, today: 0, ip: this.router.host, wired: true, band: 'wired', power: null, fixed: true, self: false, still: true, main: true });
    const seen = new Map(); for (const d of out.sort((a, b) => (this.keep.d.devices[a.id]?.first || 0) - (this.keep.d.devices[b.id]?.first || 0) || (a.id < b.id ? -1 : 1))) { const key = d.name[0], n = (seen.get(key) || 0) + 1; seen.set(key, n); if (n > 1) d.name = d.name.map(x => `${x} ${n}`); }
    return out;
  }

  view(askerIp) {
    const devices = this.#all(), mine = devices.find(d => d.ip && d.ip === askerIp), now = this.getNow();
    const schedules = this.keep.d.schedules.map(s => ({ ...s, activeNow: !!scheduleWindowKey(s, now) }));
    return {
      v: 2,
      router: { ...this.router, canBlock: this.canBlock !== false, page: this.router.host ? `https://${this.router.host}/` : null, nodes: this.nodes },
      health: this.health,
      scanning: this.scanning,
      progress: this.progress,
      devices,
      people: this.keep.d.people,
      scenes: this.keep.d.scenes,
      activeScene: this.activeScene,
      schedules,
      log: this.keep.d.log.slice(0, 40),
      prefs: this.keep.d.prefs,
      mine: mine?.id || null,
      down: devices.reduce((s, d) => s + d.down, 0),
      up: devices.reduce((s, d) => s + d.up, 0),
      at: Date.now(),
    };
  }
  push() { if (this.waiting) return; this.waiting = setTimeout(() => { this.waiting = null; this.emit('change'); }, 60); }
}
export { RouterError, TvError };
