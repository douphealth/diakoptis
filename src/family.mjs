// Time for each person: how much they used today, how much is left, what a child asks for and what the parent answers.
import crypto from 'node:crypto';
import { dayKey, weekday } from '../web/days.js';
export { dayKey };

const fault = (code, message) => Object.assign(new Error(message || code), { code });
const KEPT = 40, FREE = 1440;
const QUIET = 6, HIT_GAP = 15000, WINDOW = 180000, FADE = 90000; // KB/s, ms
export const WHY = ['study', 'game', 'video', 'friends', 'other'];
const minutes = (n, top = FREE) => Math.max(0, Math.min(top, Math.round(Number(n) || 0)));

// What was typed for a person becomes a clean limit, or nothing.
export function cleanLimit(l) {
  if (!l || typeof l !== 'object') return undefined;
  return { on: !!l.on, week: minutes(l.week ?? 120), weekend: minutes(l.weekend ?? 180) };
}

export class Family {
  constructor(home) {
    this.home = home; this.hits = new Map(); this.busy = new Set(); this.last = 0;
    const d = home.keep.d;
    for (const k of ['time', 'pass', 'kidKeys']) if (!d[k] || typeof d[k] !== 'object') d[k] = {};
    if (!Array.isArray(d.asks)) d.asks = [];
  }
  get d() { return this.home.keep.d; }
  get now() { return this.home.getNow().getTime(); }
  person(id) { const p = this.d.people.find(x => x.id === id); if (!p) throw fault('notfound'); return p; }
  #day(key = dayKey(this.now)) { const r = this.d.time[key] ||= {}; for (const k of ['p', 'd', 'bonus', 'free', 'lim']) r[k] ||= {}; return r; }
  // Someone has a limit today: then the house is looked at more often, so that the minutes are right.
  get counts() { return this.d.people.some(p => this.limitOf(p) !== null); }

  limitOf(p, t = this.now) {
    if (!p.limit?.on) return null;
    const m = [0, 6].includes(weekday(t)) ? p.limit.weekend : p.limit.week;
    return m >= FREE ? null : m;
  }

  /* ---- counting ---- */
  // A phone in a pocket is connected all day. Only the time a device really moves data counts, and two devices at once count once.
  // Routers that do not say how much data moves (Speedport) leave only one thing to count: that the device is connected.
  count(fresh) {
    const now = this.now, dt = this.last ? Math.max(0, Math.min(90000, now - this.last)) / 1000 : 0; this.last = now;
    const h = this.home, day = this.#day(), using = new Set();
    for (const [m, k] of Object.entries(this.d.devices)) {
      if (!k.owner) continue;
      const lm = fresh.has('mesh') && h.meshLive.get(m), lp = fresh.has('main') && h.live.get(m), l = lm || lp;
      if (!l || h.isCut(m)) { this.hits.delete(m); this.busy.delete(m); continue; }
      const measured = lm ? true : h.router.flow !== false; let on = true;
      if (measured) {
        const hits = (this.hits.get(m) || []).filter(t => now - t < WINDOW);
        if ((l.down || 0) + (l.up || 0) >= QUIET && (!hits.length || now - hits.at(-1) >= HIT_GAP)) hits.push(now);
        this.hits.set(m, hits);
        on = hits.length > 1 && now - hits.at(-1) < FADE; // one short burst is only a phone checking its mail
      }
      if (on) { this.busy.add(m); using.add(k.owner); day.d[m] = Math.round(((day.d[m] || 0) + dt) * 10) / 10; } else this.busy.delete(m);
    }
    this.using = using;
    for (const p of this.d.people) {
      if (using.has(p.id)) day.p[p.id] = Math.round(((day.p[p.id] || 0) + dt) * 10) / 10;
      const lim = this.limitOf(p); if (lim === null) delete day.lim[p.id]; else day.lim[p.id] = lim;
    }
    const days = Object.keys(this.d.time).sort(); while (days.length > KEPT) delete this.d.time[days.shift()];
  }

