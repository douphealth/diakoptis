// The same pure decision used immediately before execution and in the read-only rehearsal.
// Drivers decide which devices match their topology; this function never calls a driver.
export function planScene(sc, rows, selected, now, clock = new Date(now)) {
  const on = sc.mode === 'open', ids = new Set(selected);
  let minutes = on ? 0 : Number(sc.minutes) || 0;
  if (!on && sc.untilHour != null) {
    const next = new Date(clock); next.setHours(sc.untilHour, 0, 0, 0);
    if (next <= clock) next.setDate(next.getDate() + 1);
    minutes = Math.max(1, Math.round((next - clock) / 60000));
  }
  const until = minutes ? now + minutes * 60000 : 0;
  const named = new Set(sc.target?.ids || []);
  const details = rows.map(d => {
    let reason;
    if (!ids.has(d.id)) reason = d.protected ? 'protected' : d.selfExcluded ? 'controller' : 'outside';
    else if (on) reason = d.canOpen ? (d.guard && !named.has(d.id) ? 'guard' : 'open') : 'unchanged';
    else if (d.cut && !d.schedBy && (!d.until || (until > 0 && d.until >= until))) reason = 'longer';
    else reason = d.cut ? 'update' : 'pause';
    return { id: d.id, name: d.name || [d.id,d.id], reason, scheduled: !!d.schedBy, tv: !on && !!sc.shutTvs && !!d.pairedTv, until: d.until || 0 };
  });
  const willChange = r => ['open','update','pause'].includes(r.reason);
  // Bulk pause never includes a protected device, even if it is named explicitly (net/close guard).
  if (!on && details.filter(willChange).length > 1) {
    const protectedIds = new Set(rows.filter(d => d.protected).map(d => d.id));
    for (const r of details) if (willChange(r) && protectedIds.has(r.id)) r.reason = 'protected';
  }
  const targets = details.filter(willChange).map(r=>r.id);
  return { on, minutes, until, rows: details, targets, newly: details.filter(r=>r.reason==='pause').length,
    already: details.filter(r=>['longer','update'].includes(r.reason)).length, kept: details.filter(r=>r.reason==='longer').length };
}
