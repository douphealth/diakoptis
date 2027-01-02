import { planScene } from '../web/scene-plan.js';
// The house: orchestrates BOTH the central router AND any secondary/mesh router (e.g. TP-Link Deco),
// and merges every device into one house. A device is closed on whichever router can keep it closed.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Deco, RouterError, mac } from './router/deco.mjs';
import { findTopology, probeTitle } from './router/find.mjs';
import { whereAmI, look, wake, arpTable, tcpPing, nudge } from './scan.mjs';
import { describe, powerWay } from './label.mjs';
import { AndroidTv, Pairing, TvError } from './tv/androidtv.mjs';
import { SamsungPairing, press, reachable } from './tv/samsung-h.mjs';
import { DEFAULT_SCENES } from './keep.mjs';
import { Family, cleanLimit } from './family.mjs';
import { Later } from './later.mjs';
import { Habit } from './habit.mjs';
import { cleanRooms, placeOf, shown } from '../web/rooms.js';
import { parseHHMM, scheduleNext, scheduleWindowKey } from '../web/when.js';
export { scheduleNext, scheduleWindowKey };

const day = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const MONTH = 30 * 864e5, RECENT = 14 * 864e5;
const SLOW = new Set(['away', 'session', 'timeout', undefined]); // a router that is late once is not a router that is gone
const SHORT_MISS = new Set(['password', 'locked', 'newpassword']); // answers that trying again by ourselves would not change
const empty = v => v === undefined || v === null || v === '' || v === false || (typeof v === 'object' && !Object.values(v).some(x => !empty(x)));
export const learn = (old = {}, now = {}) => { const r = { ...old }; for (const [k, v] of Object.entries(now)) { if (empty(v)) { r[k] ??= v; continue; } r[k] = v && typeof v === 'object' && !Array.isArray(v) && r[k] && typeof r[k] === 'object' ? learn(r[k], v) : v; } return r; };
const fault = (code, message) => Object.assign(new Error(message || code), { code });
const subnet3 = ip => /^\d+\.\d+\.\d+\.\d+$/.test(ip || '') ? ip.split('.').slice(0, 3).join('.') : '';

export class Home extends EventEmitter {
  constructor(keep, { makers = {}, router = null, meshRouter = null, where = whereAmI, scan = look, table = arpTable, ports = {}, find = findTopology, ping = tcpPing, poke = nudge, clock = () => new Date(), wifi = null } = {}) {
    super();
    Object.assign(this, { keep, makers, given: router, givenMesh: meshRouter, where, scan, table, ports, find, ping, poke, getNow: clock, wifi });
    // Primary router state (e.g. Cosmote Speedport Plus 2, or standalone Deco)
    this.box = null; this.live = new Map(); this.blocked = new Set(); this.nodes = [];
    this.router = { found: false, ready: false, need: null, error: null, name: '', kind: '', flow: true, behind: false, doubleNat: false, between: '', detected: '', host: '' };
    // Secondary / Mesh router state (e.g. TP-Link Deco in Router Mode OR Access Point Mode!)
    this.meshBox = null; this.meshLive = new Map(); this.meshBlocked = new Set(); this.meshNodes = [];
    this.mesh = { found: false, ready: false, need: null, error: null, name: '', kind: '', host: '', ms: null, why: '', left: null };

    this.hints = new Map(); this.tvs = new Map(); this.pairing = new Map(); this.samsung = new Map();
    this.watchers = 0; this.scanning = false;
    this.progress = null; this.health = null; this.activeScene = null;
    const old = day(new Date(this.getNow().getTime() - 2 * 864e5));
    this.overrides = new Map(Object.entries(keep.d.over).filter(([, w]) => String(w) >= old));
    this.auto = new Map(); this.family = new Family(this); this.later = new Later(this); this.habit = new Habit(this);
    if (!keep.d.tonight || typeof keep.d.tonight !== 'object') keep.d.tonight = {};
    this.bootAt = Date.now();
    this.inFlightNet = 0; this.turn = 0; // goes up with every change on a router, so that a list read before it is not believed after it
    this.holdTries = new Map(); this.confirmed = new Set(); this.holding = null; this.line = Promise.resolve();
  }
  maker(m) { return (this.makers[m.replace(/:/g, '').slice(0, 6)] || '').split('\n')[0]; }
  get anyReady() { return !!(this.router.ready || this.mesh.ready); }

  log(type, textEl, textEn, more = {}) {
    const entry = { at: Date.now(), type, text: [textEl, textEn], ...more };
    this.keep.d.log.unshift(entry);
    if (this.keep.d.log.length > 100) this.keep.d.log.length = 100;
    this.keep.save();
  }

  notify(type, title, body, open) { this.emit('note', { type, title, body, open }); }

  async start() {
    for (const k of Object.values(this.keep.d.devices)) if (/^Unnamed /.test(k.rn || '')) k.rn = '';
    this.me = await this.where().catch(() => null);
    if (this.me) await this.#connect(); else this.router.error = 'nonet';
    this.settled = true;
    if (this.me) { this.look(); this.#openTvs(); }
    this.#loop();
    const beat = async () => {
      if (this.ticking || this.stopped) return; this.ticking = true;
      try { await this.tick(); } catch (e) { console.error('clock:', e.message); }
      this.ticking = false;
      // A timer that ends before the next beat gets a beat of its own, so that one minute is one minute.
      const now = Date.now(), next = Math.min(...Object.values(this.keep.d.until).filter(t => t > now)); clearTimeout(this.sharp);
      if (next - now < 5000) { this.sharp = setTimeout(beat, next - now + 20); this.sharp.unref?.(); }
    };
    this.clock = setInterval(beat, 5000);
    this.clock.unref?.();
    this.push();
  }

  // The Deco password has its own place, whatever role the Deco plays today, so the two passwords never overwrite each other.
  async #saved(kind) {
    if (!process.env.MESH_PASSWORD && !process.env.DECO_PASSWORD && !await this.#ourHouse()) return null;
    if (kind === 'deco') return process.env.MESH_PASSWORD || process.env.DECO_PASSWORD || await this.keep.meshPassword() || (this.keep.d.forRouter === 'deco' ? await this.keep.password() : null);
    return this.keep.d.forRouter === kind ? this.keep.password() : null;
  }
  // Another house may have a router of the same make at the same address. A saved password is offered only behind a gateway we have signed in behind before,
  // or one that a router of this house has shown us. No answer about the gateway counts as home, so that a silent router does not lock the owner out.
  async #gateMac() { try { return (await this.table(this.me.ip)).get(this.me.router) || ''; } catch { return ''; } }
  async #ourHouse() {
    const homes = this.keep.d.homes ||= []; if (!homes.length || this.given || this.givenMesh) return true;
    const g = await this.#gateMac(); if (!g || homes.includes(g)) return true;
    const known = Object.entries(this.keep.d.devices).filter(([, k]) => k.via); if (known.some(([m]) => m.slice(0, 14) === g.slice(0, 14))) return true;
    // The other Wi-Fi of the same house: the second router that we know from there is a neighbour here, at the address where we left it.
    const net = subnet3(this.me.router), second = known.filter(([m, k]) => k.ip && subnet3(k.ip) === net && (this.#deco(m) || this.#unit(m))).slice(0, 6); if (!second.length) return false;
    await this.poke(this.me.ip, second.map(([, k]) => k.ip)).catch(() => {}); const table = await this.table(this.me.ip).catch(() => new Map());
    return second.some(([m, k]) => table.get(k.ip) === m);
  }
  async #rememberHouse() { const g = await this.#gateMac(), homes = this.keep.d.homes ||= []; if (g && !homes.includes(g)) { homes.unshift(g); homes.length = Math.min(8, homes.length); this.keep.save(); } }
  // The router said no to the saved password. Once may be a busy router; twice means the password was changed.
  async #refused(kind) { const r = this.keep.d.refused ||= {}; r[kind] = (r[kind] || 0) + 1; if (r[kind] > 1) { delete r[kind]; await this.#store(kind, null); } else this.keep.save(); }
  #store(kind, p) { return kind === 'deco' ? this.keep.setMeshPassword(p) : this.keep.setPassword(p); }

  async #connect(known = null) {
    const manual = this.keep.d.prefs?.manualRouter || '';
    const manualMesh = this.keep.d.prefs?.manualMesh || '';
    let topo;
    if (this.given || this.givenMesh) {
      const pHost = this.given?.host || this.me?.router || '192.168.1.1';
      const mHost = this.givenMesh?.host || (this.givenMesh ? '192.168.68.1' : '');
      const doubleNat = !!(this.given?.behind || (this.given && this.givenMesh && subnet3(pHost) !== subnet3(mHost)));
      topo = {
        primary: this.given ? { box: this.given, name: this.given.name || '', kind: this.given.kind, host: pHost } : null,
        mesh: this.givenMesh ? { box: this.givenMesh, name: this.givenMesh.name || 'TP-Link Deco', kind: this.givenMesh.kind || 'deco', host: mHost } : null,
        doubleNat,
        behind: doubleNat && !this.givenMesh,
        between: this.given?.between || (doubleNat && this.givenMesh ? 'TP-Link Deco' : ''),
      };
    } else {
      topo = known || await this.find(this.me.router, { kept: this.keep.d.central, keptKind: this.keep.d.centralKind || 'speedport', keptMesh: this.keep.d.meshHost, manual, manualMesh });
    }

    // Setup Primary
    const c = topo.primary;
    this.box = c?.box || null; this.live = new Map(); this.blocked = new Set(); this.last = 0; this.askedBlocked = 0; this.canBlock = undefined; this.nodes = [];
    const detected = !c && this.me?.router && !this.given ? await probeTitle(manual || this.me.router).catch(() => '') : '';
    Object.assign(this.router, {
      found: !!c, ready: false, need: c ? 'password' : null, error: c ? null : 'router', why: '', left: null,
      name: c?.name || '', kind: c?.kind || '', flow: c ? c.box.constructor.flow !== false : false,
      doubleNat: !!topo.doubleNat, behind: !!topo.behind, between: topo.between || '',
      host: c?.host || manual || this.me?.router || '', detected,
    });
    if (c && !this.given && c.kind !== 'deco') { this.keep.d.central = c.host; this.keep.d.centralKind = c.kind; this.keep.d.gate = this.me?.router || ''; }

    // Setup Secondary / Mesh Router (if found!)
    this.#attachMesh(topo.mesh);
    this.push();

    // Auto sign-in to primary and mesh in parallel if passwords are saved
    const tasks = [];
    if (c) {
      const env = process.env.ROUTER_PASSWORD, p = env || await this.#saved(c.kind);
      if (p) tasks.push(this.login(p, env ? undefined : null, (env && process.env.ROUTER_USER) || this.keep.d.user, 'primary').catch(e => { if (env) console.error('router sign-in:', e.code); }));
    }
    if (topo.mesh) {
      const envM = process.env.MESH_PASSWORD || process.env.DECO_PASSWORD, pm = await this.#saved('deco');
      if (pm) tasks.push(this.login(pm, envM ? undefined : null, 'admin', 'mesh').catch(() => {}));
    }
    if (tasks.length) await Promise.all(tasks);
  }

  #attachMesh(m) {
    this.meshBox = m?.box || null; this.meshLive = new Map(); this.meshBlocked = new Set(); this.meshLast = 0; this.meshAskedBlocked = 0; this.meshCanBlock = undefined; this.meshNodes = [];
    Object.assign(this.mesh, {
      found: !!m, ready: false, need: m ? 'password' : null, error: null, why: '', left: null,
      name: m?.name || '', kind: m?.kind || '', host: m?.host || '', ms: null,
    });
    if (m && !this.givenMesh) this.keep.d.meshHost = m.host;
  }

  async retryNetwork() {
    this.lastTry = 0;
    const present = await this.#moved(true);
    if (present && this.anyReady) await this.refresh().catch(() => {});
    this.push();
    // ok describes the local interface only. Router control requires a separate successful login.
    return { ok: !!present, error: present ? (this.router.error || null) : 'nonet', controllerReady: !!present && this.anyReady };
  }