  today(p) {
    const r = this.#day(), used = (r.p[p.id] || 0) / 60, limit = this.limitOf(p), bonus = r.bonus[p.id] || 0, free = !!r.free[p.id];
    const left = limit === null || free ? null : Math.max(0, limit + bonus - used), pass = this.d.pass[p.id]?.until || 0;
    return { used: Math.floor(used), limit, bonus, free, left: left === null ? null : Math.ceil(left - 1e-6), out: left !== null && left <= 0, active: !!this.using?.has(p.id), pass: pass > Date.now() ? pass : 0 };
  }

  // Whose time is over, in the same words the schedules use.
  due() {
    const key = dayKey(this.now);
    return this.d.people.filter(p => this.today(p).out).map(p => ({ sch: { id: 'limit:' + p.id, name: p.name, shutTvs: true, target: { people: [p.id] }, limit: true }, wk: key }));
  }
  passes(m) { const o = this.d.devices[m]?.owner; return !!o && (this.d.pass[o]?.until || 0) > Date.now(); }

  /* ---- more time ---- */
  devicesOf(pid) { return this.home.resolveTarget({ people: [pid] }, { includeOffline: true }); }
  async give(pid, add) {
    const p = this.person(pid), n = minutes(add, 600), h = this.home; if (!n) throw fault('invalid');
    const r = this.#day(), limit = this.limitOf(p), before = r.bonus[pid] || 0;
    // Half an hour more means half an hour from now, also when the time ran out long ago.
    if (limit !== null) r.bonus[pid] = Math.max(limit + before, Math.floor((r.p[pid] || 0) / 60)) + n - limit;
    const shut = this.devicesOf(pid).filter(m => h.isCut(m)), byHand = shut.filter(m => !this.d.schedCut[m] || this.d.until[m]);
    // Closed by a schedule or by hand: opens now and closes again by itself when the minutes are over.
    if (byHand.length || h.sleeping(pid)) {
      const old = this.d.pass[pid];
      this.d.pass[pid] = { until: Math.max(Date.now(), old?.until || 0) + n * 60000, again: [...new Set([...(old?.again || []), ...byHand.filter(m => !this.d.until[m])])] };
    }
    if (shut.length) await h.net(shut, true, 0, { force: true, source: 'grant', skipLog: true });
    h.log('time', `${p.name}: +${n} λεπτά`, `${p.name}: +${n} minutes`);
    h.keep.saveNow(); h.push();
    return { before, today: this.today(p) };
  }
  async setBonus(pid, value) {
    this.person(pid); this.#day().bonus[pid] = minutes(value, 1440); delete this.d.pass[pid];
    this.home.keep.saveNow(); await this.home.runSchedules(); this.home.push(); return true;
  }
  async freeToday(pid, on) {
    const p = this.person(pid), r = this.#day(); if (on) r.free[pid] = 1; else delete r.free[pid];
    this.home.log('time', on ? `${p.name}: σήμερα χωρίς όριο` : `${p.name}: ισχύει πάλι το όριο`, on ? `${p.name}: no limit today` : `${p.name}: the limit is back`);
    this.home.keep.saveNow(); await this.home.runSchedules(); this.home.push(); return true;
  }
  // The minutes that were given are over: what had been closed by hand closes again.
  async endPasses() {
    for (const [pid, x] of Object.entries(this.d.pass)) {
      if (x.until > Date.now()) continue;
      const again = (x.again || []).filter(m => this.d.devices[m]?.owner === pid && !this.home.isCut(m));
      if (again.length) { try { await this.home.net(again, false, 0, { force: true, source: 'grant' }); } catch (e) { if (e.code !== 'notall' && e.code !== 'self') continue; } }
      delete this.d.pass[pid]; this.home.keep.save(); this.home.push();
    }
  }
  touched(ids) { for (const x of Object.values(this.d.pass)) if (x.again?.length) x.again = x.again.filter(m => !ids.includes(m)); }

