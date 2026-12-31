// When a weekly schedule runs. The program and the sample house on the page use the same clock.
const day = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
export const parseHHMM = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); if (!m) return null; const h = +m[1], mi = +m[2]; return h >= 0 && h < 24 && mi >= 0 && mi < 60 ? h * 60 + mi : null; };

// The time this schedule runs now, or the next one, with the exception made for that one evening (later, or not at all).
export function scheduleNext(sch, now = new Date(), ex = null) {
  if (!sch?.enabled) return null;
  const s = parseHHMM(sch.start), e = parseHHMM(sch.end);
  if (s === null || e === null || s === e) return null;
  const days = Array.isArray(sch.days) && sch.days.length ? sch.days : [0, 1, 2, 3, 4, 5, 6];
  for (let i = -1; i < 8; i++) {
    const at = min => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, min), d = at(0); if (!days.includes(d.getDay())) continue;
    const end = at(e + (e < s ? 1440 : 0)).getTime(); if (end <= now.getTime()) continue;
    const key = day(d), x = ex?.day === key ? ex : null, first = at(s).getTime(), start = first + (x?.shift || 0) * 60000;
    return { day: key, key: `${key}@${sch.start}`, first, start, end, shift: x?.shift || 0, skip: !!x?.skip, active: !x?.skip && start <= now.getTime() };
  }
  return null;
}
// Returns a deterministic window key (e.g. "2026-12-30@22:00") when `now` falls inside the schedule's window, or null.
export function scheduleWindowKey(sch, now = new Date(), ex = null) { const n = scheduleNext(sch, now, ex); return n?.active ? n.key : null; }
