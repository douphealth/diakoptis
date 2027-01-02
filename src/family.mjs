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
  return { on: !!l.on, week: minutes(l.week ?? 120), weekend: minutes(l.weekend ?? 180), ...(Array.isArray(l.days) && l.days.length === 7 ? { days: l.days.map(n => minutes(n)) } : {}) }; // days: Sunday first, when every day has its own
}

export class Family {
  constructor(home) {
    this.home = home; this.hits = new Map(); this.busy = new Set(); this.last = 0;
    this.answering = new Map(); this.giving = new Map();
    const d = home.keep.d;
    for (const k of ['time', 'pass', 'kidKeys', 'warned']) if (!d[k] || typeof d[k] !== 'object') d[k] = {};
    for (const k of ['asks', 'tasks']) if (!Array.isArray(d[k])) d[k] = [];
  }
  get d() { return this.home.keep.d; }
  get now() { return this.home.getNow().getTime(); }
  person(id) { const p = this.d.people.find(x => x.id === id); if (!p) throw fault('notfound'); return p; }
  #day(key = dayKey(this.now)) {
    const r = this.d.time[key] ||= {};
    for (const k of ['p', 'd', 'bonus', 'baseBonus', 'free', 'lim', 'done']) r[k] ||= {};
    if (!Array.isArray(r.grants)) r.grants = [];
    return r;
  }
  #recalcBonus(pid, r = this.#day()) {
    const p = this.d.people.find(x => x.id === pid), limit = p ? this.limitOf(p) : null;
    let bonus = Number(r.baseBonus?.[pid]) || 0;
    if (limit !== null) {
      for (const g of r.grants || []) {
        if (g.pid !== pid || g.revoked) continue;
        bonus = Math.max(limit + bonus, g.usedAt ?? 0) + g.minutes - limit;
      }
    }
    r.bonus[pid] = bonus;
    return bonus;
  }
  #findGrant({ askId = '', requestId = '', day = '' } = {}) {
    if (!askId && !requestId) return null;
    for (const k of [...new Set([day, dayKey(this.now)].filter(Boolean))]) {
      const grants = this.d.time[k]?.grants;
      if (!Array.isArray(grants)) continue;
      const hit = grants.find(g => !g.revoked && ((askId && g.askId === askId) || (requestId && g.requestId === requestId)));
      if (hit) return { grant: hit, dayKey: k, day: this.d.time[k] };
    }
    return null;
  }
  #grantById(grantId) {
    if (!grantId) return null;
    for (const [k, r] of Object.entries(this.d.time || {})) {
      if (!Array.isArray(r?.grants)) continue;
      const g = r.grants.find(x => x.id === grantId);
      if (g) return { grant: g, dayKey: k, day: r };
    }
    return null;
  }
  grantsOf(pid, key = dayKey(this.now)) { return (this.d.time[key]?.grants || []).filter(g => g.pid === pid && !g.revoked); }
  // Someone has a limit today: then the house is looked at more often, so that the minutes are right.
  get counts() { return this.d.people.some(p => this.limitOf(p) !== null); }

  limitOf(p, t = this.now) {
    if (!p.limit?.on) return null;
    const w = weekday(t), m = p.limit.days ? p.limit.days[w] : [0, 6].includes(w) ? p.limit.weekend : p.limit.week;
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
      if (!l || k.uncounted || h.isCut(m)) { this.hits.delete(m); this.busy.delete(m); continue; }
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
  passes(m) { const o = this.d.devices[m]?.owner; return this.home.later.free(m) || (!!o && (this.d.pass[o]?.until || 0) > Date.now()); }

  /* ---- more time ---- */
  devicesOf(pid) { return this.home.resolveTarget({ people: [pid] }, { includeOffline: true }); }
  give(pid, add, opts = {}) {
    const lockKey = opts.askId ? 'ask:' + opts.askId : opts.requestId ? 'req:' + opts.requestId : '';
    if (lockKey && this.giving.has(lockKey)) return this.giving.get(lockKey);
    const job = this.#give(pid, add, opts);
    if (!lockKey) return job;
    const tracked = job.finally(() => { if (this.giving.get(lockKey) === tracked) this.giving.delete(lockKey); });
    this.giving.set(lockKey, tracked);
    return tracked;
  }
  async #give(pid, add, { askId = '', requestId = '', day = '' } = {}) {
    const p = this.person(pid), n = minutes(add, 600), h = this.home; if (!n) throw fault('invalid');
    const key = day || dayKey(this.now), r = this.#day(key);
    const existing = this.#findGrant({ askId, requestId, day: key });
    let g, before, created = false, needPass = false, prevPass = null, prevEnds = new Map();
    if (existing) {
      g = existing.grant; before = g.before ?? 0;
    } else {
      created = true;
      if (r.baseBonus[pid] === undefined && !r.grants.some(x => x.pid === pid)) r.baseBonus[pid] = r.bonus[pid] || 0;
      before = r.bonus[pid] || 0;
      const usedAt = Math.floor((r.p[pid] || 0) / 60);
      const shutNow = this.devicesOf(pid).filter(m => h.isCut(m)), byHand = shutNow.filter(m => !this.d.schedCut[m] || this.d.until[m]), lent = this.devicesOf(pid).filter(m => this.d.ends[m]?.free);
      needPass = !!(byHand.length || lent.length || h.sleeping(pid));
      // Closed by a schedule or by hand: opens now and closes again by itself when the minutes are over.
      if (needPass) {
        prevPass = this.d.pass[pid] ? { ...this.d.pass[pid] } : null;
        prevEnds = new Map([...byHand, ...lent].map(m => [m, this.d.ends[m] ? { ...this.d.ends[m] } : null]));
        for (const m of [...byHand, ...lent]) this.d.ends[m] = { pid, free: true, ...h.later.back(m) };
        this.d.pass[pid] = { until: Math.max(Date.now(), this.d.pass[pid]?.until || 0) + n * 60000 };
      }
      g = { id: 'g-' + crypto.randomBytes(5).toString('hex'), pid, minutes: n, usedAt, before, askId: askId || '', requestId: requestId || '', passMs: needPass ? n * 60000 : 0, at: Date.now(), revoked: false, routerPending: false, logged: false };
      r.grants.push(g);
      this.#recalcBonus(pid, r);
      if (askId || requestId) h.keep.saveNow();
    }
    const shut = this.devicesOf(pid).filter(m => h.isCut(m));
    if (shut.length) {
      try {
        await h.net(shut, true, 0, { force: true, source: 'grant', skipLog: true });
        g.routerPending = false;
      } catch (e) {
        if (askId || requestId) {
          // One durable credit per request: retry only the router command next time, never crediting twice.
          g.routerPending = true;
          h.keep.saveNow(); h.push();
          throw e;
        }
        if (created) {
          g.revoked = true;
          this.#recalcBonus(pid, r);
          if (needPass) {
            if (prevPass) this.d.pass[pid] = prevPass; else delete this.d.pass[pid];
            for (const [m, oldEnd] of prevEnds) { if (oldEnd) this.d.ends[m] = oldEnd; else delete this.d.ends[m]; }
          }
          h.keep.saveNow(); h.push();
        }
        throw e;
      }
    } else {
      g.routerPending = false;
    }
    if (!g.logged) {
      g.logged = true;
      h.log('time', `${p.name}: +${g.minutes} λεπτά`, `${p.name}: +${g.minutes} minutes`);
    }
    h.keep.saveNow(); h.push();
    return { id: g.id, grantId: g.id, before, today: this.today(p), repeated: !created };
  }
  async undoGrant(grantId) {
    const found = this.#grantById(grantId); if (!found) throw fault('notfound');
    const { grant: g, day: r } = found;
    if (g.revoked) return { ok: true, already: true, grantId: g.id, bonus: r.bonus[g.pid] || 0 };
    const p = this.person(g.pid);
    g.revoked = true;
    const bonus = this.#recalcBonus(g.pid, r);
    if (g.passMs && this.d.pass[g.pid]) {
      const otherPass = (r.grants || []).some(x => x.pid === g.pid && !x.revoked && x.passMs > 0);
      this.d.pass[g.pid].until = otherPass ? Math.max(1, (this.d.pass[g.pid].until || 0) - g.passMs) : 1;
      if (this.d.pass[g.pid].until <= Date.now()) await this.home.later.run();
    }
    this.home.keep.saveNow(); await this.home.runSchedules(); this.home.push();
    return { ok: true, grantId: g.id, bonus, today: this.today(p) };
  }
  async setBonus(pid, value) {
    this.person(pid); const r = this.#day(), v = minutes(value, 1440);
    for (const g of r.grants) if (g.pid === pid) g.revoked = true;
    r.baseBonus[pid] = v; r.bonus[pid] = v;
    if (this.d.pass[pid]) { this.d.pass[pid].until = 1; await this.home.later.run(); }
    this.home.keep.saveNow(); await this.home.runSchedules(); this.home.push(); return true;
  }
  async freeToday(pid, on) {
    const p = this.person(pid), r = this.#day(); if (on) r.free[pid] = 1; else delete r.free[pid];
    this.home.log('time', on ? `${p.name}: σήμερα χωρίς όριο` : `${p.name}: ισχύει πάλι το όριο`, on ? `${p.name}: no limit today` : `${p.name}: the limit is back`);
    this.home.keep.saveNow(); await this.home.runSchedules(); this.home.push(); return true;
  }
  touched(ids) { this.home.later.forget(ids); }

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
  lastAsk(pid) { const key = dayKey(this.now); return this.d.asks.find(a => a.pid === pid && a.day === key && !a.task); }

  /* ---- small jobs that earn time: the parent writes them, the child says "done", the parent agrees ---- */
  tasksOf(pid) { const done = this.#day().done; return this.d.tasks.filter(x => x.pid === pid).map(x => ({ id: x.id, name: x.name, minutes: x.minutes, state: done[x.id] || '' })); }
  saveTask(b) {
    const p = this.person(b?.pid), name = String(b.name || '').trim().slice(0, 40), n = minutes(b.minutes, 180), old = this.d.tasks.find(x => x.id === b.id && x.pid === p.id);
    if (!name || !n || (!old && this.d.tasks.filter(x => x.pid === p.id).length >= 12)) throw fault('invalid');
    const x = old || { id: 't-' + crypto.randomBytes(4).toString('hex'), pid: p.id }; Object.assign(x, { name, minutes: n }); if (!old) this.d.tasks.push(x);
    this.home.keep.saveNow(); this.home.push(); return { id: x.id };
  }
  deleteTask(id) { const n = this.d.tasks.length; this.d.tasks = this.d.tasks.filter(x => x.id !== id); if (n === this.d.tasks.length) throw fault('notfound'); this.d.asks = this.d.asks.filter(a => a.task !== id || a.answer); this.home.keep.saveNow(); this.home.push(); return true; }
  taskDone(pid, id) {
    const p = this.person(pid), x = this.d.tasks.find(o => o.id === id && o.pid === pid), done = this.#day().done; if (!x) throw fault('notfound'); if (done[id] === 'ask' || done[id] === 'yes') throw fault('asked');
    done[id] = 'ask'; this.d.asks.unshift({ id: 'a-' + crypto.randomBytes(5).toString('hex'), pid, task: id, name: x.name, minutes: x.minutes, why: 'task', at: Date.now(), day: dayKey(this.now) }); this.d.asks.length = Math.min(60, this.d.asks.length);
    this.home.log('ask', `${p.name}: έκανε «${x.name}»`, `${p.name}: did “${x.name}”`);
    this.home.notify('ask', [`${p.name}: έκανε «${x.name}»`, `${p.name} did “${x.name}”`], [`Να πάρει ${x.minutes} λεπτά;`, `Give ${x.minutes} minutes?`], ['Ένα παιδί τελείωσε μια δουλειά.', 'A child finished a task.']);
    this.home.keep.saveNow(); this.home.push(); return true;
  }

  /* ---- a word before it is over, and the week on Sunday evening ---- */
  #once(pid, tag) { if (this.d.warned[pid] === tag) return false; this.d.warned[pid] = tag; this.home.keep.save(); return true; }
  remind() {
    const key = dayKey(this.now), h = this.home;
    for (const p of this.d.people) {
      if (!p.kid) continue; const T = this.today(p), bed = h.bedtime(p.id);
      if (T.active && T.left !== null && T.left > 0 && T.left <= 10 && this.#once(p.id, `${key}:${T.limit + T.bonus}`)) h.emit('kidnote', { pid: p.id, type: 'soon', title: [`Μένουν ${T.left} λεπτά`, `${T.left} minutes left`], body: ['Τελείωσε αυτό που κάνεις, ή ζήτα λίγο ακόμα.', 'Finish what you are doing, or ask for a little more.'] });
      if (bed) { const [hh, mm] = bed.split(':').map(Number), d = new Date(this.now), left = hh * 60 + mm - d.getHours() * 60 - d.getMinutes(); if (left > 0 && left <= 10 && T.left !== 0 && this.#once(p.id + ':bed', `${key}:${bed}`)) h.emit('kidnote', { pid: p.id, type: 'soon', title: [`Στις ${bed} κλείνει για τη νύχτα`, `It closes for the night at ${bed}`], body: [`Σε ${left} λεπτά.`, `In ${left} minutes.`] }); }
    }
    const d = new Date(this.now); if (d.getDay() !== 0 || d.getHours() < 19 || this.d.prefs.weekly === false || this.d.reported === key) return; this.d.reported = key; h.keep.save();
    const say = (m, i) => `${Math.floor(m / 60)}${i ? 'h' : 'ω'} ${m % 60}${i ? 'm' : 'λ'}`, l = this.d.people.filter(p => p.kid).map(p => { const w = this.week(p), sum = w.days.reduce((s, x) => s + x.min, 0); return { p, sum, diff: w.prev === null ? 0 : sum - w.prev }; }).filter(x => x.sum > 0); if (!l.length) return;
    const line = i => l.map(({ p, sum, diff }) => `${p.name}: ${say(sum, i)}${Math.abs(diff) > 20 ? (diff < 0 ? [` (${say(-diff, 0)} λιγότερο)`, ` (${say(-diff, 1)} less)`] : [` (${say(diff, 0)} περισσότερο)`, ` (${say(diff, 1)} more)`])[i] : ''}`).join(' · ');
    h.notify('week', ['Η εβδομάδα των παιδιών', 'The children’s week'], [line(0), line(1)], ['Η εβδομάδα της οικογένειας είναι έτοιμη.', 'The family’s week is ready.']);
  }
  answer(id, yes, mins) {
    const a = this.d.asks.find(x => x.id === id); if (!a) throw fault('notfound');
    if (a.answer && !a.routerPending) return Promise.resolve(a);
    if (this.answering.has(id)) return this.answering.get(id);
    const job = (async () => {
      if (a.answer && !a.routerPending) return a;
      if (yes) {
        const want = a.grantId ? (this.#grantById(a.grantId)?.grant?.minutes || a.given || a.minutes) : minutes(mins || a.minutes, 240);
        try {
          const res = await this.give(a.pid, want, { askId: a.id, day: a.day });
          a.given = this.#grantById(res.grantId)?.grant?.minutes ?? want;
          a.grantId = res.grantId;
          a.routerPending = false;
        } catch (e) {
          const hit = this.#findGrant({ askId: a.id, day: a.day });
          if (hit) { a.given = hit.grant.minutes; a.grantId = hit.grant.id; a.routerPending = true; this.home.keep.saveNow(); this.home.push(); }
          throw e;
        }
      } else {
        if (a.grantId) { await this.undoGrant(a.grantId).catch(() => {}); delete a.grantId; delete a.given; }
        a.routerPending = false;
      }
      a.answer = yes ? 'yes' : 'no'; a.answered = Date.now();
      if (a.task) this.#day(a.day || dayKey(this.now)).done[a.task] = a.answer;
      this.home.emit('kidnote', { pid: a.pid, type: 'answer', title: yes ? [`Ναι! +${a.given} λεπτά`, `Yes! +${a.given} minutes`] : ['Όχι τώρα', 'Not now'], body: a.task ? [`Για: ${a.name}`, `For: ${a.name}`] : yes ? ['Καλή διασκέδαση!', 'Have fun!'] : ['Μπορείς να ξαναρωτήσεις σε λίγο.', 'You can ask again in a while.'] });
      if (!yes) { const p = this.person(a.pid); this.home.log('time', `${p.name}: όχι άλλος χρόνος για τώρα`, `${p.name}: no more time for now`); }
      this.home.keep.saveNow(); this.home.push();
      return a;
    })().finally(() => { if (this.answering.get(id) === job) this.answering.delete(id); });
    this.answering.set(id, job);
    return job;
  }

  /* ---- the child's own page: a key that can only look at one person's time and ask for more ---- */
  kidKey(pid, fresh = false) { this.person(pid); if (fresh || !this.d.kidKeys[pid]) { this.d.kidKeys[pid] = crypto.randomBytes(16).toString('base64url'); this.home.keep.saveNow(); } return this.d.kidKeys[pid]; }
  kidOf(same, key) { return Object.entries(this.d.kidKeys).find(([pid, k]) => same(key, k) && this.d.people.some(p => p.id === pid))?.[0] || null; }
  kidView(pid) {
    const p = this.person(pid), a = this.lastAsk(pid), shut = this.devicesOf(pid);
    return { v: 2, kid: true, lang: this.d.prefs?.lang || '', name: p.name, color: p.color, time: this.today(p), closed: !!shut.length && shut.every(m => this.home.isCut(m)), bed: this.home.bedtime(pid), soon: shut.map(m => this.d.ends[m] ? this.home.later.at(m) : 0).filter(t => t > Date.now()).sort((a, b) => a - b)[0] || 0,
      ask: a && { minutes: a.minutes, answer: a.answer || '', given: a.given || 0, at: a.at, answered: a.answered || 0 }, tasks: this.limitOf(p) === null ? [] : this.tasksOf(pid), week: this.week(p).days, at: Date.now() };
  }

  /* ---- the week, in plain numbers ---- */
  week(p) {
    const days = [], base = this.now; let prev = 0, prevDays = 0; const top = {};
    const owned = Object.entries(this.d.devices).filter(([, k]) => k.owner === p.id).map(([m]) => m);
    for (let i = 13; i >= 0; i--) {
      const t = base - i * 864e5, r = this.d.time[dayKey(t)], min = Math.round((r?.p?.[p.id] || 0) / 60);
      if (i > 6) { if (r) { prev += min; prevDays++; } continue; }
      days.push({ day: dayKey(t), w: weekday(t), min, limit: r?.lim?.[p.id] ?? null, known: !!r });
      if (r?.d) for (const m of owned) { const s = r.d[m]; if (s) top[m] = (top[m] || 0) + s; }
    }
    return { days, prev: prevDays >= 5 ? prev : null, top: Object.entries(top).map(([id, s]) => ({ id, min: Math.round(s / 60) })).filter(x => x.min > 0).sort((a, b) => b.min - a.min).slice(0, 3) };
  }
  view() { return this.d.people.map(p => ({ ...p, tasks: this.tasksOf(p.id), time: this.today(p), week: this.week(p) })); }
  forget(pid) { for (const [m, e] of Object.entries(this.d.ends)) if (e.pid === pid) delete this.d.ends[m]; delete this.d.kidKeys[pid]; delete this.d.pass[pid]; this.d.tasks = this.d.tasks.filter(x => x.pid !== pid); this.d.asks = this.d.asks.filter(a => a.pid !== pid); }
}
