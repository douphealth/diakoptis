// What someone does by hand again and again: the same device, closed around the same hour on several days. The program offers to do it by itself.
import { dayKey, TURN } from '../web/days.js';
const DAY = 864e5, SPAN = 14 * DAY, NEAR = 40, DAYS = 3, QUIET = 45 * DAY;
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const minuteOf = t => { const d = new Date(t - TURN); return d.getHours() * 60 + d.getMinutes(); }; // counted from five in the morning

export class Habit {
  constructor(home) { this.home = home; const d = home.keep.d; for (const k of ['habits', 'habitNo']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {}; }
  // Only what was closed for good or for long, by a person. A pause of half an hour is not a habit.
  note(ids, minutes) {
    if (ids.length > 8 || (minutes && minutes < 180)) return; const now = +this.home.getNow(), h = this.home.keep.d.habits;
    for (const m of ids) h[m] = [...(h[m] || []).filter(t => now - t < SPAN && dayKey(t) !== dayKey(now)), now].slice(-20);
    this.seen = null;
  }
  no(ids) { const now = +this.home.getNow(); for (const m of ids) this.home.keep.d.habitNo[m] = now; this.seen = null; this.home.keep.saveNow(); this.home.push(); return true; }
  #covered(from = null) {
    const all = new Set(); for (const s of this.home.keep.d.schedules) for (const m of this.home.resolveTarget(s.target, { includeOffline: true, includeProtected: true, from })) all.add(m);
    return all;
  }
  view(from = null) {
    const now = +this.home.getNow(), d = this.home.keep.d, sig = Math.floor(now / 6e5) + '|' + d.schedules.length; if (this.seen?.sig === sig) return this.seen.hint;
    const found = [], covered = Object.keys(d.habits).length ? this.#covered(from) : null;
    for (const [m, list] of Object.entries(d.habits)) {
      const l = list.filter(t => now - t < SPAN); if (!l.length || !d.devices[m]) { delete d.habits[m]; continue; }
      if (l.length < DAYS || covered.has(m) || now - (d.habitNo[m] || 0) < QUIET) continue;
      let best = []; for (const t of l) { const c = minuteOf(t), g = l.filter(x => Math.abs(minuteOf(x) - c) <= NEAR); if (g.length > best.length) best = g; }
      if (best.length >= DAYS) { const s = best.map(minuteOf).sort((a, b) => a - b); found.push({ m, days: best.length, at: s[s.length >> 1] }); }
    }
    let hint = null; found.sort((a, b) => b.days - a.days);
    if (found.length) {
      // Devices that close together are one habit.
      const top = found[0], same = found.filter(x => Math.abs(x.at - top.at) <= NEAR).slice(0, 8), at = (Math.round(top.at / 15) * 15 + TURN / 6e4) % 1440, late = at >= 1140 || at < 300;
      hint = { ids: same.map(x => x.m), days: top.days, start: hhmm(at), end: late ? '07:00' : hhmm((at + 120) % 1440) };
    }
    this.seen = { sig, hint }; return hint;
  }
}