  #moved(force = false) {
    if (this.networkProbe) return this.networkProbe;
    if (!force && Date.now() - (this.askedWhere || 0) < 15000) return Promise.resolve(!!this.me);
    this.askedWhere = Date.now();
    this.networkProbe = this.#checkInterface().finally(() => { this.networkProbe = null; });
    return this.networkProbe;
  }

  async #checkInterface() {
    const now = await this.where().catch(() => null);
    if (!now) {
      // Detach volatile observations and control handles; never erase saved household rules or holds.
      const wasOnline = !!this.me || this.router.error !== 'nonet';
      this.me = null; this.box = null; this.turn++; this.health = null;
      this.live.clear(); this.blocked.clear(); this.nodes = []; this.confirmed.clear();
      Object.assign(this.router, { found: false, ready: false, need: null, error: 'nonet', host: '', why: '', behind: false, doubleNat: false, canBlock: false });
      this.#attachMesh(null);
      if (wasOnline) this.push();
      return false;
    }
    const same = this.me && now.ip === this.me.ip && now.router === this.me.router;
    if (same && this.router.error !== 'nonet' && ((this.box || this.meshBox) || Date.now() - (this.lastTry || 0) < 60000)) return true;
    this.lastTry = Date.now(); this.me = now; await this.#connect();
    if (!same) { this.emit('moved'); this.look(); }
    return true;
  }
  // A router that was busy or restarting when we first asked gets asked again, and one that went missing is looked for again.
  async #resume() {
    if (!this.me || this.given || this.givenMesh) return;
    const now = Date.now(), again = (st, key) => {
      if (st.ready || !st.found) return false;
      const wait = st.error === 'locked' ? 600000 : SHORT_MISS.has(st.error) ? Infinity : 30000;
      if (now - (this[key] || 0) < wait) return false;
      this[key] = now; return true;
    };
    if (this.box && again(this.router, 'triedMain')) { const p = this.box.password || await this.#saved(this.box.kind); if (p) await this.login(p, null, this.keep.d.user, 'primary').catch(() => {}); }
    if (this.meshBox && again(this.mesh, 'triedMesh')) { const p = this.meshBox.password || await this.#saved('deco'); if (p) await this.login(p, null, 'admin', 'mesh').catch(() => {}); }
    const lost = this.keep.d.gate === this.me.router && ((this.keep.d.central && (!this.box || this.box.kind === 'deco')) || (this.keep.d.meshHost && !this.meshBox && this.box && this.box.kind !== 'deco'));
    if (!lost) { this.searches = 0; return; }
    if (now - (this.searched || 0) < Math.min(900000, 45000 * 2 ** (this.searches || 0))) return;
    this.searched = now; this.searches = (this.searches || 0) + 1;
    const p = this.keep.d.prefs || {}, topo = await this.find(this.me.router, { kept: this.keep.d.central, keptKind: this.keep.d.centralKind || 'speedport', keptMesh: this.keep.d.meshHost, manual: p.manualRouter || '', manualMesh: p.manualMesh || '' }).catch(() => null);
    if (!topo) return;
    if (topo.primary && topo.primary.kind !== 'deco' && (!this.box || this.box.kind === 'deco')) await this.#connect(topo);
    else if (topo.mesh && !this.meshBox) { this.router.doubleNat = !!topo.doubleNat; this.router.behind = !!topo.behind; this.router.between = topo.between || ''; this.#attachMesh(topo.mesh); this.push(); const pm = await this.#saved('deco'); if (pm) await this.login(pm, null, 'admin', 'mesh').catch(() => {}); }
  }

  stop() { clearInterval(this.clock); clearTimeout(this.next); clearTimeout(this.sharp); this.tvs.forEach(t => t.stop()); this.keep.saveNow(); this.stopped = true; }

  /* ---- login & forget (supports target = 'primary' | 'mesh') ---- */
  async login(password, remember, user, target = 'primary') {
    if (target === 'mesh') return this.#loginMesh(password, remember);
    if (!this.box) throw fault('router');
    const box = this.box, name = String(user || box.constructor.user || (box.constructor.user === '' ? '' : 'admin')).trim().slice(0, 64);
    try { await box.login(password, name); } catch (e) {
      this.router.ready = false; this.router.need = 'password'; this.router.error = e.code; this.router.why = `${e.code}: ${e.message}`; this.router.left = e.left ?? null; this.push();
      if (e.code === 'password' && remember === null) await this.#refused(box.kind);
      throw e;
    }
    if (box !== this.box) return true;
    if (this.keep.d.refused) delete this.keep.d.refused[box.kind];
    this.#rememberHouse().catch(() => {});
    this.router.found = true; this.router.ready = true; this.router.need = null; this.router.error = null; this.router.why = ''; this.router.name = box.kind === 'deco' ? this.router.name || 'TP-Link Deco' : box.name || this.router.name || box.kind;
    if (box.kind !== 'deco') { this.keep.d.forRouter = box.kind; this.keep.d.user = name; }
    if (remember === true) this.router.kept = await this.#store(box.kind, password).catch(() => false);
    if (remember === false) await this.#store(box.kind, null);
    this.spotsAt = Date.now(); await this.refresh(); // who is at home comes first, the names of the Wi-Fi points after
    try { this.nodes = await box.nodes(); const m = this.nodes.find(n => n.main); if (m?.model && box.kind === 'deco') this.router.name = 'TP-Link Deco ' + m.model; } catch {}
    this.push();
    this.healthCheck().catch(() => {});
    return true;
  }

  async #loginMesh(password, remember) {
    if (!this.meshBox) throw fault('router');
    const box = this.meshBox;
    try { await box.login(password); } catch (e) {
      this.mesh.ready = false; this.mesh.need = 'password'; this.mesh.error = e.code; this.mesh.why = `${e.code}: ${e.message}`; this.mesh.left = e.left ?? null; this.push();
      if (e.code === 'password' && remember === null) await this.#refused('deco');
      throw e;
    }
    if (box !== this.meshBox) return true;
    if (this.keep.d.refused) delete this.keep.d.refused.deco;
    this.#rememberHouse().catch(() => {});
    this.mesh.found = true; this.mesh.ready = true; this.mesh.need = null; this.mesh.error = null; this.mesh.why = ''; this.mesh.name ||= 'TP-Link Deco';
    if (remember === true) await this.keep.setMeshPassword(password).catch(() => false);
    if (remember === false) await this.keep.setMeshPassword(null);
    this.spotsAt = Date.now(); await this.refresh();
    try { this.meshNodes = await box.nodes(); const m = this.meshNodes.find(n => n.main); if (m?.model) this.mesh.name = 'TP-Link Deco ' + m.model; } catch {}
    this.log('mesh', `Συνδέθηκε το ${this.mesh.name}`, `Connected ${this.mesh.name}`); this.push();
    this.healthCheck().catch(() => {});
    return true;
  }

  async forget(target = 'primary') {
    if (target === 'mesh') {
      await this.keep.setMeshPassword(null);
      if (this.meshBox) { this.meshBox.stok = null; this.meshBox.in = false; this.meshBox.password = null; }
      this.mesh.ready = false; this.mesh.need = this.meshBox ? 'password' : null; this.push(); return;
    }
    if (this.box?.kind === 'deco') await this.keep.setMeshPassword(null);
    await this.keep.setPassword(null);
    if (this.box) { this.box.stok = null; this.box.in = false; this.box.password = null; }
    this.router.ready = false; this.router.need = this.box ? 'password' : null; this.push();
  }

  /* ---- dual-router refresh + anti-bypass watchdog ---- */
  async refresh() {
    if (!this.anyReady || this.inFlightNet > 0) return;
    const now = Date.now();
    const today = this.keep.d.usage[day(this.getNow())] ||= {};
    const knows = this.keep.d.knows ||= {}, fresh = new Set();
    const late = (st, e, what) => {
      st.missed = (st.missed || 0) + 1; st.why = `${what}: ${e.code} ${e.message}`;
      if (e.code === 'password' || e.code === 'locked') { st.ready = false; st.need = 'password'; st.error = e.code; }
      else if (st.error || st.missed > 2 || !SLOW.has(e.code)) st.error = e.code || 'router';
    };

    const ingest = (list, targetMap, viaTag, dt, countUsage) => {
      targetMap.clear();
      // The first list a router ever gives is who lives here, not a crowd of strangers.
      const first = !knows[viaTag]; if (list.length) knows[viaTag] = true;
      for (const c of list) {
        if (!c.mac || !c.online) continue;
        targetMap.set(c.mac, c);
        const existed = !!this.keep.d.devices[c.mac]?.first;
        const k = this.keep.dev(c.mac);
        k.rn = c.name || k.rn; k.rt = c.type || k.rt;
        if (c.ip) k.ip = c.ip;
        k.band = c.band || k.band;
        k.seen = now; k.first ||= now;
        // Track which router carries this device
        if (k.via && k.via !== viaTag && k.via !== 'both') k.via = 'both';
        else k.via ||= viaTag;
        if (viaTag === 'mesh' && c.nodeMac) k.nodeMac = c.nodeMac;

        if (!existed && !first && !this.#fixed(c.mac)) {
          k.newFlag = true;
          if (this.keep.d.prefs?.guardNewDevices) {
            k.guardBlocked = true;
          } else {
            this.log('new', `Νέα συσκευή στο Wi-Fi: ${k.name || k.rn || c.mac}`, `New device joined Wi-Fi: ${k.name || k.rn || c.mac}`, { ids: [c.mac] });
            if (this.keep.d.prefs?.alertNewDevices) this.notify('new', ['Νέα συσκευή στο Wi-Fi', 'New device on the Wi-Fi'], [k.rn || 'Άνοιξε τον Διακόπτη για να τη δεις.', k.rn || 'Open Homeswitch to see it.'], ['Νέα συσκευή στο Wi-Fi του σπιτιού.', 'A new device joined the home Wi-Fi.']);
          }
        }
        if (countUsage && dt && c.rates !== false && (c.down || c.up)) {
          today[c.mac] = Math.round((today[c.mac] || 0) + (c.down + c.up) * dt);
        }
      }
    };

    // One reading of a router at a time. Whoever asks meanwhile waits for the one that is running: the list of a real Deco takes seconds, and asking again only made a queue.
    const reading = this.reading ||= {}, jobs = [], once = (tag, box, job) => { if (reading[tag]?.box !== box) { const mine = reading[tag] = { box, done: job().finally(() => { if (reading[tag] === mine) delete reading[tag]; }) }; } jobs.push(reading[tag].done); };
    if (this.router.ready && this.box) {
      once('main', this.box, async () => {
        const box = this.box, link = this.me;
        try {
          const list = await box.clients();
          if (box !== this.box) return;
          const dt = this.last ? Math.min(90, (now - this.last) / 1000) : 0; this.last = now;
          if (!this.askedBlocked || now - this.askedBlocked > 20000) {
            try {
              const turn = this.turn, b = await box.blocked(); if (box !== this.box || link !== this.me) return; if (turn === this.turn && !this.inFlightNet) { this.blocked = new Set(b.map(x => x.mac)); this.#sure(this.blocked); this.askedBlocked = now; }
              b.forEach(x => { const k = this.keep.dev(x.mac); if (!k.first && !/^Unnamed /.test(x.name)) k.rn ||= x.name; else if (/^Unnamed /.test(k.rn || '')) k.rn = ''; k.rt ||= x.type; k.seen ||= now; });
              this.canBlock = true;
            } catch (e) { if (e.code === 'unsupported' || e.code === 'router') { this.canBlock = false; this.router.why = `block list: ${e.code} ${e.message}`; } else throw e; }
          }
          ingest(list, this.live, 'main', dt, !this.mesh.ready); fresh.add('main');
          this.router.error = null; this.router.missed = 0;
          if (box.lastMs != null) this.router.ms = box.lastMs;
        } catch (e) {
          if (box !== this.box || link !== this.me) return;
          late(this.router, e, 'clients');
        }
      });
    }

    if (this.mesh.ready && this.meshBox) {
      once('mesh', this.meshBox, async () => {
        const box = this.meshBox, link = this.me;
        try {
          const list = await box.clients();
          if (box !== this.meshBox) return;
          const dt = this.meshLast ? Math.min(90, (now - this.meshLast) / 1000) : 0; this.meshLast = now;
          if (!this.meshAskedBlocked || now - this.meshAskedBlocked > 20000) {
            try {
              const turn = this.turn, b = await box.blocked(); if (box !== this.meshBox || link !== this.me) return; if (turn === this.turn && !this.inFlightNet) { this.meshBlocked = new Set(b.map(x => x.mac)); this.#sure(this.meshBlocked); this.meshAskedBlocked = now; }
              b.forEach(x => { const k = this.keep.dev(x.mac); if (!k.first && !/^Unnamed /.test(x.name)) k.rn ||= x.name; k.rt ||= x.type; k.seen ||= now; k.via ||= 'mesh'; });
              this.meshCanBlock = true;
            } catch (e) { if (e.code === 'unsupported' || e.code === 'router') { this.meshCanBlock = false; this.mesh.why = `block list: ${e.code} ${e.message}`; } else throw e; }
          }
          ingest(list, this.meshLive, 'mesh', dt, true); fresh.add('mesh');
          this.mesh.error = null; this.mesh.missed = 0;
          if (box.lastMs != null) this.mesh.ms = box.lastMs;
        } catch (e) {
          if (box !== this.meshBox || link !== this.me) return;
          late(this.mesh, e, 'mesh clients');
        }
      });
    }

    await Promise.all(jobs); this.readMs = Date.now() - now;
    if (fresh.size) this.family.count(fresh);
    const days = Object.keys(this.keep.d.usage).sort();
    while (days.length > 31) delete this.keep.d.usage[days.shift()];
    this.keep.save(60000);
    this.push();

    this.#guard().catch(() => {});
    this.#prune();
    this.hold().catch(e => console.error('hold:', e.message));
    this.#checkSpots().catch(() => {});
  }

  // Unknown devices stay out. Said only after it is true, and tried again as long as one of them is inside.
  async #guard() {
    if (!this.keep.d.prefs?.guardNewDevices || this.guarding) return;
    const inside = Object.entries(this.keep.d.devices).filter(([m, k]) => k.guardBlocked && !this.isCut(m) && (this.live.has(m) || this.meshLive.has(m)) && this.#mayTry('guard' + m)).map(([m]) => m);
    if (!inside.length) return; this.guarding = true;
    try {
      await this.net(inside, false, 0, { force: true, source: 'guard', skipLog: true }).catch(() => {});
      const out = inside.filter(m => this.isCut(m)), fail = inside.filter(m => !out.includes(m)); for (const m of fail) this.#tryLater('guard' + m); for (const m of out) this.holdTries.delete('guard' + m);
      const say = (l, el, en, note) => { l = l.filter(m => !(this.guardTold ||= new Set()).has(el + m)); if (!l.length) return; for (const m of l) this.guardTold.add(el + m); this.log('guard', ...(l.length === 1 ? [el, en] : note.many(l.length)), { ids: l }); this.notify('new', ...note.say); };
      say(out, 'Κλείδωσε έξω μια άγνωστη συσκευή', 'Locked out an unknown device', { many: n => [`Κλείδωσαν έξω ${n} άγνωστες συσκευές`, `Locked out ${n} unknown devices`], say: [['Άγνωστη συσκευή, κλειδώθηκε έξω', 'Unknown device, locked out'], ['Άνοιξε τον Διακόπτη για να την εγκρίνεις.', 'Open Homeswitch to approve it.'], ['Μια άγνωστη συσκευή κλειδώθηκε έξω από το Wi-Fi.', 'An unknown device was locked out of the Wi-Fi.']] });
      say(fail, 'Μπήκε άγνωστη συσκευή και το router δεν την έκλεισε. Ξαναδοκιμάζω.', 'An unknown device joined and the router did not close it. Trying again.', { many: n => [`Μπήκαν ${n} άγνωστες συσκευές και το router δεν τις έκλεισε. Ξαναδοκιμάζω.`, `${n} unknown devices joined and the router did not close them. Trying again.`], say: [['Άγνωστη συσκευή στο Wi-Fi', 'Unknown device on the Wi-Fi'], ['Το router δεν την έκλεισε ακόμα. Ξαναδοκιμάζω.', 'The router has not closed it yet. Trying again.'], ['Μια άγνωστη συσκευή μπήκε στο Wi-Fi και δεν έχει κλειδωθεί ακόμα.', 'An unknown device joined the Wi-Fi and is not locked out yet.']] });
    } finally { this.guarding = false; }
  }
  // A router that refuses is not asked every five seconds for ever.
  #mayTry(key) { return !(this.holdTries.get(key)?.next > Date.now()); }
  #tryLater(key, most = 600000) { const n = (this.holdTries.get(key)?.n || 0) + 1; this.holdTries.set(key, { n, next: Date.now() + Math.min(most, 5000 * 2 ** n) }); }
  // Phones change their address by themselves. The ones nobody named and nobody has seen for two months are forgotten, or the list grows for ever.
  #prune() {
    const now = Date.now(); if (now - (this.pruned || 0) < 864e5) return; this.pruned = now; const d = this.keep.d;
    for (const [m, k] of Object.entries(d.devices)) {
      if (k.name || k.owner || k.protected || k.note || k.unit || k.room || k.sorted || d.held[m] || d.tv[m] || d.release[m] || d.ends[m] || this.live.has(m) || this.meshLive.has(m) || this.#isBlockedAnywhere(m) || this.#fixed(m)) continue;
      if (now - (k.seen || k.first || 0) > 2 * MONTH) { delete d.devices[m]; delete d.until[m]; delete d.schedCut[m]; this.hints.delete(m); }
    }
  }

  // Wi-Fi points of the Deco: one that loses power takes a part of the house with it, and nobody notices why.
  async #checkSpots() {
    const now = Date.now(); if (now - (this.spotsAt || 0) < 60000) return; this.spotsAt = now;
    for (const [box, st, key] of [[this.meshBox, this.mesh, 'meshNodes'], [this.box, this.router, 'nodes']]) {
      if (!st.ready || box?.kind !== 'deco' || !box.nodes) continue;
      const list = await box.nodes(); if (!list?.length || (key === 'meshNodes' ? this.meshBox : this.box) !== box) continue;
      this[key] = list; this.#judgeSpots(list);
    }
    this.push();
  }
  #judgeSpots(list) {
    const spots = this.keep.d.spots, misses = this.spotMiss ||= new Map();
    for (const n of list) {
      const name = n.name || 'Deco', was = spots[n.mac];
      if (n.online || n.main) {
        misses.delete(n.mac);
        if (was) { delete spots[n.mac]; this.log('spot', `Deco «${name}»: λειτουργεί πάλι`, `Deco “${name}” is working again`); this.keep.save(); }
        continue;
      }
      const k = (misses.get(n.mac) || 0) + 1; misses.set(n.mac, k);
      if (was || k < 2) continue;
      spots[n.mac] = { off: Date.now(), name }; this.keep.save();
      this.log('spot', `Deco «${name}»: δεν λειτουργεί`, `Deco “${name}” is not working`);
      this.notify('spot', [`Το Deco «${name}» δεν λειτουργεί`, `The Deco “${name}” is not working`], ['Δες αν είναι στην πρίζα.', 'Check that it is plugged in.'], ['Ένα σημείο Wi-Fi του σπιτιού δεν λειτουργεί.', 'One Wi-Fi point at home is not working.']);
    }
  }
  spotKnown(m) { const s = this.keep.d.spots[mac(m)]; if (s) s.known = true; this.keep.saveNow(); this.push(); return true; }

  // Did the computer drift to the Wi-Fi from where the Deco cannot be reached? Then nothing on the Deco can be closed or counted: say so, and know the way back.
  async checkWifi() {
    const now = Date.now(), away = !!this.#detectNatMesh() && !this.mesh.found; if (!away) { this.awayFrom = 0; this.awayTold = false; this.wifiBack = []; this.driftSaved = null; }
    if (!this.me || now - (this.wifiAt || 0) < (away ? 60000 : 300000)) return; this.wifiAt = now;
    if (!away) {
      if (this.wifi && this.mesh.ready && this.router.doubleNat && subnet3(this.me.ip) === subnet3(this.mesh.host)) { const n = await this.wifi.now(); if (n && n !== this.keep.d.meshWifi) { this.keep.d.meshWifi = n; this.keep.save(); } }
      return;
    }
    this.awayFrom ||= now;
    if (this.wifi) {
      const cur = await this.wifi.now(), known = this.keep.d.meshWifi;
      let back = [];
      if (cur) {
        if (known && known !== cur) back = [known];
        else if (!known) {
          this.driftSaved ||= await this.wifi.saved();
          const others = (this.driftSaved || []).filter(n => n !== cur);
          back = others.length <= 3 ? others : []; // wired, or too many to guess from: only words
        }
      }
      if (JSON.stringify(back) !== JSON.stringify(this.wifiBack || [])) { this.wifiBack = back; this.push(); }
    }
    if (!this.awayTold && this.keep.d.meshHost && this.keep.d.gate === this.me.router && now - this.awayFrom > 60000) {
      this.awayTold = true; this.log('net', 'Ο υπολογιστής άλλαξε Wi-Fi και δεν βλέπει το Deco', 'The computer changed Wi-Fi and cannot see the Deco');
      this.notify('wifi', ['Ο υπολογιστής άλλαξε Wi-Fi', 'The computer changed Wi-Fi'], ['Από εδώ δεν ελέγχω τις συσκευές του Deco. Πάτησε για να γυρίσει.', 'From here I cannot control the devices of the Deco. Press to go back.'], ['Ο υπολογιστής του σπιτιού άλλαξε Wi-Fi. Μέχρι να γυρίσει, δεν ελέγχω τις συσκευές του Deco.', 'The home computer changed Wi-Fi. Until it is back, I cannot control the devices of the Deco.']);
    }
  }
  async joinWifi(name) {
    if (!this.wifi || !(this.wifiBack || []).includes(name)) throw fault('wifi');
    if (!await this.wifi.join(name)) throw fault('wifi');
    this.askedWhere = 0; this.wifiAt = 0; await this.#moved(); this.push(); return true;
  }

  #loop() {
    clearTimeout(this.next); if (this.stopped) return;
    this.next = setTimeout(async () => {
      try {
        await this.#moved();
        await this.#resume();
        await this.refresh();
        await this.checkWifi();
        if (this.me && this.#blindHere()) await this.#quick();
        if (this.me && Date.now() - (this.health?.at || 0) > (this.wanMiss === 1 ? 9000 : this.watchers ? 60000 : 120000)) await this.healthCheck();
      } catch (e) { console.error('round:', e.message); }
      this.#loop();
    }, this.watchers ? Math.max(3500, Math.min(10000, (this.readMs || 0) * 1.5)) : // a slow router gets time to breathe: it also carries the internet of the house
       Object.keys(this.keep.d.held).length ? 15000 : this.family.counts || this.wanMiss === 1 ? 20000 : 45000);
  }
  // The router of the network this computer sits on has not let us in yet: then who is home is found by asking around.
  #blindHere() { return this.router.doubleNat ? !this.mesh.ready : !this.router.ready; }
  async #quick() {
    if (Date.now() - (this.asked || 0) < 12000) return; this.asked = Date.now();
    try {
      const sub = subnet3(this.me.ip), near = Object.entries(this.keep.d.devices).filter(([, k]) => subnet3(k.ip) === sub && Date.now() - (k.seen || 0) < RECENT);
      await this.poke(this.me.ip, near.map(([, k]) => k.ip));
      const t = await this.table(this.me.ip), now = Date.now(); let news = false;
      for (const [ip, m] of t) if (this.hints.has(m) || this.keep.d.devices[m]) { const k = this.keep.dev(m); k.ip = ip; k.seen = now; news = true; }
      if (news) this.push();
    } catch {}
  }
  watch(n) { this.watchers = Math.max(0, this.watchers + n); if (n > 0) { this.refresh(); this.#loop(); if (!this.looked || (!this.router.ready && !this.mesh.ready && Date.now() - this.looked > 300000)) this.look(); } }

  /* ---- looking around + live AP-mode Deco discovery ---- */
  async look() {
    if (this.scanning || !this.me) return; this.scanning = true; this.push();
    try {
      const knownIps = (this.router.ready || this.mesh.ready) ? [...new Set([...this.live.values(), ...this.meshLive.values()].map(c => c.ip).filter(Boolean))] : [];
      const f = await this.scan(this.me.ip, { knownIps }), now = Date.now(); this.looked = now;
      let discoveredDeco = null;
      if (!this.given) {
        await Promise.all([...f.values()].filter(x => x.ip !== this.me.router && /tp-?link/i.test(this.maker(x.mac))).map(async x => {
          const probe = await Deco.probe(x.ip);
          if (probe) {
            x.hints.deco = true;
            if (!discoveredDeco) discoveredDeco = { host: x.ip, name: 'TP-Link Deco', kind: 'deco', plain: probe.plain, box: new Deco(x.ip, { plain: probe.plain }) };
          }
        }));
      }
      for (const x of f.values()) if (x.ip === this.me.router || x.hints.deco) this.keep.dev(x.mac).unit = true;
      this.unitList = null;
      for (const { ip, mac: m, hints } of f.values()) {
        const rich = Object.keys(hints.text || {}).length || hints.samsung || hints.upnp || hints.droid || hints.deco;
        this.hints.set(m, learn(this.hints.get(m), hints));
        const k = this.keep.dev(m);
        if (k.ip !== ip) for (const o of Object.values(this.keep.d.devices)) if (o !== k && o.ip === ip) o.ip = '';
        k.ip = ip; k.seen = now; if (!this.anyReady) k.first ||= now; if (rich) k.hints = learn(k.hints, hints);
      }
      // If we found a reachable Deco on the LAN (e.g. Access Point mode!) and weren't connected to a mesh router yet, attach it!
      if (discoveredDeco && !this.meshBox && this.box && this.box.kind !== 'deco') {
        this.#attachMesh(discoveredDeco);
        const pm = await this.#saved('deco');
        if (pm) this.login(pm, null, 'admin', 'mesh').catch(() => {});
      }
      const s = this.keep.dev(this.me.mac); s.ip = this.me.ip; s.seen = now; s.first ||= now;
      this.keep.save(); this.#openTvs();
    } catch (e) { console.error('scan:', e.message); } finally { this.scanning = false; }
    this.push();
  }

  /* ---- network health diagnostics ---- */
  async healthCheck() {
    const host = this.router.host || this.me?.router;
    const probe = (h, p) => { const first = p || 443; return this.ping(h, first, 1800).then(ms => ms ?? (first === 80 ? null : this.ping(h, 80, 1500))); };
    const [routerMs, meshMs, wanMs] = await Promise.all([
      host ? probe(host, this.box?.port) : null,
      this.mesh.host ? probe(this.mesh.host, this.meshBox?.port) : null,
      this.ping('1.1.1.1', 53, 2000).then(ms => ms ?? this.ping('8.8.8.8', 53, 2000)),
    ]);
    this.health = { at: Date.now(), routerOk: routerMs !== null, routerMs: routerMs ?? this.router.ms ?? null, meshOk: this.mesh.host ? meshMs !== null : null, meshMs: meshMs ?? this.mesh.ms ?? null, wanOk: wanMs !== null, wanMs };
    if (this.settled && this.router.error !== 'nonet' && (routerMs !== null || meshMs !== null)) this.#judgeNet(wanMs !== null);
    this.push();
    return this.health;
  }
  // One lost answer is nothing. Two in a row: the internet is down. When it is back, we say how long it was gone.
  #judgeNet(ok) {
    if (!ok) {
      this.wanMiss = (this.wanMiss || 0) + 1; this.wanFrom ||= Date.now();
      if (this.wanMiss === 2) { this.log('wan', 'Έπεσε το ίντερνετ του σπιτιού', 'The internet at home is down'); this.notify('wan', ['Έπεσε το ίντερνετ', 'The internet is down'], ['Το router λειτουργεί, η γραμμή όχι. Θα σου πω μόλις επανέλθει.', 'The router works, the line does not. You will hear when it is back.']); }
      return;
    }
    if (this.wanMiss > 1) { const m = Math.max(1, Math.round((Date.now() - this.wanFrom) / 60000)); this.log('wan', `Επανήλθε το ίντερνετ, έλειψε ${m}λ`, `The internet is back after ${m}m`); this.notify('wan', ['Επανήλθε το ίντερνετ', 'The internet is back'], [`Έλειψε ${m} λεπτά.`, `It was gone for ${m} minutes.`]); }
    this.wanMiss = 0; this.wanFrom = 0;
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
    if (on && (this.#isBlockedAnywhere(m) || this.keep.d.held[m])) await this.net([m], true);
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

  /* ---- topology awareness & ULTRA SMART DROP ---- */
  #isBlockedAnywhere(m) { return this.blocked.has(m) || this.meshBlocked.has(m); }
  // Is it really without internet? With two networks, a rule on one router does nothing for a device that sits on the other.
  isCut(m, known) {
    const p = this.blocked.has(m), s = this.meshBlocked.has(m);
    if (this.router.doubleNat && p !== s) {
      if (p && this.meshLive.has(m)) return false;
      if (s && this.live.has(m)) return false;
      if (p && !this.mesh.ready && !this.live.has(m) && this.#onMeshSide(m)) return false;
    }
    if (p || s) return true;
    return !!this.keep.d.held[m] && !this.live.has(m) && !this.meshLive.has(m) && !this.#isBehindUnreachableMesh(m, known);
  }
  #onMeshSide(m) { const s = subnet3(this.keep.d.devices[m]?.ip), main = subnet3(this.router.host); return !!s && !!main && s !== main; }
  #deco(m) {
    const k = this.keep.d.devices[m];
    const tp = /tp-?link/i.test(this.maker(m));
    const hasHint = !!(this.hints.get(m)?.deco || k?.hints?.deco);
    const hasName = /\bdeco\b|decomesh/i.test(k?.rn || '');
    return (hasHint || hasName) && (tp || hasName);
  }
  #unit(m) {
    const k = this.keep.d.devices; if (k[m]?.unit) return true;
    const l = this.unitList ||= new Set(Object.keys(k).filter(o => k[o].unit).map(o => o.slice(0, 14) + this.maker(o)));
    return l.size > 0 && l.has(m.slice(0, 14) + this.maker(m));
  }
  #fixed(m, nodeSet = null) {
    return m === this.me?.mac || (this.router.found && !!this.router.host && this.keep.d.devices[m]?.ip === this.router.host) || this.#deco(m) || this.#unit(m)
      || (nodeSet ? nodeSet.has(m) : this.nodes.some(n => n.mac === m) || this.meshNodes.some(n => n.mac === m))
      || this.keep.d.devices[m]?.ip === this.me?.router || (this.mesh.host && this.keep.d.devices[m]?.ip === this.mesh.host);
  }
  #labelOf(m) { const d = this.#all().find(x => x.id === m); return d?.name || [m, m]; }
  // Which of these can be closed at all, and how to call them in one line.
  switchable(ids) { const l = [...new Set((Array.isArray(ids) ? ids : []).map(mac))].filter(m => this.keep.d.devices[m] && !this.#fixed(m)); return l.length > 1 ? l.filter(m => !this.keep.d.devices[m].protected) : l; }
  words(ids) { return ids.length === 1 ? this.#labelOf(ids[0]) : [`${ids.length} συσκευές`, `${ids.length} devices`]; }
  // A change that got no answer may still have happened. When the router says the device is closed, it is ours, with the time that was asked for.
  #sure(closed) { for (const [m, x] of this.unsure ||= new Map()) { if (Date.now() - x.at > 600000) this.unsure.delete(m); else if (closed.has(m)) { this.unsure.delete(m); if (!this.keep.d.held[m]) { this.keep.d.held[m] = x.at; if (x.until) this.keep.d.until[m] = x.until; } } } }

  // Detects a TP-Link Deco box connected to Speedport in NAT/Router Mode (WAN port firewalled from Speedport LAN).
  #detectNatMesh() {
    if (this.mesh.ready || this.mesh.found || !this.router.found || this.router.kind === 'deco') return null;
    const mainSub = subnet3(this.router.host || this.me?.router);
    let decoMac = null, decoDev = null;
    for (const [m, k] of Object.entries(this.keep.d.devices)) {
      if ((this.live.has(m) || this.blocked.has(m) || (k.ip && subnet3(k.ip) === mainSub)) && this.#deco(m)) {
        decoMac = m; decoDev = k; break;
      }
    }
    const hidden = [];
    for (const [m, k] of Object.entries(this.keep.d.devices)) {
      if (this.#fixed(m)) continue;
      if (k.ip && mainSub && subnet3(k.ip) && subnet3(k.ip) !== mainSub && !this.live.has(m) && !this.blocked.has(m)) hidden.push(m);
    }
    if (!decoMac && !hidden.length) return null;
    return {
      mac: decoMac,
      ip: decoDev?.ip || '',
      name: decoDev?.rn || 'TP-Link Deco',
      blocked: !!(decoMac && this.blocked.has(decoMac)),
      until: decoMac && this.blocked.has(decoMac) ? this.keep.d.until[decoMac] || 0 : 0,
      back: this.wifiBack || [],
      hiddenCount: hidden.length,
      hiddenIds: hidden,
    };
  }

  #isBehindUnreachableMesh(m, known) {
    if (this.mesh.ready) return false;
    if (this.router.behind || this.router.doubleNat) {
      if (this.live.has(m)) return false;
      const k = this.keep.d.devices[m] || {};
      return k.ip ? this.#onMeshSide(m) : k.via !== 'main' && !this.blocked.has(m);
    }
    const nat = known === undefined ? this.#detectNatMesh() : known;
    return !!(nat && nat.hiddenIds.includes(m));
  }

  // Computes which router(s) should enforce a cut or open for a given MAC (Dual-Layer Ultra Smart Drop!).
  #targetsFor(m, on) {
    const pReady = this.router.ready && this.box;
    const mReady = this.mesh.ready && this.meshBox;
    const k = this.keep.d.devices[m] || {};
    const mainSub = subnet3(this.router.host);
    const meshSub = subnet3(this.mesh.host);
    const devSub = subnet3(k.ip);

    if (on) {
      // Opening: unblock on EVERY ready router where it is blocked (or both if unsure) so nothing gets half-stuck!
      return {
        primary: !!(pReady && (this.blocked.has(m) || (!mReady && !this.#isBehindUnreachableMesh(m)))),
        mesh: !!(mReady && (this.meshBlocked.has(m) || !pReady)),
      };
    }

    // Cutting (ULTRA SMART DROP):
    if (pReady && mReady) {
      const sameSubnet = !this.router.doubleNat && (!mainSub || !meshSub || mainSub === meshSub);
      if (sameSubnet) {
        // Access Point Mode / Unified Subnet: drop on BOTH Deco (instant Wi-Fi kick!) AND Speedport (zero-bypass WAN block!)
        return { primary: true, mesh: true };
      }
      // Double-NAT Dual-Router Mode (Speedport 192.168.1.x + Deco 192.168.68.x):
      const onMesh = this.meshLive.has(m) || this.meshBlocked.has(m) || (meshSub && devSub === meshSub) || k.via === 'mesh' || k.via === 'both';
      const onMain = this.live.has(m) || this.blocked.has(m) || (mainSub && devSub === mainSub) || k.via === 'main' || k.via === 'both';
      if (onMesh && onMain) return { primary: true, mesh: true };
      if (onMesh) return { primary: false, mesh: true };
      if (onMain) return { primary: true, mesh: false };
      return { primary: true, mesh: true }; // offline/unknown: block on both so neither subnet lets it back in!
    }
    if (mReady) return { primary: false, mesh: true };
    if (pReady) return { primary: true, mesh: false };
    return { primary: false, mesh: false };
  }

  // Emergency Mesh Gateway Cut: explicitly block/unblock a NAT-isolated Deco box on Speedport when user explicitly asks.
  async cutMeshGateway(on, minutes = 0) {
    if (!this.router.ready || !this.box) throw fault('password');
    const nat = this.#detectNatMesh();
    if (!nat?.mac) throw fault('cannot');
    const m = nat.mac;
    this.inFlightNet++;
    try {
      const r = await this.box.setBlocked([{ mac: m, name: nat.name || 'TP-Link Deco', type: 'router' }], !on);
      this.turn++; this.blocked = r.blocked; this.askedBlocked = Date.now();
      if (!r.missed.includes(m)) {
        if (!on && minutes > 0) this.keep.d.until[m] = Date.now() + minutes * 60000;
        else delete this.keep.d.until[m];
      }
      this.log(on ? 'open' : 'cut',
        on ? `Άνοιξε όλο το δίκτυο Deco (${nat.name})` : `Έκλεισε όλο το δίκτυο Deco (${nat.name})${minutes ? ` (${minutes}λ)` : ''}`,
        on ? `Restored entire Deco mesh (${nat.name})` : `Paused entire Deco mesh (${nat.name})${minutes ? ` (${minutes}m)` : ''}`, { ids: [m] });
      this.keep.saveNow(); this.push();
      if (r.missed.length) throw Object.assign(fault('notall'), { missed: r.missed });
      return true;
    } finally {
      this.inFlightNet--;
    }
  }

  // One order at a time, in the order they were given: whoever pressed last has the last word.
  stamp(ids, actionId = 'act-' + crypto.randomBytes(6).toString('hex')) {
    const revs = {};
    for (const id of ids) {
      const m = mac(id), k = this.keep.dev(m), prev = Number(k.rev) || 0;
      k.prevRev = prev; k.rev = prev + 1; k.actId = actionId;
      revs[m] = k.rev;
    }
    return { actionId, revs };
  }
  net(...order) { const mine = this.line.then(() => this.#net(...order)); this.line = mine.catch(() => {}); return mine; }
  async #net(ids, on, minutes = 0, { force = false, source = 'manual', label = null, skipLog = false, actionId = '', skipStamp = false } = {}) {
    if (!this.anyReady) throw fault('password');
    if (this.holding) await this.holding;
    let list = [...new Set(ids.map(mac))].filter(m => on || !this.#fixed(m));
    if (!on && !force && list.length > 1) list = list.filter(m => !this.keep.d.devices[m]?.protected);
    if (!list.length) throw fault('self');
    if (!on && list.every(m => this.#isBehindUnreachableMesh(m))) throw fault('behind');
    if (!on) list = list.filter(m => !this.#isBehindUnreachableMesh(m));

    const v = new Map(this.#all().map(d => [d.id, d])), was = new Map(list.map(m => [m, this.isCut(m) || !!this.keep.d.held[m] ? this.keep.d.until[m] || (this.keep.d.schedCut[m] ? 0 : Infinity) : 0]));
    const toPrimary = [], toMesh = [], later = new Set();
    for (const m of list) {
      const tg = this.#targetsFor(m, on);
      if (tg.primary && this.blocked.has(m) !== !on) {
        // Some routers take devices one by one. Those that are out of the house do not keep the others waiting.
        if (!on && list.length > 1 && this.box.constructor.oneByOne && !this.live.has(m)) later.add(m); else toPrimary.push(m);
      }
      if (tg.mesh && this.meshBlocked.has(m) !== !on) toMesh.push(m);
    }

    const totalWork = toPrimary.length + toMesh.length;
    let failed = null;

    const steps = new Map();
    const applyRouter = async (box, macs, isMesh) => {
      if (!macs.length) return;
      const items = macs.map(m => ({ mac: m, name: v.get(m)?.name?.[1] || 'device', type: this.keep.d.devices[m]?.rt }));
      let r; try {
        r = await box.setBlocked(items, !on, {
          onProgress: (done) => {
            if (totalWork > 1) {
              steps.set(isMesh, done);
              this.progress = { done: Math.min(totalWork, [...steps.values()].reduce((a, b) => a + b, 0)), total: totalWork, on, label };
              this.push();
            }
          },
        });
      } catch (e) {
        // The answer was lost, not always the change: ask once what is closed now.
        if (!SLOW.has(e.code)) throw e;
        const now = await box.blocked(true).then(b => new Set(b.map(x => x.mac)), () => null);
        if (!now) { if (!on) for (const m of macs) (this.unsure ||= new Map()).set(m, { at: Date.now(), until: minutes > 0 ? Date.now() + minutes * 60000 : 0 }); throw e; }
        r = { blocked: now, missed: macs.filter(m => now.has(m) === on) }; if (r.missed.length === macs.length) throw e;
      }
      // Smart verification retry pass if any device was missed on first try
      if (r.missed.length) {
        await new Promise(z => setTimeout(z, 600));
        const retryItems = r.missed.map(m => ({ mac: m, name: v.get(m)?.name?.[1] || 'device', type: this.keep.d.devices[m]?.rt }));
        r = await box.setBlocked(retryItems, !on);
      }
      this.turn++;
      if (isMesh) { this.meshBlocked = r.blocked; this.meshCanBlock = true; this.meshAskedBlocked = Date.now(); }
      else { this.blocked = r.blocked; this.canBlock = true; this.askedBlocked = Date.now(); }
    };

    if (totalWork) {
      this.inFlightNet++;
      if (totalWork > 1) { this.progress = { done: 0, total: totalWork, on, label }; this.push(); }
      try {
        // One router that does not answer must not undo what the other one did.
        for (const x of await Promise.allSettled([applyRouter(this.box, toPrimary, false), applyRouter(this.meshBox, toMesh, true)])) if (x.status === 'rejected') failed ||= x.reason;
      } finally {
        this.inFlightNet--;
        this.progress = null;
      }
    }

    const missedSet = new Set(on ? list.filter(m => this.#isBlockedAnywhere(m)) : list.filter(m => !later.has(m) && !this.isCut(m)));
    const missed = [...missedSet];
    if (failed && missed.length === list.length) { this.push(); throw failed; }
    const byHand = source === 'manual' || source === 'scene' || source === 'later';
    if (byHand) this.family.touched(list);
    const now = this.getNow(), waiting = this.#waiting;
    for (const m of list) {
      if (missedSet.has(m)) continue;
      // Closing a whole room for an hour does not open, an hour later, what was closed for longer.
      const end = !on && minutes > 0 ? Date.now() + minutes * 60000 : 0;
      if (end && list.length > 1 && was.get(m) > end) { if (was.get(m) !== Infinity) this.keep.d.until[m] = was.get(m); else delete this.keep.d.until[m]; }
      else if (end) this.keep.d.until[m] = end; else delete this.keep.d.until[m];
      if (on) {
        delete this.keep.d.devices[m]?.guardBlocked;
        if (this.keep.d.held[m] && waiting) this.keep.d.release[m] = Date.now();
        delete this.keep.d.held[m];
      } else {
        this.keep.d.held[m] ||= Date.now(); delete this.keep.d.release[m];
        if (byHand) delete this.keep.d.schedCut[m];
      }
      for (const t of ['main', 'mesh', 'guard', 'sched', 'timer']) this.holdTries.delete(t + m); this.confirmed.delete('main' + m); this.confirmed.delete('mesh' + m);

      if (on && source !== 'schedule') delete this.keep.d.schedCut[m];
      if (on && byHand) for (const { sch, wk } of this.#duties(now)) this.overrides.set(`${sch.id}:${m}`, wk);
      if (!on && byHand) for (const key of [...this.overrides.keys()]) if (key.endsWith(':' + m)) this.overrides.delete(key);
    }
    const changed = list.filter(m => !missedSet.has(m));
    const stamped = !skipStamp && changed.length ? this.stamp(changed, actionId || undefined) : { actionId: actionId || '', revs: {} };
    if (byHand) this.keep.d.over = Object.fromEntries(this.overrides);
    if (!on && source === 'manual') this.habit.note(changed, minutes);

    if (source === 'manual') this.activeScene = null;
    if (!skipLog) {
      if (changed.length === 1) {
        const n = v.get(changed[0])?.name || [changed[0], changed[0]];
        this.log(on ? 'open' : 'cut',
          on ? `${n[0]}: άνοιξε το ίντερνετ` : `${n[0]}: έκλεισε${minutes ? ` (${minutes}λ)` : ''}`,
          on ? `${n[1]}: internet opened` : `${n[1]}: closed${minutes ? ` (${minutes}m)` : ''}`, { ids: changed });
      } else if (changed.length > 1) {
        this.log(on ? 'open' : 'cut',
          on ? `Άνοιξαν ${changed.length} συσκευές` : `Έκλεισαν ${changed.length} συσκευές${minutes ? ` (${minutes}λ)` : ''}`,
          on ? `Opened ${changed.length} devices` : `Closed ${changed.length} devices${minutes ? ` (${minutes}m)` : ''}`, { ids: changed });
      }
    }

    this.keep.saveNow(); this.push();
    if (later.size) this.hold().catch(() => {});
    if (on && totalWork) setTimeout(() => { this.#openTvs(); }, 9000).unref?.();
    if (missed.length) throw Object.assign(fault('notall'), { missed });
    return { ok: true, ids: changed, actionId: stamped.actionId, revs: stamped.revs };
  }

  // Keeps closed what was closed: follows a device to the other network, survives a router reset, and finishes what could not be done at once.
  hold() {
    if (this.holding || this.inFlightNet || !this.anyReady) return this.holding || Promise.resolve();
    return this.holding = this.#holdNow().finally(() => { this.holding = null; });
  }
  // One of the two routers cannot be asked at this moment, also when the computer sits on the other Wi-Fi and does not see the Deco at all.
  get #waiting() { return (this.router.found && !this.router.ready) || (!!(this.mesh.found || this.keep.d.meshHost) && !this.mesh.ready); }
  async #holdNow() {
    const { held, release } = this.keep.d, now = Date.now(), mainSub = subnet3(this.router.host);
    const sides = [
      { tag: 'main', box: this.box, ready: this.router.ready && this.canBlock !== false && this.askedBlocked, live: this.live, get: () => this.blocked, set: s => { this.turn++; this.blocked = s; this.askedBlocked = Date.now(); }, most: this.box?.constructor.oneByOne ? 3 : 99 },
      { tag: 'mesh', box: this.meshBox, ready: this.mesh.ready && this.meshCanBlock !== false && this.meshAskedBlocked, live: this.meshLive, get: () => this.meshBlocked, set: s => { this.turn++; this.meshBlocked = s; this.meshAskedBlocked = Date.now(); }, most: 99 },
    ].filter(x => x.box && x.ready);
    let more = false;
    for (const side of sides) {
      const name = m => this.#labelOf(m)[1] || 'device', item = m => ({ mac: m, name: name(m), type: this.keep.d.devices[m]?.rt });
      const free = Object.keys(release).filter(m => !held[m] && side.get().has(m));
      const want = Object.keys(held).filter(m => {
        if (this.#fixed(m)) { delete held[m]; return false; }
        if (side.get().has(m)) { this.confirmed.add(side.tag + m); this.holdTries.delete(side.tag + m); return false; }
        const t = this.holdTries.get(side.tag + m); if (t && t.next > now) return false;
        const tg = this.#targetsFor(m, false);
        return side.live.has(m) || (side.tag === 'main' ? tg.primary && !(this.router.doubleNat && this.#onMeshSide(m) && mainSub && this.keep.d.devices[m]?.via !== 'both') : tg.mesh);
      }).sort((a, b) => side.live.has(b) - side.live.has(a));
      if (want.length > side.most) more = true;
      try {
        if (free.length) { const r = await side.box.setBlocked(free.slice(0, side.most).map(item), false); side.set(r.blocked); }
        const batch = want.slice(0, side.most).filter(m => held[m]);
        if (!batch.length) continue;
        const r = await side.box.setBlocked(batch.map(item), true); side.set(r.blocked);
        for (const m of batch) {
          const key = side.tag + m;
          if (r.missed.includes(m)) { const n = (this.holdTries.get(key)?.n || 0) + 1; this.holdTries.set(key, { n, next: Date.now() + Math.min(3600000, 20000 * 3 ** n) }); continue; }
          if (this.confirmed.has(key)) { const l = this.#labelOf(m); this.log('cut', `${l[0]}: είχε ανοίξει από αλλού και ξανάκλεισε`, `${l[1]}: had been opened elsewhere and was closed again`, { ids: [m] }); }
          this.confirmed.add(key);
        }
        this.keep.save(); this.push();
      } catch (e) {
        for (const m of want.slice(0, side.most)) { const key = side.tag + m, n = (this.holdTries.get(key)?.n || 0) + 1; this.holdTries.set(key, { n, next: Date.now() + Math.min(3600000, 20000 * 3 ** n) }); }
      }
    }
    for (const m of Object.keys(release)) if ((!this.#waiting && !this.#isBlockedAnywhere(m)) || (release[m] > 1 && now - release[m] > MONTH)) delete release[m];
    if (more && !this.stopped) setTimeout(() => this.hold().catch(() => {}), 400).unref?.();
  }

  async close(ids, minutes = 0, opts = {}) {
    const list = ids.map(mac).filter(m => !this.#fixed(m) && (opts.force || ids.length === 1 || !this.keep.d.devices[m]?.protected));
    await Promise.all(list.filter(m => this.keep.d.tv[m]).map(m => this.power(m, false).catch(() => {})));
    return this.net(list, false, minutes, opts);
  }

  extendTimer(ids, addMinutes) {
    const list = [...new Set(ids.map(mac))], changed = [];
    const delta = Number(addMinutes) || 0;
    for (const m of list) {
      const e = this.keep.d.ends[m]; if (e && !this.isCut(m)) { if (delta) { const at = Math.max(Date.now(), this.later.at(m)) + delta * 60000; delete e.pid; e.at = at; } else delete this.keep.d.ends[m]; changed.push(m); continue; }
      if (!this.#isBlockedAnywhere(m) && !this.keep.d.held[m]) continue;
      if (delta === 0) delete this.keep.d.until[m];
      else {
        const base = Math.max(Date.now(), this.keep.d.until[m] || Date.now());
        this.keep.d.until[m] = base + delta * 60000;
      }
      changed.push(m);
    }
    const stamped = changed.length ? this.stamp(changed) : { actionId: '', revs: {} };
    this.keep.saveNow(); this.push();
    return { ok: true, ids: changed, actionId: stamped.actionId, revs: stamped.revs };
  }

  // Puts untouched devices back as they were before the action; devices changed by a newer decision are skipped.
  restore(list, opts = {}) { const mine = this.line.then(() => this.#restore(list, opts)); this.line = mine.catch(() => {}); return mine; }
  async #restore(list, { actionId: topActId = '' } = {}) {
    const now = Date.now();
    const raw = (Array.isArray(list) ? list : []).slice(0, 300).map(x => ({
      id: mac(x?.id), blocked: !!x?.blocked, until: Number(x?.until) || 0,
      sched: String(x?.schedBy || '').slice(0, 64),
      end: x?.end && Number(x.end.at) > now ? { at: Number(x.end.at), free: !!x.end.free, minutes: Number(x.end.minutes) || 0, ...(Number(x.end.until) ? { until: Number(x.end.until) } : {}), ...(x.end.sched ? { sched: true } : {}) } : null,
      expAct: String(x?.expectedActionId || x?.afterActionId || topActId || ''),
      expRev: x?.expectedRev != null ? Number(x.expectedRev) : x?.afterRev != null ? Number(x.afterRev) : null,
      preRev: x?.rev != null ? Number(x.rev) : null,
    })).filter(x => this.keep.d.devices[x.id]);
    const l = [], skipped = [];
    for (const x of raw) {
      const k = this.keep.d.devices[x.id], curRev = Number(k?.rev) || 0, prevRev = Number(k?.prevRev) || 0, curAct = k?.actId || '';
      if (x.expAct || x.expRev !== null) {
        const actOk = !x.expAct || curAct === x.expAct;
        const revOk = x.expRev === null || curRev === x.expRev;
        if (!actOk || !revOk) { skipped.push(x.id); continue; }
      } else if (x.preRev !== null && curRev !== x.preRev && prevRev !== x.preRev) {
        skipped.push(x.id); continue;
      }
      l.push(x);
    }
    if (!l.length) return { ok: true, restored: [], skipped, actionId: '', revs: {} };
    const undoActId = 'act-' + crypto.randomBytes(6).toString('hex');
    const over = x => x.blocked && x.until && x.until <= now, open = l.filter(x => (!x.blocked || over(x)) && (this.isCut(x.id) || this.keep.d.held[x.id])).map(x => x.id), shut = l.filter(x => x.blocked && !over(x));
    let bad = null; const tryNet = async (...a) => { try { await this.#net(...a); } catch (e) { bad ||= e; } };
    if (open.length) await tryNet(open, true, 0, { force: true, source: 'undo', actionId: undoActId, skipStamp: true });
    if (shut.length) await tryNet(shut.map(x => x.id), false, 0, { force: true, source: 'undo', actionId: undoActId, skipStamp: true });
    for (const x of shut) if (this.isCut(x.id)) { if (x.until) this.keep.d.until[x.id] = x.until; else delete this.keep.d.until[x.id]; if (x.sched) this.keep.d.schedCut[x.id] = x.sched; else delete this.keep.d.schedCut[x.id]; }
    // What was open in spite of a schedule stays open in spite of it.
    const duties = this.#duties(this.getNow()); for (const x of l) if (!x.blocked && !x.end?.free && open.includes(x.id) && !this.family.passes(x.id)) for (const { sch, wk } of duties) this.overrides.set(`${sch.id}:${x.id}`, wk);
    for (const x of l) { if (!x.end) delete this.keep.d.ends[x.id]; else if (!this.keep.d.ends[x.id]?.pid) this.keep.d.ends[x.id] = x.end; for (const key of [...this.overrides.keys()]) if (key.endsWith(':' + x.id) && (x.sched || x.end?.free)) this.overrides.delete(key); }
    const restored = l.map(x => x.id), stamped = this.stamp(restored, undoActId);
    this.keep.d.over = Object.fromEntries(this.overrides); this.activeScene = null; this.keep.saveNow(); this.push(); this.runSchedules().catch(() => {});
    if (bad) throw bad;
    return { ok: true, restored, skipped, actionId: stamped.actionId, revs: stamped.revs };
  }
  // The last days of one device: what happened to it and how much it was used.
  story(m) {
    m = mac(m); const d = this.keep.d, out = [];
    for (let i = 6; i >= 0; i--) { const t = new Date(this.getNow()); t.setHours(12); t.setDate(t.getDate() - i); const k = day(t); out.push({ day: k, w: t.getDay(), kb: Math.round(d.usage[k]?.[m] || 0), min: Math.round((d.time[k]?.d?.[m] || 0) / 60) }); }
    return { id: m, first: d.devices[m]?.first || 0, days: out, events: d.log.filter(e => e.ids?.includes(m)).slice(0, 8) };
  }

  /* ---- target resolution (for scenes, schedules, people) ---- */
  resolveTarget(target = {}, { includeProtected = false, excludeId = null, includeOffline = false, recent = false, from = null } = {}) {
    const all = (from || this.#all()).filter(d => d.kind !== 'router' && !d.fixed && !d.behind);
    const pool = includeOffline ? all : all.filter(d => d.online || d.blocked || (recent && Date.now() - d.seen < RECENT));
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
  #scenePlan(sc, askerId) {
    const on = sc.mode === 'open', all = this.#all();
    const ids = this.resolveTarget(sc.target, { includeProtected: on, excludeId: on ? null : askerId, includeOffline: on, recent: !on, from: all });
    if (on && sc.target?.all) for (const m of [...this.blocked, ...this.meshBlocked]) if (!ids.includes(m) && !this.#fixed(m)) ids.push(m);
    const candidates = new Set([...this.resolveTarget(sc.target, { includeProtected: true, includeOffline: true, from: all }), ...ids]);
    const byId = new Map(all.map(d => [d.id,d]));
    const rows = [...candidates].map(id => {
      const d = byId.get(id) || {};
      return { id, name: d.name, cut: this.isCut(id), canOpen: this.#isBlockedAnywhere(id) || this.keep.d.held[id],
        until: this.keep.d.until[id], schedBy: this.keep.d.schedCut[id], guard: this.keep.d.devices[id]?.guardBlocked,
        protected: d.protected, selfExcluded: id === askerId, pairedTv: d.power?.paired };
    });
    return planScene(sc,rows,ids,Date.now(),this.getNow());
  }

  previewScene(sceneId, { askerId = null } = {}) {
    const sc = this.keep.d.scenes.find(s => s.id === sceneId);
    if (!sc) throw fault('notfound');
    const fresh = st => { const at = st === this.router ? this.last : this.meshLast; return st.ready && !st.error && !st.missed && !!at && Date.now() - at <= 120000; };
    if (!this.me || !this.anyReady || [this.router,this.mesh].some(st => st.found && !fresh(st))) return { known:false, at:Date.now() };
    return { known:true, at:Date.now(), ...this.#scenePlan(sc,askerId) };
  }

  async runScene(sceneId, { askerId = null } = {}) {
    const sc = this.keep.d.scenes.find(s => s.id === sceneId);
    if (!sc) throw fault('notfound');
    if (!this.anyReady) throw fault(this.router.error === 'nonet' ? 'nonet' : 'password');
    const { on, minutes, targets: filtered, newly, already, kept } = this.#scenePlan(sc,askerId);
    if (!filtered.length) {
      this.activeScene = sc.id; this.push();
      return { ids: [], count: 0, newlyClosed: 0, alreadyClosed: already, keptLonger: kept, already: true };
    }
    const label = Array.isArray(sc.name) ? sc.name[0] : sc.name;
    const actionId = 'act-' + crypto.randomBytes(6).toString('hex');
    const res = (!on && sc.shutTvs) ? await this.close(filtered, minutes, { source: 'scene', label, skipLog: true, actionId }) : await this.net(filtered, on, minutes, { source: 'scene', label, skipLog: true, actionId });
    this.activeScene = sc.id;
    const sn = Array.isArray(sc.name) ? sc.name : [sc.name, sc.name];
    const logEl = !on && already && newly
      ? `Σενάριο «${sn[0]}» (${newly} νέες, ${already} ήδη σε παύση)`
      : `Σενάριο «${sn[0]}» (${filtered.length} συσκευές)`;
    const logEn = !on && already && newly
      ? `Scene “${sn[1]}” (${newly} new, ${already} already paused)`
      : `Scene “${sn[1]}” (${filtered.length} devices)`;
    this.log('scene', logEl, logEn, { ids: filtered, sceneId: sc.id });
    this.push();
    return { ids: filtered, count: filtered.length, newlyClosed: on ? 0 : newly, alreadyClosed: already, keptLonger: kept, on, minutes, actionId: res.actionId, revs: res.revs };
  }

  saveScene(data) {
    if (!data || typeof data !== 'object') throw fault('invalid');
    const id = data.id ? String(data.id).slice(0, 32) : 'sc-' + crypto.randomBytes(4).toString('hex');
    const rawName = Array.isArray(data.name) ? data.name : [String(data.name || '').trim(), String(data.name || '').trim()];
    if (!rawName[0]) throw fault('invalid');
    const sc = {
      id, builtin: !!data.builtin,
      name: [rawName[0].slice(0, 36), (rawName[1] || rawName[0]).slice(0, 36)],
      desc: data.desc ? (Array.isArray(data.desc) ? data.desc.slice(0, 2).map(x => String(x).slice(0, 80)) : [String(data.desc).slice(0, 80), String(data.desc).slice(0, 80)]) : undefined,
      icon: String(data.icon || 'zap').slice(0, 20), color: String(data.color || 'brick').slice(0, 16),
      mode: data.mode === 'open' ? 'open' : 'cut', target: data.target && typeof data.target === 'object' ? data.target : { all: true },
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
    const i = this.keep.d.people.findIndex(x => x.id === id), old = this.keep.d.people[i] || {};
    const p = { id, name, color: String(data.color || old.color || 'gold').slice(0, 16), icon: String(data.icon || old.icon || 'user').slice(0, 16), kid: typeof data.kid === 'boolean' ? data.kid : !!old.kid, limit: data.limit !== undefined ? cleanLimit(data.limit) : old.limit };
    if (i >= 0) this.keep.d.people[i] = p; else this.keep.d.people.push(p);
    if (Array.isArray(data.deviceIds)) {
      const want = new Set(data.deviceIds.map(mac));
      for (const [m, k] of Object.entries(this.keep.d.devices)) {
        if (want.has(m)) k.owner = id;
        else if (k.owner === id) delete k.owner;
      }
    }
    this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {});
    return p;
  }

  deletePerson(id) {
    this.keep.d.people = this.keep.d.people.filter(p => p.id !== id);
    for (const k of Object.values(this.keep.d.devices)) if (k.owner === id) delete k.owner;
    for (const s of [...this.keep.d.scenes, ...this.keep.d.schedules]) if (Array.isArray(s.target?.people)) s.target = { ...s.target, people: s.target.people.filter(x => x !== id) };
    this.family.forget(id);
    this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {});
    return true;
  }

  /* ---- the rooms of this home ---- */
  saveRooms(list) {
    const rooms = cleanRooms(list); if (!rooms) throw fault('invalid');
    // A button or a schedule for a room that is gone forgets that room, so it never reaches into another one.
    const gone = this.keep.d.rooms.filter(r => !rooms.some(x => x.id === r.id)).map(r => r.id);
    if (gone.length) for (const s of [...this.keep.d.scenes, ...this.keep.d.schedules]) if (Array.isArray(s.target?.rooms)) s.target = { ...s.target, rooms: s.target.rooms.filter(id => !gone.includes(id)) };
    this.keep.d.rooms = rooms; this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {});
    return rooms;
  }

  /* ---- restarting a router ---- */
  async restartRouter(target = 'primary') {
    const mesh = target === 'mesh', box = mesh ? this.meshBox : this.box, st = mesh ? this.mesh : this.router;
    if (!box || !st.ready) throw fault('router');
    if (typeof box.reboot !== 'function' || !box.restart) throw fault('unsupported');
    await box.reboot();
    this.log('mesh', `Επανεκκίνηση: ${st.name}`, `Restarted: ${st.name}`); this.push();
    return true;
  }

  /* ---- recurring schedules ---- */
  saveSchedule(data) {
    const name = String(data?.name || '').trim().slice(0, 40);
    const start = parseHHMM(data?.start), end = parseHHMM(data?.end);
    if (!name || start == null || end == null || start === end) throw fault('invalid');
    if (data.days != null && (!Array.isArray(data.days) || !data.days.length ||
        data.days.some(d => !Number.isInteger(d) || d < 0 || d > 6))) throw fault('invalid');
    const id = data.id ? String(data.id).slice(0, 32) : 'sch-' + crypto.randomBytes(4).toString('hex');
    const days = [...new Set(data.days || [0, 1, 2, 3, 4, 5, 6])];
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
    delete this.keep.d.tonight[id]; this.keep.saveNow(); this.push();
    this.runSchedules().catch(() => {}); // what it had closed opens
    return true;
  }

  // Only for the next time: half an hour later, or not at all. The week stays as it is.
  async tonight(id, { more = 0, skip = false, clear = false } = {}) {
    const s = this.keep.d.schedules.find(x => x.id === id); if (!s) throw fault('notfound');
    const now = this.getNow(), ex = this.keep.d.tonight[id], n = scheduleNext(s, now, ex); if (!n) throw fault('invalid');
    if (clear) delete this.keep.d.tonight[id];
    else {
      const add = Math.max(0, Math.min(600, Math.round(Number(more) || 0))); if (!skip && !add) throw fault('invalid');
      const start = Math.max(now.getTime(), n.skip ? n.first : n.start) + add * 60000, out = skip || start >= n.end;
      this.keep.d.tonight[id] = out ? { day: n.day, shift: 0, skip: true } : { day: n.day, shift: Math.round((start - n.first) / 60000), skip: false };
    }
    const x = this.keep.d.tonight[id], at = x && !x.skip ? new Date(n.first + x.shift * 60000).toTimeString().slice(0, 5) : '';
    this.log('schedule', `Πρόγραμμα «${s.name}»: ${!x ? 'ισχύει πάλι όπως πάντα' : x.skip ? 'δεν ισχύει αυτή τη φορά' : `αυτή τη φορά αρχίζει στις ${at}`}`, `Schedule “${s.name}”: ${!x ? 'back to normal' : x.skip ? 'skipped this once' : `starts at ${at} this once`}`);
    this.keep.saveNow(); this.push(); await this.runSchedules(); this.push(); return scheduleNext(s, this.getNow(), this.keep.d.tonight[id]);
  }

  // Everything that says "closed now" by itself: the weekly schedules and the people whose time for today is over.
  #duties(now) {
    const out = [];
    for (const sch of this.keep.d.schedules) { const wk = scheduleWindowKey(sch, now, this.keep.d.tonight[sch.id]); if (wk) out.push({ sch, wk }); }
    return [...out, ...this.family.due()];
  }
  sleeping(pid) { const now = this.getNow(); return this.keep.d.schedules.some(s => scheduleWindowKey(s, now, this.keep.d.tonight[s.id]) && this.resolveTarget(s.target, { includeOffline: true }).some(m => this.keep.d.devices[m]?.owner === pid)); }
  // When the next schedule of today closes this person's devices.
  bedtime(pid) {
    const now = this.getNow(), today = day(now);
    return this.keep.d.schedules.map(s => ({ s, n: scheduleNext(s, now, this.keep.d.tonight[s.id]) })).filter(({ s, n }) => n && !n.skip && !n.active && n.day === today && this.resolveTarget(s.target, { includeOffline: true }).some(m => this.keep.d.devices[m]?.owner === pid)).map(({ n }) => n.start).sort((a, b) => a - b).map(t => new Date(t).toTimeString().slice(0, 5))[0] || '';
  }

  #should(now = this.getNow()) {
    const should = new Map(), duties = this.#duties(now), from = duties.length ? this.#all() : null;
    for (const { sch, wk } of duties) {
      for (const m of this.resolveTarget(sch.target, { includeProtected: false, includeOffline: true, from })) {
        if (sch.limit && this.keep.d.devices[m]?.uncounted) continue;
        if (should.has(m) || this.overrides.get(`${sch.id}:${m}`) === wk || this.family.passes(m)) continue;
        should.set(m, sch);
      }
    }
    return should;
  }

  async runSchedules() {
    if (!this.anyReady) return;
    if (this.busySchedules) { this.againSchedules = true; return this.busySchedules; }
    return this.busySchedules = this.#runSchedules().finally(() => { this.busySchedules = null; if (this.againSchedules) { this.againSchedules = false; return this.runSchedules(); } });
  }
  async #runSchedules() {
    const should = this.#should(this.getNow()), cut = this.keep.d.schedCut;
    this.auto = should;

    const todo = [...should].filter(([m]) => !this.isCut(m) && this.#mayTry('sched' + m));
    for (const tv of [true, false]) {
      const ids = todo.filter(([, sch]) => !!sch.shutTvs === tv).map(([m]) => m); if (!ids.length) continue;
      try { await (tv ? this.close(ids, 0, { source: 'schedule', skipLog: true, force: true }) : this.net(ids, false, 0, { source: 'schedule', skipLog: true, force: true })); } catch {}
      // One device that refused must not make us forget why the others are closed.
      const done = ids.filter(m => this.isCut(m)); for (const m of done) { cut[m] = should.get(m).id; this.holdTries.delete('sched' + m); } for (const m of ids) if (!this.isCut(m)) this.#tryLater('sched' + m, 300000);
      for (const sch of new Set(done.map(m => should.get(m)))) {
        const mine = done.filter(m => should.get(m) === sch), n = mine.length;
        if (sch.limit) {
          this.log('time', `${sch.name}: τελείωσε ο χρόνος για σήμερα`, `${sch.name}: time is up for today`, { ids: mine });
          this.notify('limit', [`${sch.name}: τελείωσε ο χρόνος για σήμερα`, `${sch.name}: time is up for today`], [n === 1 ? 'Έκλεισε 1 συσκευή.' : `Έκλεισαν ${n} συσκευές.`, n === 1 ? '1 device closed.' : `${n} devices closed.`], ['Τελείωσε ο χρόνος ενός παιδιού για σήμερα.', 'A child’s time is up for today.']);
        } else this.log('schedule', n === 1 ? `Πρόγραμμα «${sch.name}»: έκλεισε 1 συσκευή` : `Πρόγραμμα «${sch.name}»: έκλεισαν ${n} συσκευές`, n === 1 ? `Schedule “${sch.name}”: closed 1 device` : `Schedule “${sch.name}”: closed ${n} devices`, { ids: mine });
      }
    }

    const toOpen = [];
    for (const m of Object.keys(cut)) {
      const why = should.get(m); if (why) { cut[m] = why.id; continue; }
      if ((this.#isBlockedAnywhere(m) || this.keep.d.held[m]) && !this.keep.d.until[m]) { if (this.#mayTry('sched' + m)) toOpen.push(m); } else delete cut[m];
    }
    if (toOpen.length) {
      const time = toOpen.every(m => String(cut[m]).startsWith('limit:'));
      try { await this.net(toOpen, true, 0, { source: 'schedule', skipLog: true }); } catch {}
      const done = toOpen.filter(m => !this.isCut(m)); for (const m of done) delete cut[m]; for (const m of toOpen) if (this.isCut(m)) this.#tryLater('sched' + m, 300000);
      const n = done.length; if (n) this.log(time ? 'time' : 'schedule', `${time ? 'Νέος χρόνος' : 'Τέλος προγράμματος'}: ${n === 1 ? 'άνοιξε 1 συσκευή' : `άνοιξαν ${n} συσκευές`}`, `${time ? 'New time' : 'Schedule ended'}: opened ${n === 1 ? '1 device' : `${n} devices`}`, { ids: done });
    }
    this.keep.save();
  }

  peek(name) { if (!this.box?.peek) throw fault('unsupported'); return this.box.peek(String(name)); }
  // One beat of the house clock.
  async tick() { await this.#timers(); await this.later.run(); await this.runSchedules(); this.family.remind(); }
  async #timers() {
    if (!this.anyReady || this.busyTimers) return;
    let due = Object.entries(this.keep.d.until).filter(([, t]) => t <= Date.now()).map(([m]) => m);
    if (!due.length) return;
    // The timer is over but a schedule or the daily time says closed right now: hand over quietly, without opening for a moment.
    const active = this.#should(this.getNow()), handed = [];
    for (const m of due) if (active.has(m)) { delete this.keep.d.until[m]; this.keep.d.schedCut[m] = active.get(m).id; handed.push(m); }
    if (handed.length) { this.stamp(handed); this.auto = active; this.keep.save(); this.push(); }
    due = due.filter(m => !active.has(m) && this.#mayTry('timer' + m));
    if (!due.length) return;
    this.busyTimers = true;
    try {
      const nat = this.#detectNatMesh();
      const meshGw = nat?.mac && due.includes(nat.mac) ? nat.mac : null;
      const regular = due.filter(m => m !== meshGw);
      if (meshGw) await this.cutMeshGateway(true).catch(() => {});
      if (regular.length) await this.net(regular, true, 0, { source: 'timer' });
    } catch {} finally { this.busyTimers = false; }
    for (const m of due) if (this.keep.d.until[m]) this.#tryLater('timer' + m, 300000);
  }

  /* ---- device editing, hygiene & prefs ---- */
  edit(m, { name, kind, room, owner, protected: prot, note, sorted, uncounted }) {
    m = mac(m); const k = this.keep.dev(m); let resched = false;
    if (name !== undefined) k.name = String(name).trim().slice(0, 40) || undefined;
    if (kind && kind !== k.kind) { k.kind = String(kind).slice(0, 12); resched = true; }
    if (room && room !== k.room) { k.room = String(room).slice(0, 12); resched = true; }
    if (owner !== undefined) { const v = String(owner).trim().slice(0, 32) || undefined; if (v !== k.owner) { k.owner = v; resched = true; } }
    if (typeof prot === 'boolean' && prot !== !!k.protected) { k.protected = prot; resched = true; }
    if (typeof sorted === 'boolean') k.sorted = sorted || undefined;
    if (typeof uncounted === 'boolean') { k.uncounted = uncounted || undefined; resched = true; }
    if (note !== undefined) k.note = String(note).trim().slice(0, 120) || undefined;
    delete k.newFlag; delete k.guardBlocked;
    this.keep.save(); this.push();
    if (resched) this.runSchedules().catch(() => {});
    return true;
  }

  forgetDevice(m) {
    m = mac(m);
    if (this.live.has(m) || this.meshLive.has(m) || this.#isBlockedAnywhere(m) || this.#fixed(m)) throw fault('cannot');
    delete this.keep.d.devices[m]; delete this.keep.d.until[m]; delete this.keep.d.tv[m]; delete this.keep.d.schedCut[m]; delete this.keep.d.held[m]; delete this.keep.d.release[m]; delete this.keep.d.ends[m];
    this.hints.delete(m); this.unitList = null;
    this.keep.saveNow(); this.push();
    return true;
  }

  async ackNew(m, allow = false) {
    if (m === '*') {
      for (const k of Object.values(this.keep.d.devices)) { delete k.newFlag; delete k.guardBlocked; }
    } else {
      m = mac(m);
      const k = this.keep.d.devices[m];
      if (k) { delete k.newFlag; delete k.guardBlocked; }
      if (allow && this.#isBlockedAnywhere(m)) await this.net([m], true, 0, { force: true });
    }
    this.keep.save(); this.push();
    return true;
  }

  async setPrefs(p = {}) {
    let reconnect = false;
    if (['auto', 'day', 'night'].includes(p.theme)) this.keep.d.prefs.theme = p.theme;
    if (typeof p.alertNewDevices === 'boolean') this.keep.d.prefs.alertNewDevices = p.alertNewDevices;
    if (typeof p.weekly === 'boolean') this.keep.d.prefs.weekly = p.weekly;
    if (typeof p.guardNewDevices === 'boolean') {
      this.keep.d.prefs.guardNewDevices = p.guardNewDevices;
      this.log('guard', p.guardNewDevices ? 'Οι άγνωστες συσκευές κλειδώνουν πλέον έξω' : 'Οι άγνωστες συσκευές μπαίνουν ελεύθερα',
        p.guardNewDevices ? 'Unknown devices are now locked out' : 'Unknown devices may join freely');
    }
    if (typeof p.manualRouter === 'string') {
      const clean = p.manualRouter.trim().slice(0, 40);
      if (clean !== (this.keep.d.prefs.manualRouter || '')) { this.keep.d.prefs.manualRouter = clean; reconnect = true; }
    }
    if (typeof p.manualMesh === 'string') {
      const clean = p.manualMesh.trim().slice(0, 40);
      if (clean !== (this.keep.d.prefs.manualMesh || '')) { this.keep.d.prefs.manualMesh = clean; reconnect = true; }
    }
    for (const k of ['pcNotes', 'guideDone', 'updates']) if (typeof p[k] === 'boolean') this.keep.d.prefs[k] = p[k];
    if (['el', 'en'].includes(p.lang)) this.keep.d.prefs.lang = p.lang;
    this.keep.saveNow();
    if (reconnect && this.me) await this.#connect();
    else this.push();
    return true;
  }

  /* ---- unified view combining Primary + Mesh routers ---- */
  #all() {
    const now = Date.now(), out = [], use = this.keep.d.usage[day(this.getNow())] || {};
    // The Deco has a main point of its own, but the main router of the house is the one the line comes into.
    const under = this.meshNodes.map(n => ({ ...n, main: n.main && !this.router.found, spot: true }));
    const allNodes = new Map([...this.nodes, ...under].map(n => [n.mac, n]));
    const allMacs = new Set([
      ...Object.keys(this.keep.d.devices),
      ...this.live.keys(), ...this.blocked,
      ...this.meshLive.keys(), ...this.meshBlocked,
      ...allNodes.keys(),
    ]);
    const natMesh = this.#detectNatMesh(), blind = this.#blindHere(), mySub = subnet3(this.me?.ip), mainSub = subnet3(this.router.host);
    const validRates = c => c && c.rates !== false && [c.down, c.up].every(n => Number.isFinite(n) && n >= 0);

    for (const m of allMacs) {
      const k = this.keep.d.devices[m] || {};
      const lp = this.live.get(m), lm = this.meshLive.get(m), l = lm || lp;
      const onP = !!lp || this.blocked.has(m);
      const onM = !!lm || this.meshBlocked.has(m);
      const node = allNodes.get(m)
        || (this.router.found && k.ip && k.ip === this.router.host && { main: true, name: this.router.name })
        || (k.ip && k.ip === this.me?.router && { main: !this.router.doubleNat, name: this.router.doubleNat ? this.router.between : this.router.name })
        || ((this.#deco(m) || this.#unit(m)) && { main: false, name: this.#deco(m) ? this.#decoName(m) : '' });
      const h = this.hints.get(m);
      const blP = this.blocked.has(m), blM = this.meshBlocked.has(m), blocked = this.isCut(m, natMesh);
      if (!l && !blocked && !node && !k.name && !k.owner && !k.protected && now - (k.seen || 0) > MONTH) continue;

      const hints = learn(k.hints, h);
      const d = describe({ mac: m, routerName: node?.name || k.rn, routerType: k.rt, maker: this.maker(m), hints, self: m === this.me?.mac, node: !!node, main: node?.main });
      if (node?.spot && node.name && !k.name) d.name = /deco/i.test(node.name) ? [node.name, node.name] : [`Deco · ${node.name}`, `Deco · ${node.name}`];
      const here = node?.spot ? node.online !== false : !blocked && (!!l || (!!node && (node.main !== false || now - (k.seen || 0) < 864e5)) || m === this.me?.mac || (blind && !!k.ip && subnet3(k.ip) === mySub && now - (k.seen || 0) < 240000));
      const fixed = this.#fixed(m, allNodes);
      const behind = !fixed && this.#isBehindUnreachableMesh(m, natMesh);
      const via = onP && onM ? 'both' : onM ? 'mesh' : onP ? 'main' : (k.via || '');
      const dropMode = !blocked ? '' : (blP && blM ? 'dual' : blM ? 'mesh' : 'main');
      // Keep both directions from the same live reading. Zero is a valid rate.
      // Speedport-only clients in a mixed home never inherit the Deco's capability.
      const source = validRates(lm) && this.mesh.ready && !this.mesh.missed && !this.mesh.error ? lm
        : validRates(lp) && this.router.ready && !this.router.missed && !this.router.error && this.router.flow ? lp : null;
      const measured = !!(source && here && !blocked && !node && !behind);
      const meshNodeName = (lm?.nodeMac || k.nodeMac) ? (allNodes.get(lm?.nodeMac || k.nodeMac)?.name || '') : '';

      out.push({
        id: m, kind: k.kind || d.kind, name: k.name ? [k.name, k.name] : d.name, given: !!k.name,
        maker: d.maker, model: d.model, said: node ? '' : d.said, room: placeOf(k.room || d.room, this.keep.d.rooms),
        owner: k.owner || '', uncounted: !!k.uncounted, sorted: !!k.sorted, protected: !!k.protected, note: k.note || '',
        isNew: !!(k.newFlag && !fixed && (this.keep.d.prefs.alertNewDevices || k.guardBlocked)),
        guardBlocked: !!(k.guardBlocked && blocked),
        guess: d.guess && !k.name && !k.kind, online: here, seen: k.seen || 0, blocked,
        dropMode, via, meshNode: meshNodeName, held: !!(blocked && this.keep.d.held[m]), cutAt: blocked ? Number(this.keep.d.held[m]) || 0 : 0, end: blocked ? null : this.later.view(m),
        // The Deco shows up twice, once on each network. The picture needs it once.
        twin: !!(this.router.doubleNat && this.mesh.found && this.#deco(m) && k.ip && subnet3(k.ip) === mainSub && k.ip !== this.router.host),
        meshGateway: !!(natMesh && natMesh.mac === m),
        until: blocked ? this.keep.d.until[m] || 0 : 0, schedBy: blocked ? this.keep.d.schedCut[m] || '' : '',
        rev: Number(k.rev) || 0, actionId: k.actId || '',
        measured, down: measured ? source.down : 0, up: measured ? source.up : 0,
        today: use[m] || 0, ip: k.ip || '',
        wired: !!(l?.wired || k.band === 'wired'), band: lm?.band || lp?.band || k.band || '',
        power: this.#power(m), fixed, behind, self: m === this.me?.mac, main: !!node?.main,
      });
    }

    if (this.router.doubleNat && this.router.found && !out.some(d => d.ip === this.router.host && d.kind === 'router')) {
      out.push({ id: 'central', kind: 'router', name: [`Κεντρικό router · ${this.router.name}`, `Main router · ${this.router.name}`], given: true, maker: '', model: '', said: '', room: 'hall', owner: '', protected: false, note: '', isNew: false, guardBlocked: false, guess: false, online: true, seen: now, blocked: false, dropMode: '', via: 'main', meshNode: '', meshGateway: false, until: 0, schedBy: '', down: 0, up: 0, today: 0, ip: this.router.host, wired: true, band: 'wired', power: null, fixed: true, behind: false, self: false, still: true, main: true });
    }

    const seen = new Map(), since = id => this.keep.d.devices[id]?.first || Infinity;
    for (const d of out.sort((a, b) => (since(a.id) === since(b.id) ? 0 : since(a.id) - since(b.id)) || (a.id < b.id ? -1 : 1))) {
      const key = d.name[0], n = (seen.get(key) || 0) + 1; seen.set(key, n);
      if (n > 1) d.name = d.name.map(x => `${x} ${n}`);
    }
    return out;
  }

  #decoModel(m) { return this.hints.get(m)?.upnp?.model || this.keep.d.devices[m]?.hints?.upnp?.model || ''; }
  #decoName(m) {
    const model = this.#decoModel(m) || Object.keys(this.keep.d.devices).filter(x => this.#deco(x)).map(x => this.#decoModel(x)).find(Boolean) || '';
    // Some of them call themselves only "TP-LINK router": that is no model.
    return 'TP-Link Deco' + (/^[a-z]{1,3}\d/i.test(model) ? ' ' + model : '');
  }
  #meshName() {
    if (!this.mesh.found || /Deco \S/.test(this.mesh.name)) return this.mesh.name;
    const m = Object.entries(this.keep.d.devices).find(([, k]) => k.ip === this.mesh.host)?.[0];
    return m ? this.#decoName(m) : this.mesh.name;
  }

  view(askerIp) {
    const devices = this.#all(), mine = devices.find(d => d.ip && d.ip === askerIp), now = this.getNow();
    const schedules = this.keep.d.schedules.map(s => { const n = scheduleNext(s, now, this.keep.d.tonight[s.id]); return { ...s, activeNow: !!n?.active, next: n && { start: n.start, end: n.end, shift: n.shift, skip: n.skip, today: n.day === day(now) || (n.first <= now.getTime()) } }; });
    const natMesh = this.#detectNatMesh();
    const hasFlow = (this.router.ready && this.router.flow !== false) || this.mesh.ready;
    return {
      v: 2,
      router: {
        ...this.router,
        ready: this.anyReady,
        primaryReady: this.router.ready,
        flow: hasFlow,
        dualActive: !!(this.router.ready && this.mesh.ready),
        canBlock: (this.router.ready && this.canBlock !== false) || (this.mesh.ready && this.meshCanBlock !== false),
        page: this.router.host ? `https://${this.router.host}/` : null,
        nodes: [...this.nodes, ...this.meshNodes],
        canRestart: !!(this.router.ready && this.box?.restart), user: this.box?.constructor.user ?? 'admin',
      },
      mesh: {
        ...this.mesh, name: this.#meshName(),
        page: this.mesh.host ? `${this.meshBox?.plain ? 'http' : 'https'}://${this.mesh.host}/` : null,
        nodes: this.meshNodes.map(n => ({ ...n, off: this.keep.d.spots[n.mac]?.off || 0, known: !!this.keep.d.spots[n.mac]?.known })),
        natDetected: natMesh,
      },
      health: this.health,
      scanning: this.scanning, starting: !this.settled,
      progress: this.progress,
      devices,
      rooms: shown(this.keep.d.rooms),
      people: this.family.view(),
      asks: this.family.waiting(),
      wanDown: this.wanMiss > 1 ? this.wanFrom : 0,
      scenes: this.keep.d.scenes,
      activeScene: this.activeScene,
      schedules,
      log: this.keep.d.log.slice(0, 40), hint: this.anyReady ? this.habit.view(devices) : null,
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