  /* ---- the child asks, the parent answers ---- */
  waiting() { const key = dayKey(this.now); return this.d.asks.filter(a => !a.answer && a.day === key && this.d.people.some(p => p.id === a.pid)); }
  ask(pid, mins, why) {
    const p = this.person(pid), n = [15, 30, 60].includes(Number(mins)) ? Number(mins) : 30, last = this.lastAsk(pid);
    if (last && !last.answer) throw fault('asked');
    if (last?.answer === 'no' && Date.now() - last.answered < 600000) throw fault('soon');
    const a = { id: 'a-' + crypto.randomBytes(5).toString('hex'), pid, minutes: n, why: WHY.includes(why) ? why : 'other', at: Date.now(), day: dayKey(this.now) };
    this.d.asks.unshift(a); this.d.asks.length = Math.min(30, this.d.asks.length);
    this.home.log('ask', `${p.name}: ζήτησε ${n} λεπτά ακόμα`, `${p.name}: asked for ${n} more minutes`);
    this.home.notify('ask', [`${p.name}: θέλει ${n} λεπτά ακόμα`, `${p.name} would like ${n} more minutes`], ['Πάτησε για να απαντήσεις.', 'Click to answer.'], ['Ένα παιδί ζητάει λίγο χρόνο ακόμα.', 'A child asks for a little more time.']);
    this.home.keep.saveNow(); this.home.push();
    return a;
  }
  lastAsk(pid) { const key = dayKey(this.now); return this.d.asks.find(a => a.pid === pid && a.day === key); }
  async answer(id, yes, mins) {
    const a = this.d.asks.find(x => x.id === id); if (!a) throw fault('notfound'); if (a.answer) return a;
    if (yes) { a.given = minutes(mins || a.minutes, 240); await this.give(a.pid, a.given); }
    a.answer = yes ? 'yes' : 'no'; a.answered = Date.now();
    if (!yes) { const p = this.person(a.pid); this.home.log('time', `${p.name}: όχι άλλος χρόνος για τώρα`, `${p.name}: no more time for now`); }
    this.home.keep.saveNow(); this.home.push();
    return a;
  }

  /* ---- the child's own page: a key that can only look at one person's time and ask for more ---- */
  kidKey(pid, fresh = false) { this.person(pid); if (fresh || !this.d.kidKeys[pid]) { this.d.kidKeys[pid] = crypto.randomBytes(16).toString('base64url'); this.home.keep.saveNow(); } return this.d.kidKeys[pid]; }
  kidOf(same, key) { return Object.entries(this.d.kidKeys).find(([pid, k]) => same(key, k) && this.d.people.some(p => p.id === pid))?.[0] || null; }
  kidView(pid) {
    const p = this.person(pid), a = this.lastAsk(pid), shut = this.devicesOf(pid);
    return { v: 2, kid: true, name: p.name, color: p.color, time: this.today(p), closed: !!shut.length && shut.every(m => this.home.isCut(m)), bed: this.home.bedtime(pid),
      ask: a && { minutes: a.minutes, answer: a.answer || '', given: a.given || 0, at: a.at, answered: a.answered || 0 }, week: this.week(p).days, at: Date.now() };
  }

  /* ---- the week, in plain numbers ---- */
  week(p) {
    const days = [], base = this.now; let prev = 0, prevDays = 0; const top = {};
    for (let i = 13; i >= 0; i--) {
      const t = base - i * 864e5, r = this.d.time[dayKey(t)], min = Math.round((r?.p?.[p.id] || 0) / 60);
      if (i > 6) { if (r) { prev += min; prevDays++; } continue; }
      days.push({ day: dayKey(t), w: weekday(t), min, limit: r?.lim?.[p.id] ?? null, known: !!r });
      for (const [m, s] of Object.entries(r?.d || {})) if (this.d.devices[m]?.owner === p.id) top[m] = (top[m] || 0) + s;
    }
    return { days, prev: prevDays >= 5 ? prev : null, top: Object.entries(top).map(([id, s]) => ({ id, min: Math.round(s / 60) })).filter(x => x.min > 0).sort((a, b) => b.min - a.min).slice(0, 3) };
  }
  view() { return this.d.people.map(p => ({ ...p, time: this.today(p), week: this.week(p) })); }
  forget(pid) { delete this.d.kidKeys[pid]; delete this.d.pass[pid]; this.d.asks = this.d.asks.filter(a => a.pid !== pid); }
}
