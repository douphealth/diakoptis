import { parseHHMM, scheduleNext } from './when.js';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAYS = [['Κυρ', 'Sun'], ['Δευ', 'Mon'], ['Τρί', 'Tue'], ['Τετ', 'Wed'], ['Πέμ', 'Thu'], ['Παρ', 'Fri'], ['Σάβ', 'Sat']];
const SHORT = [['Κυ', 'Su'], ['Δε', 'Mo'], ['Τρ', 'Tu'], ['Τε', 'We'], ['Πε', 'Th'], ['Πα', 'Fr'], ['Σα', 'Sa']];
const presets = [
  [['Κάθε μέρα', 'Every day'], DAY_ORDER],
  [['Δευ–Παρ', 'Mon–Fri'], [1, 2, 3, 4, 5]],
  [['Σάβ–Κυρ', 'Sat–Sun'], [6, 0]],
];
const sameDays = (days, set) => days.length === set.length && set.every(day => days.includes(day));
const minutes = s => (parseHHMM(s.end) - parseHHMM(s.start) + 1440) % 1440;

// Compare weekly windows, including the part of Sunday night that belongs to Monday.
export function overlaps(a, b) {
  const starts = s => s.days.map(day => day * 1440 + parseHHMM(s.start));
  return starts(a).some(x => starts(b).some(y => [-10080, 0, 10080].some(offset =>
    x < y + offset + minutes(b) && y + offset < x + minutes(a))));
}

export function affected(target, devices) {
  if (!target) return [];
  return devices.filter(d => !d.fixed && !d.behind && !d.twin && d.kind !== 'router' &&
    (target.ids?.includes(d.id) || !d.protected && (target.all || target.kinds?.includes(d.kind) ||
     target.rooms?.includes(d.room) || d.owner && target.people?.includes(d.owner))));
}

