// An invented house, for trying the remote without a router. Two routers, a Speedport and a Deco, as in many real homes.
import { dayKey, weekday } from './days.js';
import { cleanRooms, firstRooms, placeOf, shown } from './rooms.js';
import { scheduleNext } from './when.js';
const GB = 1e6, DAY = 864e5;
const D = (id, kind, name, room, down, today, more = {}) => ({
  id, kind, name: Array.isArray(name) ? name : [name, name], room, base: down, today,
  maker: '', model: '', said: '', owner: '', protected: false, note: '', isNew: false, guardBlocked: false,
  sorted: true, guess: false, online: true, blocked: false, dropMode: '', via: 'mesh', meshNode: 'Deco Σαλόνι', meshGateway: false,
  until: 0, schedBy: '', cutAt: 0, end: null, uncounted: false, seen: Date.now(), ip: '', wired: false, band: '5g', power: null, fixed: false, behind: false, self: false, main: false, rev: 0, prevRev: 0, actionId: '', ...more,
});

const DEFAULT_SCENES = () => ([
  { id: 'open-all', builtin: true, name: ['Όλα ανοιχτά', 'All online'], desc: ['Ανοίγει ξανά όλες τις συσκευές', 'Restore internet to all devices'], icon: 'sun', color: 'sea', mode: 'open', target: { all: true }, minutes: 0, shutTvs: false },
  { id: 'study', builtin: true, name: ['Διάβασμα', 'Study time'], desc: ['Κλείνει TV, παιχνίδια & τάμπλετ για 2 ώρες', 'Pause TVs, games & tablets for 2h'], icon: 'book', color: 'gold', mode: 'cut', target: { kinds: ['tv', 'box', 'console', 'tablet'] }, minutes: 120, shutTvs: true },
  { id: 'dinner', builtin: true, name: ['Τραπέζι', 'Dinner'], desc: ['Κλείνει κινητά, TV & παιχνίδια για 1 ώρα', 'Pause phones, TVs & games for 1h'], icon: 'utensils', color: 'brick', mode: 'cut', target: { kinds: ['phone', 'tablet', 'tv', 'box', 'console'] }, minutes: 60, shutTvs: true },
  { id: 'bedtime', builtin: true, name: ['Καληνύχτα', 'Goodnight'], desc: ['Κλείνει όλα εκτός προστατευμένων ως 07:00', 'Quiet house until 07:00 (keeps protected)'], icon: 'moon', color: 'indigo', mode: 'cut', target: { all: true }, untilHour: 7, minutes: 0, shutTvs: true },
]);

