// What will happen by itself in the next hours, and why something is closed right now. Only reads what the program says.
const DAY = 864e5, same = (a, b) => Math.abs(a - b) < 60000;
const names = l => l.length > 2 ? [`${l.length} συσκευές`, `${l.length} devices`] : [0, 1].map(i => l.map(d => d.name[i]).join(', '));

export function comes(v, now = Date.now()) {
  const out = [], put = (kind, at, d, more = {}) => { const o = out.find(x => x.kind === kind && same(x.at, at) && !x.sid && !x.pid); if (o) o.list.push(d); else out.push({ kind, at, list: [d], ...more }); };
  for (const d of v.devices || []) {
    if (d.twin || d.kind === 'router') continue;
    if (d.blocked && d.until > now) put('open', d.until, d);
    else if (!d.blocked && d.end?.at > now) put(d.end.free ? 'back' : 'close', d.end.at, d);
  }
  for (const s of v.schedules || []) {
    const n = s.next; if (!s.enabled || !n) continue;
    if (s.activeNow) out.push({ kind: 'sched-end', at: n.end, sid: s.id, name: s.name, list: [] });
    else if (n.start - now < DAY * .75) out.push({ kind: n.skip ? 'sched-skip' : 'sched', at: n.start, sid: s.id, name: s.name, shift: n.shift || 0, list: [] });
  }
  for (const p of v.people || []) { const T = p.time; if (T && T.active && T.left > 0 && !T.free && !T.pass) out.push({ kind: 'limit', at: now + T.left * 60000, pid: p.id, name: p.name, about: true, list: [] }); }
  for (const o of out) { o.ids = o.list.map(d => d.id); o.names = o.name ? [o.name, o.name] : names(o.list); }
  return out.sort((a, b) => a.at - b.at);
}

// The words for one line of the list: what, in the language pair of the screen.
export const LINE = {
  open: n => [`Ανοίγει: ${n[0]}`, `Opens: ${n[1]}`], back: n => [`Κλείνει πάλι: ${n[0]}`, `Closes again: ${n[1]}`], close: n => [`Κλείνει: ${n[0]}`, `Closes: ${n[1]}`],
  sched: n => [`Αρχίζει «${n[0]}»`, `“${n[1]}” starts`], 'sched-skip': n => [`Δεν ισχύει απόψε «${n[0]}»`, `“${n[1]}” is skipped this once`], 'sched-end': n => [`Τελειώνει «${n[0]}»`, `“${n[1]}” ends`], limit: n => [`${n[0]}: τελειώνει ο χρόνος`, `${n[1]}: time runs out`],
};

// One honest sentence about a closed device: who closed it, when, and when it opens. `clock` writes a time.
export function deviceResume(d, v, clock, now = Date.now()) {
  if (!d?.blocked) return null;
  if (d.until > 0) return { kind: 'timer', at: d.until, label: clock(d.until) };
  const by = String(d.schedBy || '');
  if (by.startsWith('limit:')) {
    const t = new Date(now); t.setHours(5, 0, 0, 0); if (t.getTime() <= now) t.setDate(t.getDate() + 1);
    return { kind: 'limit', at: t.getTime(), label: '05:00' };
  }
  const s = by && v?.schedules?.find(x => x.id === by);
  if (s) return { kind: 'schedule', at: s.next?.end || 0, label: s.end, name: s.name };
  return null;
}

// One shared closing/resume description for a room or person, matching each device's own rule.
export function groupResume(cutDevices, v, clock, now = Date.now()) {
  if (!cutDevices?.length) return null;
  const list = cutDevices.map(d => deviceResume(d, v, clock, now));
  if (list.some(x => !x)) return ['Κλειστό μέχρι να το ανοίξεις', 'Closed until you open it'];
  if (list.every(x => x.kind === 'limit')) return ['Τελείωσε ο χρόνος για σήμερα', 'Time is up for today'];
  const labels = new Set(list.map(x => x.label));
  if (labels.size === 1) {
    const lbl = list[0].label;
    return list.every(x => x.kind === 'schedule')
      ? [`Από το πρόγραμμα, ως ${lbl}`, `By schedule, until ${lbl}`]
      : [`Κλειστό ως ${lbl}`, `Closed until ${lbl}`];
  }
  const dated = list.filter(x => x.at > 0).sort((a, b) => a.at - b.at);
  const first = dated[0] || list[0];
  return [`Κλειστό ως ${first.label}`, `Closed until ${first.label}`];
}

export function why(d, v, clock, now = Date.now()) {
  if (!d.blocked) return d.end?.at > now ? (d.end.free ? [`Ανοιχτό ως τις ${clock(d.end.at)}. Μετά κλείνει πάλι.`, `Open until ${clock(d.end.at)}, then it closes again.`] : [`Ανοιχτό. Κλείνει μόνο του στις ${clock(d.end.at)}.`, `Open. Closes by itself at ${clock(d.end.at)}.`]) : ['Ανοιχτό. Πάτησε για να το κλείσεις.', 'On. Press to close it.'];
  const by = String(d.schedBy || '');
  if (d.guardBlocked) return ['Κλειδώθηκε έξω, γιατί δεν τη γνωρίζω. Άνοιξέ τη μόνο αν ξέρεις ποιανού είναι.', 'Locked out because it is unknown. Open it only if you know whose it is.'];
  if (by.startsWith('limit:')) { const p = v.people?.find(x => x.id === by.slice(6)); return [`Τελείωσε ο χρόνος${p ? ' (' + p.name + ')' : ''} για σήμερα. Ανοίγει μόνο του στις 5 το πρωί.`, `Time is up for today${p ? ' (' + p.name + ')' : ''}. It opens by itself at 5 in the morning.`]; }
  const s = by && v.schedules?.find(x => x.id === by); if (s) return [`Το έκλεισε το πρόγραμμα «${s.name}». Ανοίγει μόνο του στις ${s.end}.`, `Closed by the schedule “${s.name}”. It opens by itself at ${s.end}.`];
  const far = now - d.cutAt > DAY * .8, day = x => new Date(d.cutAt).toLocaleDateString(x, { day: 'numeric', month: 'long' }), from = d.cutAt ? (far ? [` από ${day('el-GR')}`, ` since ${day('en-GB')}`] : [` από τις ${clock(d.cutAt)}`, ` since ${clock(d.cutAt)}`]) : ['', ''];
  return d.until ? [`Κλειστό${from[0]}. Ανοίγει μόνο του στις ${clock(d.until)}.`, `Closed${from[1]}. It opens by itself at ${clock(d.until)}.`] : [`Κλειστό${from[0]}, μέχρι να το ανοίξεις.`, `Closed${from[1]}, until you open it.`];
}
