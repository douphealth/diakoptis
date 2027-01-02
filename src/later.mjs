// What happens by itself a little later: "open for one hour, then close again" and "close in ten minutes".
// One line for each device: when, whether it is open until then in spite of a schedule (`free`), and for how long it closes.
import crypto from 'node:crypto';
const fault = code => Object.assign(new Error(code), { code });
const DAY = 2880;
const clamp = n => Math.max(0, Math.min(DAY, Math.round(Number(n) || 0)));

export class Later {
  constructor(home) { this.home = home; const d = home.keep.d; if (!d.ends || typeof d.ends !== 'object') d.ends = {}; }
  get d() { return this.home.keep.d; }
  // Minutes given to a person end for all of that person's devices together.
  at(m) { const e = this.d.ends[m]; return !e ? 0 : e.pid ? this.d.pass[e.pid]?.until || 1 : e.at; }
  free(m) { return !!this.d.ends[m]?.free && this.at(m) > Date.now(); }
  view(m) { const e = this.d.ends[m]; return e ? { at: this.at(m), free: !!e.free, minutes: e.minutes || 0, ...(e.until ? { until: e.until } : {}), ...(e.sched ? { sched: true } : {}) } : null; }
  forget(ids) { for (const m of ids) delete this.d.ends[m]; }

  #list(ids) { const l = this.home.switchable(ids); if (!l.length) throw fault('self'); return l; }
  // What the device goes back to: the timer it had, the schedule that had closed it, or closed until someone opens it.
  back(m) { const h = this.home; if (this.d.ends[m]?.free) { const { until, sched } = this.d.ends[m]; return { until, sched }; } return h.isCut(m) && this.d.schedCut[m] && !this.d.until[m] ? { sched: true } : { until: h.isCut(m) ? this.d.until[m] || 0 : 0 }; }

  async openFor(ids, minutes) {
    const n = clamp(minutes), h = this.home, list = this.#list(ids); if (!n) throw fault('invalid');
    const at = Date.now() + n * 60000, old = new Map(list.map(m => [m, this.d.ends[m]])), shut = list.filter(m => h.isCut(m) || this.d.held[m]);
    const actionId = 'act-' + crypto.randomBytes(6).toString('hex');
    for (const m of list) this.d.ends[m] = { at, free: true, ...this.back(m) };
    try { if (shut.length) await h.net(shut, true, 0, { force: true, source: 'grant', skipLog: true, actionId, skipStamp: true }); } catch (e) {
      for (const m of shut) if (h.isCut(m)) { if (old.get(m)) this.d.ends[m] = old.get(m); else delete this.d.ends[m]; }
      h.keep.saveNow(); h.push(); throw e;
    }
    const stamped = h.stamp(list, actionId);
    const who = h.words(list); h.log('open', `${who[0]}: ίντερνετ για ${n}λ`, `${who[1]}: internet for ${n}m`, { ids: list });
    h.keep.saveNow(); h.push(); return { at, count: list.length, actionId: stamped.actionId, revs: stamped.revs };
  }
  async closeIn(ids, wait, minutes = 0, tv = false) {
    const n = clamp(wait), h = this.home; if (!n) throw fault('invalid');
    const list = this.#list(ids).filter(m => !h.isCut(m)); if (!list.length) throw fault('already');
    const at = Date.now() + n * 60000; for (const m of list) this.d.ends[m] = { at, minutes: clamp(minutes), ...(tv ? { tv: true } : {}) };
    const stamped = h.stamp(list);
    const who = h.words(list); h.log('later', `${who[0]}: κλείνει σε ${n}λ`, `${who[1]}: closes in ${n}m`, { ids: list });
    h.keep.saveNow(); h.push(); return { at, count: list.length, actionId: stamped.actionId, revs: stamped.revs };
  }

  // Runs with the clock of the house. What cannot be closed at this moment is remembered as closed, and hold() finishes it.
  async run() {
    const now = Date.now(), groups = new Map(), h = this.home, expired = []; let any = false;
    for (const [pid, x] of Object.entries(this.d.pass)) if (!(x.until > now)) { any = true; for (const [m, e] of Object.entries(this.d.ends)) if (e.pid === pid) { e.at = 1; delete e.pid; } delete this.d.pass[pid]; }
    for (const [m, e] of Object.entries(this.d.ends)) {
      if (this.at(m) > now) continue;
      delete this.d.ends[m]; any = true;
      if (!this.d.devices[m] || (e.free && (e.sched || h.isCut(m) || (e.until && e.until <= now)))) { if (this.d.devices[m]) expired.push(m); continue; }
      const key = [e.free ? 1 : 0, e.until || 0, e.minutes || 0, e.tv ? 1 : 0].join('|'); (groups.get(key) || groups.set(key, { e, ids: [] }).get(key)).ids.push(m);
    }
    if (expired.length) h.stamp(expired);
    for (const { e, ids } of groups.values()) {
      const until = e.until || (e.minutes ? now + e.minutes * 60000 : 0), minutes = until ? Math.max(1, (until - now) / 60000) : 0, o = { force: true, source: e.free ? 'grant' : 'later', skipLog: true };
      try { await (e.tv ? h.close(ids, minutes, o) : h.net(ids, false, minutes, o)); } catch (x) { if (x.code !== 'self') for (const m of ids) if (!h.isCut(m)) { this.d.held[m] ||= now; delete this.d.release[m]; } }
      for (const m of ids) if (this.d.held[m] && until) this.d.until[m] = until;
      const who = h.words(ids), one = ids.length === 1; h.log('cut', one ? `${who[0]}: έκλεισε, όπως είχες ορίσει` : `${who[0]}: έκλεισαν, όπως είχες ορίσει`, `${who[1]}: closed, as you had set`, { ids });
    }
    if (any) { h.keep.saveNow(); h.push(); if (groups.size) h.hold().catch(() => {}); h.runSchedules().catch(() => {}); }
  }
}