const minutesUntilHour = (h, now = new Date()) => { const d = new Date(now); d.setHours(h, 0, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return Math.max(1, Math.round((d - now) / 60000)); };

export class Demo {
  constructor(onView, { clock = () => new Date(), autoTick = true, delay = 220 } = {}) {
    this.onView = onView; this.getNow = clock; this.delay = delay;
    const tv = s => ({ way: 'demo', paired: true, state: s });
    this.people = [
      { id: 'p-nikos', name: 'Νίκος', color: 'gold', icon: 'user', kid: true, limit: { on: true, week: 120, weekend: 180 } },
      { id: 'p-anna', name: 'Άννα', color: 'sea', icon: 'user', kid: false },
      { id: 'p-giorgos', name: 'Γιώργος', color: 'indigo', icon: 'user', kid: false },
    ];
    this.used = { 'p-nikos': 74, 'p-anna': 95, 'p-giorgos': 41 }; this.bonus = {}; this.baseBonus = {}; this.grants = []; this.free = {}; this.asks = []; this.off = [];
    this.past = { 'p-nikos': [142, 95, 118, 104, 120, 88, 171], 'p-anna': [140, 80, 102, 66, 91, 72, 120], 'p-giorgos': [95, 55, 31, 48, 62, 40, 71] };
    this.tasks = [{ id: 't1', pid: 'p-nikos', name: 'Τακτοποίηση δωματίου', minutes: 15, state: '' }, { id: 't2', pid: 'p-nikos', name: 'Διάβασμα βιβλίου', minutes: 30, state: '' }];
    this.trouble = typeof location !== 'undefined' && new URLSearchParams(location.search).get('trouble');
    // After a while the child asks for a little more: the visitor sees what a parent sees.
    if (typeof document !== 'undefined') setTimeout(() => { if (!this.asks.length) { this.asks.push({ id: 'a1', pid: 'p-nikos', minutes: 30, why: 'game', at: Date.now() }); this.#show(); } }, 9000);
    this.scenes = DEFAULT_SCENES(); this.rooms = firstRooms();
    this.activeScene = 'open-all';
    this.schedules = [
      { id: 'sch-kids', name: 'Ύπνος παιδιών', enabled: true, days: [0, 1, 2, 3, 4, 5, 6], start: '22:00', end: '07:00', target: { people: ['p-nikos'] }, shutTvs: true, activeNow: false },
    ];
    this.exc = {}; this.over = new Set(); this.hint = { ids: ['tv2'], days: 5, start: '23:00', end: '07:00' };
    this.prefs = { theme: 'auto', manualRouter: '', manualMesh: '', alertNewDevices: true, guardNewDevices: false };
    this.health = { at: Date.now(), routerOk: true, routerMs: 4, meshOk: true, meshMs: 2, wanOk: true, wanMs: 12 };
    this.meshNodes = [
      { mac: '84:D8:1B:00:00:01', ip: '192.168.68.1', name: 'Deco Σαλόνι', model: 'M4R', main: true, online: true },
      { mac: '6C:5A:B0:00:00:02', ip: '192.168.68.250', name: 'Deco Υπνοδωμάτιο', model: 'M4R', main: false, online: true },
    ];
    if (this.trouble) this.meshNodes.push({ mac: '6C:5A:B0:00:00:03', ip: '', name: 'Deco Παιδικό', model: 'M4R', main: false, online: false, off: Date.now() - 6e5, known: false });
    this.log = [
      { at: Date.now() - 180000, type: 'mesh', text: ['Συνδέθηκαν το Speedport Plus 2 και το TP-Link Deco M4R', 'Connected Speedport Plus 2 and TP-Link Deco M4R'] },
    ];
    this.speedTest = { stage: 'idle', history: [] };
    this.d = [
      D('r', 'router', ['Κεντρικό router · Speedport', 'Main router · Speedport'], 'hall', 0, 0, { fixed: true, main: true, via: 'main', meshNode: '', ip: '192.168.1.1', wired: true, band: 'wired', maker: 'Cosmote', model: 'Speedport Plus 2' }),
      D('deco', 'router', ['Mesh · TP-Link Deco M4R', 'Mesh · TP-Link Deco M4R'], 'living', 0, 0, { fixed: true, main: false, via: 'both', meshNode: '', ip: '192.168.68.1', wired: true, band: 'wired', maker: 'TP-Link', model: 'Deco M4R' }),
      D('tv1', 'tv', ['Τηλεόραση Samsung 55″', 'Samsung TV 55″'], 'living', 3100, 6.4 * GB, { power: tv('on'), maker: 'Samsung', model: 'UE55H6400', ip: '192.168.68.103', via: 'mesh', meshNode: 'Deco Σαλόνι', wired: true, band: 'wired' }),
      D('tv2', 'tv', ['Τηλεόραση Xiaomi', 'Xiaomi TV'], 'bedroom', 0, .7 * GB, { power: tv('off'), maker: 'Xiaomi', ip: '192.168.68.110', via: 'mesh', meshNode: 'Deco Υπνοδωμάτιο', band: '5g' }),
      D('box', 'box', 'TV Box', 'living', 2, .2 * GB, { power: tv('on'), ip: '192.168.1.217', via: 'main', meshNode: '', band: '5g' }),
      D('ps', 'console', 'PlayStation', 'kids', 1850, 9.1 * GB, { maker: 'PlayStation', owner: 'p-nikos', ip: '192.168.68.105', via: 'mesh', meshNode: 'Deco Υπνοδωμάτιο', wired: true, band: 'wired' }),
      D('tab', 'tablet', ['Τάμπλετ του Νίκου', 'Nick’s tablet'], 'kids', 420, 2.3 * GB, { maker: 'Apple', owner: 'p-nikos', ip: '192.168.68.104', via: 'both', meshNode: 'Deco Υπνοδωμάτιο', band: '5g' }),
      D('p1', 'phone', ['Κινητό της Άννας', 'Anna’s phone'], 'hall', 64, 1.1 * GB, { maker: 'Samsung', owner: 'p-anna', ip: '192.168.68.101', via: 'both', meshNode: 'Deco Σαλόνι', band: '5g' }),
      D('p2', 'phone', ['Κινητό του Γιώργου', 'George’s phone'], 'bedroom', 9, .8 * GB, { maker: 'Apple', owner: 'p-giorgos', ip: '192.168.1.68', via: 'main', meshNode: '', band: '5g' }),
      D('pc', 'computer', ['Αυτός ο υπολογιστής', 'This computer'], 'office', 190, 3.2 * GB, { self: true, fixed: true, ip: '192.168.68.100', via: 'mesh', meshNode: 'Deco Σαλόνι', wired: true, band: 'wired' }),
      D('pr', 'printer', ['Εκτυπωτής HP', 'HP printer'], 'office', 0, .01 * GB, { maker: 'HP', ip: '192.168.1.50', via: 'main', meshNode: '', band: '2.4g' }),
      D('sp', 'speaker', ['Ηχείο κουζίνας', 'Kitchen speaker'], 'kitchen', 38, .3 * GB, { maker: 'Sonos', ip: '192.168.68.108', via: 'mesh', meshNode: 'Deco Σαλόνι', band: '2.4g' }),
      D('plug', 'thing', ['Έξυπνη πρίζα', 'Smart plug'], 'kitchen', 1, .002 * GB, { maker: 'Shelly', protected: true, ip: '192.168.1.60', via: 'main', meshNode: '', band: '2.4g' }),
      D('cam', 'camera', ['Κάμερα εισόδου', 'Front door camera'], 'hall', 120, 1.6 * GB, { maker: 'Reolink', protected: true, ip: '192.168.68.109', via: 'mesh', meshNode: 'Deco Σαλόνι', band: '2.4g' }),
      D('old', 'phone', ['Κινητό φίλου', 'A friend’s phone'], 'hall', 0, 0, { online: false, seen: Date.now() - 864e5 * 2, ip: '192.168.68.120', via: 'mesh', band: '5g' }),
    ];
    this.tick();
    if (autoTick) { this.timer = setInterval(() => this.tick(), 2000); this.timer.unref?.(); }
  }
  stop() { clearInterval(this.timer); clearInterval(this.speedTimer); }
  #stamp(devices, actionId = 'act-' + Math.random().toString(36).slice(2, 10)) {
    const revs = {};
    for (const d of devices) { const prev = Number(d.rev) || 0; d.prevRev = prev; d.rev = prev + 1; d.actionId = actionId; revs[d.id] = d.rev; }
    return { actionId, revs };
  }
  #recalcBonus(pid) {
    const p = this.people.find(x => x.id === pid), l = p ? this.#limit(p) : null;
    let bonus = Number(this.baseBonus[pid]) || 0;
    if (l !== null) for (const g of this.grants) if (g.pid === pid && !g.revoked) bonus = Math.max(l + bonus, g.usedAt ?? 0) + g.minutes - l;
    this.bonus[pid] = bonus; return bonus;
  }

  // Who was out when the switch was closed is still out when it opens.
  #turn(d, on) { if (on) { d.online = d.was ?? true; } else { if (!d.blocked) d.was = d.online; d.online = false; } if (!on && !d.blocked) d.cutAt = this.getNow().getTime(); d.blocked = !on; if (on) { d.schedBy = ''; d.until = 0; } }

  // Opened by hand while a schedule says closed: it stays open until that schedule ends.
  #allow(d) { for (const s of this.schedules) { const n = this.#next(s); if (n?.active) this.over.add(n.key + s.id + d.id); } }
  #addLog(type, el, en, ids) {
    this.log.unshift({ at: this.getNow().getTime(), type, text: [el, en], ids });
    if (this.log.length > 40) this.log.length = 40;
  }

  #resolveTarget(t = {}, { includeProtected = false, includeOffline = false } = {}) {
    const pool = this.d.filter(d => d.kind !== 'router' && !d.fixed && (includeOffline || d.online || d.blocked));
    let picked = [];
    if (t.all) picked = pool;
    else {
      const s = new Set();
      if (t.kinds?.length) pool.filter(d => t.kinds.includes(d.kind)).forEach(d => s.add(d));
      if (t.rooms?.length) pool.filter(d => t.rooms.includes(placeOf(d.room, this.rooms))).forEach(d => s.add(d));
      if (t.people?.length) pool.filter(d => d.owner && t.people.includes(d.owner)).forEach(d => s.add(d));
      if (t.ids?.length) this.d.filter(d => t.ids.includes(d.id)).forEach(d => s.add(d));
      picked = [...s];
    }
    const explicit = new Set(t.ids || []);
    return picked.filter(d => includeProtected || !d.protected || explicit.has(d.id));
  }

  #set(p, w) { return p.limit.days ? p.limit.days[w] : [0, 6].includes(w) ? p.limit.weekend : p.limit.week; }
  #limit(p) { if (!p.limit?.on) return null; const m = this.#set(p, weekday(this.getNow().getTime())); return m >= 1440 ? null : m; }
  #time(p) { const limit = this.#limit(p), used = this.used[p.id] || 0, bonus = this.bonus[p.id] || 0, free = !!this.free[p.id], left = limit === null || free ? null : Math.max(0, limit + bonus - used); return { used: Math.floor(used), limit, bonus, free, left: left === null ? null : Math.ceil(left), out: left !== null && left <= 0, active: this.d.some(d => d.owner === p.id && d.online && !d.blocked && d.down > 6), pass: 0 }; }
  #week(p) { const now = this.getNow().getTime(), old = this.past[p.id] || [], days = Array.from({ length: 7 }, (_, i) => { const t = now - (6 - i) * DAY, w = weekday(t); return { day: dayKey(t), w, min: i === 6 ? Math.floor(this.used[p.id] || 0) : old[w] || 0, limit: p.limit?.on ? this.#set(p, w) : null, known: i === 6 || !!old.length }; }), sum = days.reduce((s, d) => s + d.min, 0); return { days, prev: old.length ? Math.round(sum * 1.14) : null, top: this.d.filter(d => d.owner === p.id).map((d, i) => ({ id: d.id, min: Math.round(sum * [.58, .37][i] || 0) })).filter(x => x.min).slice(0, 3) }; }

  // Schedules and timers run here with the exact same handover rules as the real controller.
  #next(s) { return scheduleNext(s, this.getNow(), this.exc[s.id]); }
  #due() {
    const due = new Map();
    for (const s of this.schedules) {
      const n = this.#next(s);
      if (n?.active) for (const d of this.#resolveTarget(s.target, { includeOffline: true })) if (!this.over.has(n.key + s.id + d.id) && !due.has(d)) due.set(d, s);
    }
    for (const p of this.people) {
      const T = this.#time(p), key = 'limit:' + p.id;
      if (!T.out) continue;
      for (const d of this.d) if (d.owner === p.id && !d.uncounted && !d.protected && !d.byHand && !due.has(d)) due.set(d, { id: key, name: p.name, limit: true, shutTvs: true });
    }
    return due;
  }
  tick() {
    const now = this.getNow().getTime();
    for (const p of this.people) if (this.#time(p).active) this.used[p.id] = (this.used[p.id] || 0) + 2 / 60;
    const due = this.#due();
    // 1. Expired manual timers: hand over quietly to an active schedule/limit without opening for a cycle.
    for (const d of this.d) {
      if (d.blocked && d.until && d.until <= now) {
        if (due.has(d)) { d.until = 0; d.schedBy = due.get(d).id; this.#stamp([d]); }
        else { this.#turn(d, true); d.dropMode = ''; d.until = 0; this.#stamp([d]); }
      }
    }
    // 2. Apply active schedules / daily limits and release ended ones.
    for (const [d, s] of due) {
      if (!d.blocked && !d.end?.free) {
        this.#turn(d, false); d.schedBy = s.id; d.dropMode = d.via === 'both' ? 'dual' : d.via;
        if (s.shutTvs && d.power) d.power.state = 'off';
        if (s.limit && !this.said) { this.said = true; this.#addLog('time', `${s.name}: τελείωσε ο χρόνος για σήμερα`, `${s.name}: time is up for today`); }
        this.#stamp([d]);
      }
    }
    for (const d of this.d) {
      const ownedByPlan = d.schedBy && (String(d.schedBy).startsWith('limit:') || this.schedules.concat(this.gone || []).some(s => s.id === d.schedBy));
      if (d.blocked && ownedByPlan && !d.until && !due.has(d)) {
        if (String(d.schedBy).startsWith('limit:')) this.said = false;
        this.#turn(d, true); d.dropMode = ''; this.#stamp([d]);
      }
      if (d.end && d.end.at <= now) {
        const e = d.end; d.end = null;
        if (e.free && due.has(d) && !d.blocked) {
          this.#turn(d, false); d.schedBy = due.get(d).id; d.dropMode = d.via === 'both' ? 'dual' : d.via; this.#stamp([d]);
        } else if (!d.blocked && !(e.free && e.until && e.until <= now)) {
          this.#turn(d, false); d.dropMode = d.via === 'both' ? 'dual' : d.via; d.until = e.until > now ? e.until : e.minutes ? now + e.minutes * 60000 : 0; this.#stamp([d]);
          this.#addLog('cut', `${d.name[0]}: έκλεισε, όπως είχες ορίσει`, `${d.name[1]}: closed, as you had set`, [d.id]);
        } else this.#stamp([d]);
      }
    }
    for (const d of this.d) {
      d.measured = d.online && !d.blocked && d.via !== 'main' && d.kind !== 'router';
      const run = d.measured && d.power?.state !== 'off';
      d.down = run ? Math.max(0, Math.round(d.base * (.55 + Math.random() * .9))) : d.measured ? 1 : 0;
      d.up = Math.round(d.down * .06);
      d.today += (d.down + d.up) * 2;
    }
    this.#show();
  }

  #show() {
    this.onView({
      v: 2, demo: true, local: true, scanning: false, progress: null, speedTest: this.speedTest,
      router: { found: true, ready: true, primaryReady: true, dualActive: true, need: null, error: null, name: 'Speedport Plus 2', kind: 'speedport', flow: true, doubleNat: true, behind: false, between: 'TP-Link Deco', canBlock: true, host: '192.168.1.1', ms: this.health.routerMs, nodes: this.meshNodes },
      mesh: { found: true, ready: true, need: null, error: null, name: 'TP-Link Deco M4R', kind: 'deco', host: '192.168.68.1', ms: this.health.meshMs, nodes: this.meshNodes, natDetected: null },
      health: { ...this.health },
      rooms: shown(this.rooms),
      devices: this.d.map(d => ({ ...d, room: placeOf(d.room, this.rooms), name: [...d.name], power: d.power && { ...d.power }, end: d.end && { ...d.end } })),
      people: this.people.map(p => ({ ...p, limit: p.limit && { ...p.limit }, tasks: this.tasks.filter(x => x.pid === p.id).map(x => ({ ...x })), time: this.#time(p), week: this.#week(p) })),
      asks: this.asks.map(a => ({ ...a })), wanDown: this.trouble ? Date.now() - 24e4 : 0,
      scenes: this.scenes.map(s => ({ ...s, name: [...s.name], desc: s.desc && [...s.desc] })),
      activeScene: this.activeScene,
      schedules: this.schedules.map(s => { const n = this.#next(s); return { ...s, activeNow: !!n?.active, next: n && { start: n.start, end: n.end, shift: n.shift, skip: n.skip, today: new Date(n.first).toDateString() === this.getNow().toDateString() } }; }),
      hint: this.hint, log: this.log.slice(0, 40),
      prefs: { ...this.prefs },
      mine: null,
      down: this.d.reduce((s, d) => s + d.down, 0),
      up: this.d.reduce((s, d) => s + d.up, 0),
      at: this.getNow().getTime(),
      phone: { on: false, link: null },
    });
  }

  async act(a, b = {}) {
    if (this.delay) await new Promise(r => setTimeout(r, this.delay));
    const now = this.getNow().getTime();
    if (a === 'startSpeed' || a === 'stopSpeed') {
      const { history } = this.speedTest;
      if (a === 'stopSpeed') {
        clearInterval(this.speedTimer);
        this.speedTimer = null;
        this.speedTest = { stage: 'stopped', history };
      } else {
        if (this.speedTimer) return false;
        this.speedTest = { stage: 'ping', history };
        const ping = 18, down = 96.4, run = (o, ...l) => l.map((sample, i) => ({ ...o, ping, sample, part: (i + 1) / l.length }));
        const steps = [{ stage: 'down', ping }, ...run({ stage: 'down' }, 48, 83, 94, 97, 96),
          { stage: 'up', ping, down }, ...run({ stage: 'up', down }, 6.1, 10.4, 12, 11.8)];
        this.speedTimer = setInterval(() => {
          if (steps.length) this.speedTest = { ...steps.shift(), history };
          else {
            clearInterval(this.speedTimer);
            this.speedTimer = null;
            const entry = { at: Date.now(), ping: 18, down: 96.4, up: 11.8 };
            this.speedTest = { ...entry, stage: 'done', history: [entry, ...history].slice(0, 5) };
          }
          this.#show();
        }, 350);
      }
      this.#show();
      return true;
    }
    const listIds = b.ids || (b.id ? [b.id] : []);
    let some = listIds.map(i => this.d.find(d => d.id === i)).filter(d => d && !d.fixed);
    if ((a === 'net' || a === 'close') && !(a === 'net' && b.on) && !b.force && some.length > 1) {
      some = some.filter(d => !d.protected);
    }

    if (a === 'net' || a === 'close') {
      const on = a === 'net' && b.on;
      if (!some.length) throw { error: 'self' };
      const end = !on && b.minutes ? now + b.minutes * 60000 : 0, changed = [];
      for (const d of some) {
        if (end && some.length > 1 && d.blocked && !d.schedBy && (!d.until || d.until >= end)) continue; // closed for longer: left as it is
        d.end = null; if (on) this.#allow(d);
        if (a === 'close' && d.power) d.power.state = 'off';
        this.#turn(d, on); d.schedBy = ''; d.byHand = on;
        d.dropMode = on ? '' : (d.via === 'both' ? 'dual' : d.via || 'mesh');
        d.until = !on && b.minutes ? now + b.minutes * 60000 : 0;
        d.seen = now;
        if (on) d.guardBlocked = false;
        changed.push(d);
      }
      const stamped = changed.length ? this.#stamp(changed) : { actionId: '', revs: {} };
      this.activeScene = null;
      this.#addLog(on ? 'open' : 'cut',
        some.length === 1 ? `${some[0].name[0]}: ${on ? 'άνοιξε' : 'έκλεισε'}` : `${on ? 'Άνοιξαν' : 'Έκλεισαν'} ${some.length} συσκευές`,
        some.length === 1 ? `${some[0].name[1]}: ${on ? 'opened' : 'closed'}` : `${on ? 'Opened' : 'Closed'} ${some.length} devices`, some.map(d => d.id));
      this.tick(); return { ok: true, ids: changed.map(d => d.id), actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'openFor') {
      if (!some.length) throw { error: 'self' }; const at = now + b.minutes * 60000;
      for (const d of some) { const until = d.blocked ? d.until : 0; this.#turn(d, true); d.dropMode = ''; d.byHand = true; d.end = { at, free: true, minutes: 0, until }; }
      const stamped = this.#stamp(some);
      this.#addLog('open', `${some.length === 1 ? some[0].name[0] : some.length + ' συσκευές'}: ίντερνετ για ${b.minutes}λ`, `${some.length === 1 ? some[0].name[1] : some.length + ' devices'}: internet for ${b.minutes}m`, some.map(d => d.id));
      this.tick(); return { at, count: some.length, actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'closeIn') {
      some = some.filter(d => !d.blocked); if (!some.length) throw { error: 'already' };
      const at = now + b.wait * 60000;
      for (const d of some) d.end = { at, free: false, minutes: b.minutes || 0 };
      const stamped = this.#stamp(some);
      this.tick(); return { at, count: some.length, actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'restore') {
      const topAct = String(b.actionId || ''), restored = [], skipped = [];
      for (const o of b.list || []) {
        const d = this.d.find(x => x.id === o?.id); if (!d || d.fixed) continue;
        const expAct = String(o.expectedActionId || o.afterActionId || topAct || '');
        const expRev = o.expectedRev != null ? Number(o.expectedRev) : o.afterRev != null ? Number(o.afterRev) : null;
        const preRev = o.rev != null ? Number(o.rev) : null;
        if (expAct || expRev !== null) {
          if ((expAct && d.actionId !== expAct) || (expRev !== null && d.rev !== expRev)) { skipped.push(d.id); continue; }
        } else if (preRev !== null && d.rev !== preRev && d.prevRev !== preRev) { skipped.push(d.id); continue; }
        if (d.blocked !== o.blocked) this.#turn(d, !o.blocked);
        if (!o.blocked) this.#allow(d);
        d.dropMode = o.blocked ? (d.via === 'both' ? 'dual' : d.via) : '';
        d.until = o.blocked ? o.until || 0 : 0; d.schedBy = o.blocked ? o.schedBy || '' : ''; d.end = o.end || null; d.byHand = !o.blocked;
        restored.push(d);
      }
      const stamped = restored.length ? this.#stamp(restored) : { actionId: '', revs: {} };
      this.tick(); return { ok: true, restored: restored.map(d => d.id), skipped, actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'tonight') {
      const s = this.schedules.find(x => x.id === b.id), n = s && this.#next(s); if (!n) throw { error: 'invalid' };
      if (b.clear) delete this.exc[s.id]; else { const start = Math.max(now, n.skip ? n.first : n.start) + (b.more || 0) * 60000, out = b.skip || start >= n.end; this.exc[s.id] = out ? { day: n.day, shift: 0, skip: true } : { day: n.day, shift: Math.round((start - n.first) / 60000), skip: false }; }
      this.tick(); return this.#next(s);
    } else if (a === 'story') {
      const d = this.d.find(x => x.id === b.id), base = [38, 52, 21, 64, 45, 80, 57], own = d?.kind === 'router' ? 0 : { ps: 1.3, tv1: 1.8, tab: 1.1 }[b.id] || .6;
      return { id: b.id, first: 0, days: Array.from({ length: 7 }, (_, i) => { const t = now - (6 - i) * DAY; return { day: dayKey(t), w: weekday(t), kb: 0, min: d?.online || d?.blocked ? Math.round(base[weekday(t)] * own) : 0 }; }), events: this.log.filter(e => e.ids?.includes(b.id)).slice(0, 8) };
    } else if (a === 'habitNo') { this.hint = null;
    } else if (a === 'extendTimer') {
      const delta = Number(b.minutes) || 0, changed = [];
      for (const d of some) {
        if (!d.blocked && d.end) { if (delta) d.end = { ...d.end, at: Math.max(now, d.end.at) + delta * 60000 }; else d.end = null; changed.push(d); continue; }
        if (!d.blocked) continue;
        d.until = delta === 0 ? 0 : Math.max(now, d.until || now) + delta * 60000;
        changed.push(d);
      }
      const stamped = changed.length ? this.#stamp(changed) : { actionId: '', revs: {} };
      this.tick(); return { ok: true, ids: changed.map(d => d.id), actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'runScene') {
      const sc = this.scenes.find(s => s.id === b.id);
      if (!sc) throw { error: 'failed' };
      const on = sc.mode === 'open';
      const mins = !on ? (sc.untilHour != null ? minutesUntilHour(sc.untilHour, this.getNow()) : Number(sc.minutes) || 0) : 0;
      const end = !on && mins ? now + mins * 60000 : 0;
      const named = new Set(sc.target?.ids || []);
      const longer = d => d.blocked && !d.schedBy && (!d.until || (end > 0 && d.until >= end));
      const pool = this.#resolveTarget(sc.target, { includeProtected: on, includeOffline: on });
      const alreadyCut = on ? [] : pool.filter(d => d.blocked);
      const keptLonger = on ? [] : pool.filter(longer);
      const targets = pool.filter(d => on ? d.blocked && (!d.guardBlocked || named.has(d.id)) : !longer(d));
      const newlyChanged = on ? targets : targets.filter(d => !d.blocked);
      if (!targets.length) {
        this.activeScene = sc.id; this.tick();
        return { ids: [], count: 0, newlyClosed: 0, alreadyClosed: alreadyCut.length, keptLonger: keptLonger.length, already: true };
      }
      for (const d of targets) {
        if (!on && sc.shutTvs && d.power) d.power.state = 'off';
        this.#turn(d, on); d.end = null; if (on) this.#allow(d);
        d.dropMode = on ? '' : (d.via === 'both' ? 'dual' : d.via || 'mesh');
        d.until = !on && mins ? now + mins * 60000 : 0;
      }
      const stamped = this.#stamp(targets);
      this.activeScene = sc.id;
      const logEl = !on && alreadyCut.length && newlyChanged.length
        ? `Σενάριο «${sc.name[0]}» (${newlyChanged.length} νέες, ${alreadyCut.length} ήδη σε παύση)`
        : `Σενάριο «${sc.name[0]}» (${targets.length})`;
      const logEn = !on && alreadyCut.length && newlyChanged.length
        ? `Scene “${sc.name[1]}” (${newlyChanged.length} new, ${alreadyCut.length} already paused)`
        : `Scene “${sc.name[1]}” (${targets.length})`;
      this.#addLog('scene', logEl, logEn, targets.map(d => d.id));
      this.tick();
      return { ids: targets.map(d => d.id), count: targets.length, newlyClosed: on ? 0 : newlyChanged.length, alreadyClosed: alreadyCut.length, keptLonger: keptLonger.length, on, minutes: mins, actionId: stamped.actionId, revs: stamped.revs };
    } else if (a === 'giveTime' || a === 'answerAsk') {
      const q = a === 'answerAsk' && this.asks.find(x => x.id === b.id), p = this.people.find(x => x.id === (q ? q.pid : b.id)), n = Number(b.minutes) || q?.minutes || 30, before = this.bonus[p?.id] || 0;
      if (a === 'answerAsk' && !q) { const done = this.grants.find(g => g.askId === b.id && !g.revoked); if (done) return { grantId: done.id, before: done.before, repeated: true }; }
      if (!p) throw { error: 'failed' };
      if (q) this.asks = this.asks.filter(x => x !== q);
      let grantId = '';
      if (!q || b.yes) {
        const dup = (q && this.grants.find(g => g.askId === q.id && !g.revoked)) || (b.requestId && this.grants.find(g => g.requestId === b.requestId && !g.revoked));
        if (dup) { grantId = dup.id; }
        else {
          if (this.baseBonus[p.id] === undefined && !this.grants.some(g => g.pid === p.id)) this.baseBonus[p.id] = this.bonus[p.id] || 0;
          const g = { id: 'g-' + Math.random().toString(36).slice(2, 10), pid: p.id, minutes: n, usedAt: Math.floor(this.used[p.id] || 0), before, askId: q?.id || '', requestId: b.requestId || '', revoked: false };
          this.grants.push(g); grantId = g.id;
          this.#recalcBonus(p.id);
          this.#addLog('time', `${p.name}: +${n} λεπτά`, `${p.name}: +${n} minutes`);
        }
        const T = this.#time(p); if (!T.out) for (const d of this.d) if (d.owner === p.id && d.blocked) this.#turn(d, true);
      }
      this.tick(); return { grantId, before };
    } else if (a === 'undoTime') {
      const g = this.grants.find(x => x.id === (b.grantId || b.id)); if (!g) throw { error: 'notfound' };
      g.revoked = true; const bonus = this.#recalcBonus(g.pid); this.tick(); return { ok: true, grantId: g.id, bonus };
    } else if (a === 'saveTask') { const k = b.task || {}, old = this.tasks.find(x => x.id === k.id), name = String(k.name || '').trim().slice(0, 40), minutes = Math.max(0, Math.min(180, Math.round(+k.minutes || 0))); if (!name || !minutes) throw { error: 'invalid' }; if (old) Object.assign(old, { name, minutes }); else this.tasks.push({ id: 't-' + Math.random().toString(36).slice(2, 8), pid: k.pid, name, minutes, state: '' });
    } else if (a === 'deleteTask') { this.tasks = this.tasks.filter(x => x.id !== b.id);
    } else if (a === 'setBonus') { for (const g of this.grants) if (g.pid === b.id) g.revoked = true; this.baseBonus[b.id] = b.minutes || 0; this.bonus[b.id] = b.minutes || 0;
    } else if (a === 'freeToday') { this.free[b.id] = !!b.on;
    } else if (a === 'spotKnown') { for (const n of this.meshNodes) if (n.mac === b.mac) n.known = true;
    } else if (a === 'kidLink') { return { link: 'kid.html?demo' };
    } else if (a === 'saveScene') {
      const sc = b.scene || b;
      const id = sc.id || 'sc-' + Math.random().toString(36).slice(2, 8);
      const name = Array.isArray(sc.name) ? sc.name : [sc.name, sc.name];
      const item = { ...sc, id, name };
      const i = this.scenes.findIndex(x => x.id === id);
      if (i >= 0) this.scenes[i] = item; else this.scenes.push(item);
    } else if (a === 'deleteScene') {
      if (b.id === '__reset__') this.scenes = DEFAULT_SCENES();
      else this.scenes = this.scenes.filter(x => x.id !== b.id);
    } else if (a === 'saveRooms') {
      const l = cleanRooms(b.rooms); if (!l) throw { error: 'invalid' }; this.rooms = l;
    } else if (a === 'savePerson') {
      const p = b.person || b;
      const id = p.id || 'p-' + Math.random().toString(36).slice(2, 8);
      const i = this.people.findIndex(x => x.id === id), old = this.people[i] || {};
      const item = { ...old, id, name: p.name, color: p.color || old.color || 'gold', icon: 'user', kid: typeof p.kid === 'boolean' ? p.kid : !!old.kid, limit: p.limit !== undefined ? p.limit : old.limit };
      if (i >= 0) this.people[i] = item; else this.people.push(item);
      if (Array.isArray(p.deviceIds)) {
        const want = new Set(p.deviceIds);
        for (const d of this.d) { if (want.has(d.id)) d.owner = id; else if (d.owner === id) d.owner = ''; }
      }
      this.tick(); return { ...item };
    } else if (a === 'deletePerson') {
      this.people = this.people.filter(p => p.id !== b.id);
      for (const d of this.d) if (d.owner === b.id) d.owner = '';
    } else if (a === 'saveSchedule') {
      const s = b.schedule || b;
      const id = s.id || 'sch-' + Math.random().toString(36).slice(2, 8);
      const item = { id, name: s.name, enabled: s.enabled !== false, days: s.days, start: s.start, end: s.end, target: s.target || { all: true }, shutTvs: !!s.shutTvs }; if (this.hint && item.target.ids?.includes(this.hint.ids[0])) this.hint = null;
      const i = this.schedules.findIndex(x => x.id === id);
      if (i >= 0) this.schedules[i] = item; else this.schedules.push(item); this.tick(); return item;
    } else if (a === 'toggleSchedule') {
      const s = this.schedules.find(x => x.id === b.id);
      if (s) s.enabled = !!b.enabled;
    } else if (a === 'deleteSchedule') {
      (this.gone ||= []).push(...this.schedules.filter(x => x.id === b.id)); this.schedules = this.schedules.filter(x => x.id !== b.id);
    } else if (a === 'power') {
      for (const d of some) { d.power.state = b.on ? 'on' : 'off'; if (b.on) { d.blocked = false; d.dropMode = ''; d.online = true; d.base ||= 1400; } }
    } else if (a === 'wake') {
      const d = this.d.find(x => x.id === b.id);
      if (d) { d.online = true; this.#addLog('wake', `Σήμα αφύπνισης στο ${d.name[0]}`, `Wake-on-LAN sent to ${d.name[1]}`); }
    } else if (a === 'edit') {
      const d = this.d.find(x => x.id === b.id);
      if (d) {
        if (b.name) d.name = [b.name, b.name];
        if (b.kind) d.kind = b.kind;
        if (b.room) d.room = b.room;
        if (b.owner !== undefined) d.owner = b.owner || '';
        if (typeof b.sorted === 'boolean') d.sorted = b.sorted;
        if (typeof b.protected === 'boolean') d.protected = b.protected;
        if (typeof b.uncounted === 'boolean') d.uncounted = b.uncounted;
        if (b.note !== undefined) d.note = b.note || '';
        d.isNew = false; d.guardBlocked = false;
      }
    } else if (a === 'forgetDevice') {
      this.d = this.d.filter(x => x.id !== b.id || x.online || x.blocked || x.fixed);
    } else if (a === 'ackNew') {
      for (const d of this.d) if (b.id === '*' || d.id === b.id) { d.isNew = false; d.guardBlocked = false; if (b.allow) { d.blocked = false; d.online = true; d.dropMode = ''; } }
    } else if (a === 'health') {
      this.health = { at: Date.now(), routerOk: true, routerMs: 3 + Math.floor(Math.random() * 4), meshOk: true, meshMs: 1 + Math.floor(Math.random() * 3), wanOk: true, wanMs: 10 + Math.floor(Math.random() * 8) };
      this.#show();
      return this.health;
    } else if (a === 'prefs') {
      Object.assign(this.prefs, b);
      if (typeof b.guardNewDevices === 'boolean') {
        this.#addLog('guard', b.guardNewDevices ? 'Οι άγνωστες συσκευές κλειδώνουν πλέον έξω' : 'Οι άγνωστες συσκευές μπαίνουν ελεύθερα',
          b.guardNewDevices ? 'Unknown devices are now locked out' : 'Unknown devices may join freely');
      }
    } else if (a === 'exportBackup') {
      return { v: 2, exportedAt: Date.now(), rooms: this.rooms, people: this.people, scenes: this.scenes, schedules: this.schedules, prefs: this.prefs };
    } else if (a === 'importBackup') {
      this.rooms = cleanRooms(b.data?.rooms) || this.rooms;
      if (b.data?.people) this.people = b.data.people;
      if (b.data?.scenes?.length) this.scenes = b.data.scenes;
      if (b.data?.schedules) this.schedules = b.data.schedules;
    } else if (['login', 'forget', 'phone', 'restartRouter', 'checkUpdate', 'applyUpdate', 'pairStart', 'pairCode', 'cutMeshGateway'].includes(a)) {
      throw { error: 'demo' };
    }
    this.tick();
    return true;
  }
}