const timestamp = (at, lang) => new Date(at).toLocaleString(lang ? 'en-GB' : 'el-GR', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
export function makePlanner({ t, esc, lang, view, I, show, xBtn, wire, say, wrong }, { scopeHtml, scopeLive, shut }) {
  const words = s => esc(t(s));
  const dayText = days => {
    const preset = presets.find(([, set]) => sameDays(days, set));
    return preset ? t(preset[0]) : DAY_ORDER.filter(d => days.includes(d)).map(d => t(DAYS[d])).join(', ');
  };
  function span(s) {
    const x = parseHHMM(s.start), y = parseHHMM(s.end);
    if (x == null || y == null || x === y) return '';
    const segment = (a, b) => `<i style="left:${a/14.4}%;width:${(b-a)/14.4}%"></i>`;
    return `<div class="day-track" aria-hidden="true">${x < y ? segment(x, y) : segment(0, y) + segment(x, 1440)}</div>`;
  }
  function card(s, target, tonight) {
    const id = esc(s.id);
    const state = !s.enabled ? ['Σε παύση', 'Paused'] : s.activeNow ? ['Σε ισχύ', 'In effect'] : null;
    const tomorrow = parseHHMM(s.start) > parseHHMM(s.end);
    const count = affected(s.target, view().devices).length;
    const preset = presets.find(([, set]) => sameDays(s.days, set));
    const pills = `<div class="day-pills" role="img" aria-label="${esc(dayText(s.days))}">${DAY_ORDER.map(d => `<span class="${s.days.includes(d) ? 'on' : ''}" aria-hidden="true">${esc(t(SHORT[d]))}</span>`).join('')}${preset ? `<small>${words(preset[0])}</small>` : ''}</div>`;
    return `<article class="sched-card ${s.activeNow ? 'is-live' : !s.enabled ? 'is-disabled' : ''}">
      <div class="sched-top"><div><b>${esc(s.name)} ${state ? `<span class="bdg ${s.activeNow ? 'b-live' : 'b-tm'}">${s.activeNow ? '<i class="live-dot" aria-hidden="true"></i>' : ''}${words(state)}</span>` : ''}</b>
      <div class="sched-time">${esc(s.start)} – ${esc(s.end)} ${tomorrow ? `<small>${words(['επόμενης μέρας', 'next day'])}</small>` : ''}</div></div>
      <button class="sw" type="button" role="switch" aria-checked="${!!s.enabled}" data-sched-tog="${id}" aria-label="${esc(s.name)}"></button></div>
      ${span(s)}
      ${pills}
      <div class="sched-meta">${esc(target)}${s.shutTvs ? ' · ' + words(['Σβήνει και την TV', 'Also turns TVs off']) : ''}</div>
      ${tonight}
      <div class="plan-controls"><small>${words(count === 1 ? ['1 συσκευή', '1 device'] : [`${count} συσκευές`, `${count} devices`])}</small>
        <button class="mini-btn" type="button" data-sched-edit="${id}">${I.edit} ${words(['Αλλαγή', 'Edit'])}</button>
        <button class="mini-btn" type="button" data-sched-del="${id}" aria-label="${words(['Διαγραφή ', 'Delete ']) + esc(s.name)}">${I.trash}</button></div>
    </article>`;
  }

  function edit(id, draft = {}) {
    const original = id && view().schedules.find(s => s.id === id);
    const initial = original || draft;
    const tg = initial.target || { ids: [] };
    const days = new Set(initial.days || DAY_ORDER);
    show(`<header class="plain"><div><h2>${words(original ? ['Αλλαγή προγράμματος', 'Edit schedule'] : ['Νέο πρόγραμμα', 'New schedule'])}</h2></div>${xBtn()}</header>
      <form id="schForm">
        <div class="two">
          <label class="field">${words(['Παύση στις', 'Pause at'])}<input id="schStart" type="time" required value="${esc(initial.start || '22:00')}"></label>
          <label class="field">${words(['Επαναφορά στις', 'Resume at'])}<input id="schEnd" type="time" required value="${esc(initial.end || '07:00')}"></label>
        </div>
        <div id="schPreview" aria-live="polite"></div>
        <fieldset><legend>${words(['Ποιες μέρες ξεκινά η παύση;', 'Which days does the pause start?'])}</legend>
          <div class="mini-seg">${presets.map(([n], i) => `<button type="button" data-days="${i}">${words(n)}</button>`).join('')}</div>
          <div class="week-pick">${DAY_ORDER.map(d => `<label><input type="checkbox" name="dy" value="${d}" ${days.has(d) ? 'checked' : ''}><span>${words(DAYS[d])}</span></label>`).join('')}</div>
        </fieldset>
        <div>${scopeHtml('schScope', tg)}</div>
        <div class="field"><label for="schName">${words(['Όνομα (προαιρετικό)', 'Name (optional)'])}</label><input id="schName" maxlength="40" value="${esc(initial.name || '')}"></div>
        <label class="check" id="tvChoice"><input type="checkbox" id="schTv" ${initial.shutTvs ? 'checked' : ''}>${words(['Σβήσε και τις συνδεδεμένες τηλεοράσεις', 'Also turn paired TVs off'])}</label>
        <button class="btn">${words(['Αποθήκευση προγράμματος', 'Save schedule'])}</button>
      </form>`);
    const form = document.getElementById('schForm');
    const get = name => form.querySelector('#' + name);
    const target = scopeLive('schScope', tg);
    const choices = [...form.querySelectorAll('input[name=dy]')];
    const buttons = [...form.querySelectorAll('[data-days]')];
    const submit = form.querySelector('.btn');
    const read = () => ({
      id: original?.id, enabled: initial.enabled !== false,
      days: choices.filter(c => c.checked).map(c => +c.value),
      start: get('schStart').value, end: get('schEnd').value, target: target(),
    });
    function update() {
      const s = read(), devices = view().devices, list = affected(s.target, devices);
      const tv = s.target?.all || s.target?.kinds?.some(k => ['tv', 'box'].includes(k)) || list.some(d => d.power || ['tv', 'box'].includes(d.kind));
      get('tvChoice').hidden = !tv && !initial.shutTvs;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sameDays(s.days, presets[i][1]))));
      const issue = !s.start || !s.end || s.start === s.end ? ['Διάλεξε δύο διαφορετικές ώρες.', 'Choose two different times.']
        : !s.days.length ? ['Διάλεξε τουλάχιστον μία μέρα.', 'Choose at least one day.']
        : !s.target ? ['Διάλεξε ποιες συσκευές θα κάνουν παύση.', 'Choose which devices to pause.'] : null;
      submit.disabled = !!issue;
      const preview = get('schPreview');
      const fallback = `${dayText(s.days)} · ${s.start}–${s.end}`.slice(0, 40);
      get('schName').placeholder = fallback;
      if (issue) { preview.textContent = t(issue); return; }
      const n = scheduleNext({ ...s, enabled: true }, new Date(view().at || Date.now()));
      const next = n.active ? t(['Από τώρα', 'Starting now']) : timestamp(n.start, lang());
      const nextWindow = `${next} → ${timestamp(n.end, lang())}`;
      const ids = new Set(list.map(d => d.id));
      const overlap = s.enabled && view().schedules.find(other => other.id !== s.id && other.enabled &&
        overlaps(s, other) && affected(other.target, devices).some(d => ids.has(d.id)));
      const names = list.slice(0, 3).map(d => t(d.name)).join(', ') + (list.length > 3 ? ' +' + (list.length - 3) : '');
      const warning = overlap ? t([`Συμπίπτει με το «${overlap.name}». Οι κοινές συσκευές μένουν σε παύση όσο ισχύει κάποιο από τα δύο.`, `Overlaps “${overlap.name}”. Shared devices stay paused while either schedule applies.`]) : '';
      const note = list.some(d => d.protected) ? t(['Έχεις επιλέξει προστατευμένη συσκευή ονομαστικά.', 'You selected a protected device by name.']) : '';
      preview.innerHTML = `<b>${s.enabled ? esc(nextWindow) : words(['Θα μείνει ανενεργό', 'Will stay disabled'])}</b>
        ${span(s)}<span>${esc(names || t(['Δεν αντιστοιχεί ακόμα σε καμία συσκευή.', 'No devices match yet.']))}</span>
        ${warning || note ? `<strong>${esc([warning, note].filter(Boolean).join(' '))}</strong>` : ''}`;
      return { ...s, name: get('schName').value.trim() || fallback, shutTvs: !get('tvChoice').hidden && get('schTv').checked };
    }
    for (const [i, btn] of buttons.entries()) btn.onclick = () => {
      for (const c of choices) c.checked = presets[i][1].includes(+c.value);
      update();
    };
    form.oninput = update;
    form.onchange = update;
    update();
    form.onsubmit = async e => {
      e.preventDefault();
      const schedule = update();
      if (!schedule) return;
      submit.disabled = true;
      try {
        await wire().act('saveSchedule', { schedule });
        if (form.isConnected) shut();
        say(t(schedule.enabled ? ['Το πρόγραμμα είναι έτοιμο.', 'The schedule is ready.'] : ['Αποθηκεύτηκε σε παύση.', 'Saved as paused.']));
      } catch (x) { submit.disabled = false; say(wrong(x)); }
    };
  }
  function rhythm(schedules, devices) {
    const active = (schedules || []).filter(s => s.enabled && parseHHMM(s.start) != null && parseHHMM(s.end) != null && s.start !== s.end);
    const prot = (devices || []).filter(d => d.protected && !d.twin && d.kind !== 'router' && !d.fixed);
    if (!active.length && !prot.length) return '';
    const colors = ['c0', 'c1', 'c2', 'c3'];
    const conflicts = [];
    for (let i = 0; i < active.length; i++) {
      const aIds = new Set(affected(active[i].target, devices).map(d => d.id));
      for (let j = i + 1; j < active.length; j++) {
        if (!overlaps(active[i], active[j])) continue;
        const shared = affected(active[j].target, devices).filter(d => aIds.has(d.id));
        if (shared.length) conflicts.push([active[i].name, active[j].name, shared.length]);
      }
    }
    const barsFor = dayIdx => {
      const segs = [];
      active.forEach((s, idx) => {
        const a = parseHHMM(s.start), b = parseHHMM(s.end), cls = colors[idx % colors.length];
        const prev = (dayIdx + 6) % 7;
        if (a < b) {
          if (s.days.includes(dayIdx)) segs.push(`<i class="${cls}" style="left:${(a / 14.4).toFixed(2)}%;width:${((b - a) / 14.4).toFixed(2)}%" title="${esc(`${s.name}: ${s.start}–${s.end}`)}"></i>`);
        } else {
          if (s.days.includes(dayIdx)) segs.push(`<i class="${cls}" style="left:${(a / 14.4).toFixed(2)}%;width:${((1440 - a) / 14.4).toFixed(2)}%" title="${esc(`${s.name}: ${s.start}–24:00`)}"></i>`);
          if (s.days.includes(prev)) segs.push(`<i class="${cls}" style="left:0%;width:${(b / 14.4).toFixed(2)}%" title="${esc(`${s.name}: 00:00–${s.end}`)}"></i>`);
        }
      });
      return segs.join('');
    };
    const legend = active.map((s, idx) => `<span class="rhy-leg"><i class="${colors[idx % colors.length]}"></i>${esc(s.name)} <small>${esc(s.start)}–${esc(s.end)}</small></span>`).join('');
    const protText = prot.length ? `<div class="rhy-prot">${I.shield}<span>${words(['Προστατευμένες (μένουν ανοιχτές): ', 'Protected (stay online): '])}<b>${esc(prot.slice(0, 4).map(d => t(d.name)).join(', ') + (prot.length > 4 ? ` +${prot.length - 4}` : ''))}</b></span></div>` : '';
    const conflictText = conflicts.length ? `<div class="rhy-warn" role="status">${I.alert}<span>${esc(conflicts.map(([a, b, n]) => t([`Σύμπτωση «${a}» & «${b}» (${n === 1 ? '1 κοινή συσκευή' : `${n} κοινές συσκευές`} μένουν σε παύση όσο ισχύει κάποιο από τα δύο).`, `Overlap “${a}” & “${b}” (${n === 1 ? '1 shared device stays' : `${n} shared devices stay`} paused while either applies).`])).join(' '))}</span></div>` : '';
    return `<section class="rhythm-card" aria-label="${words(['Εβδομαδιαίος ρυθμός οικογένειας', 'Weekly family rhythm'])}">
      <div class="rhy-head"><b>${words(['Εβδομαδιαίος ρυθμός οικογένειας', 'Weekly family rhythm'])}</b><span>${words(['00:00 – 24:00', '00:00 – 24:00'])}</span></div>
      ${active.length ? `<div class="rhy-grid">${DAY_ORDER.map(d => `<div class="rhy-row"><span class="rhy-day">${words(DAYS[d])}</span><div class="rhy-track">${barsFor(d)}</div></div>`).join('')}</div><div class="rhy-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div><div class="rhy-legs">${legend}</div>` : ''}
      ${conflictText}${protText}
    </section>`;
  }

  return { card, edit, rhythm };
}
