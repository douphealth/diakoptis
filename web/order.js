// The line where one writes what one wants. It shows what it understood before anything happens.
import { flat, ideas, read } from './say.js';
import { affected, overlaps } from './planner.js';

const DAYS = [['Κυρ', 'Sun'], ['Δευ', 'Mon'], ['Τρί', 'Tue'], ['Τετ', 'Wed'], ['Πέμ', 'Thu'], ['Παρ', 'Fri'], ['Σάβ', 'Sat']];
export function makeOrder(x) {
  const { t, esc, I, usable, lives, clock } = x, box = document.querySelector('#order'); let lang = null, sig = '', now = null;
  const house = () => { const v = x.view(); return { devices: v.devices.filter(d => usable(d) && !d.twin && lives(d)), people: v.people || [], rooms: v.rooms || [], scenes: v.scenes || [], mine: v.mine }; };
  const input = () => box.querySelector('input'), dev = id => x.view().devices.find(d => d.id === id);

  function paint(on) {
    box.hidden = !on; if (!on) return;
    if (lang !== x.lang()) {
      lang = x.lang(); const old = input()?.value || '';
      box.innerHTML = `<form class="order"><span class="order-ico">${I.spark}</span><label class="sr" for="say">${esc(t(['Γράψε τι θέλεις', 'Write what you want']))}</label><input id="say" autocomplete="off" autocapitalize="none" enterkeyhint="go" maxlength="120" placeholder="${esc(t(['Γράψε: κλείσε το τάμπλετ σε 10 λεπτά', 'Write: close the tablet in 10 minutes']))}"><button class="order-x" type="button" data-order-x hidden aria-label="${esc(t(['Καθάρισε', 'Clear']))}">${I.x}</button><kbd>Ctrl K</kbd></form><div class="order-out" id="sayOut" aria-live="polite"></div>`;
      input().value = old; input().oninput = () => draw(true); input().onfocus = () => { box.classList.add('open'); draw(true); };
      input().onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); clear(); input().blur(); } };
      box.querySelector('form').onsubmit = e => { e.preventDefault(); if (now?.kind === 'net' && now.on === null) return; go(); }; draw(true);
    } else draw(false);
  }
  const clear = () => { if (input()) input().value = ''; box.classList.remove('open'); draw(true); };
  const count = n => t([n === 1 ? '1 συσκευή' : `${n} συσκευές`, n === 1 ? '1 device' : `${n} devices`]);
  // Devices that would really change: protected ones stay on unless one is called by its own name, and nobody closes the phone in their own hand.
  const real = (r, on) => { const l = r.ids.map(dev).filter(Boolean); return l.filter(d => (on ? (r.on === null || (r.minutes && !r.wait) || d.blocked) : d.id !== x.view().mine && (l.length === 1 || !d.protected))); };
  const long = m => m % 60 ? (m < 60 ? t([m === 1 ? '1 λεπτό' : `${m} λεπτά`, m === 1 ? '1 minute' : `${m} minutes`]) : t([`${Math.floor(m / 60)} ώρ. ${m % 60} λεπτά`, `${Math.floor(m / 60)} h ${m % 60} min`])) : t([m === 60 ? '1 ώρα' : `${m / 60} ώρες`, m === 60 ? '1 hour' : `${m / 60} hours`]);
  const day = at => { const d = new Date(at), n = new Date(), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - n.setHours(0, 0, 0, 0)) / 864e5); return days > 0 && d.getHours() >= 5 ? t([days === 1 ? 'αύριο ' : 'μεθαύριο ', days === 1 ? 'tomorrow ' : 'in two days ']) : ''; }, when = at => day(+at) + t(['στις ', 'at ']) + clock(+at);

  function look(r) {
    const words = input().value, word = w => (words.split(/\s+/).find(p => flat(p) === w) || w).replace(/[;,.!?]+$/, ''), swap = (w, by) => words.split(/(\s+)/).map(p => flat(p) === w ? by : p).join('');
    const act = (ico, head, sub, btns) => `<div class="order-do"><span class="order-do-ico">${ico}</span><div><b>${esc(head)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="order-btns">${btns}</div></div>`, note = (p, more = '') => `<p class="order-note">${esc(t(p))}</p>${more}`;
    const b = (k, p, c = '') => `<button class="mini-btn ${c}" type="button" data-order="${k}">${esc(t(p))}</button>`, pick = l => `<div class="order-ideas">${l.map(([s, n]) => `<button type="button" data-order-idea="${esc(s)}">${esc(n)}</button>`).join('')}</div>`;
    const shown = l => l.length && l.length < 4 ? l.map(d => t(d.name)).join(', ') : count(l.length);
    if (r.kind === 'net') {
      const l = real(r, r.on !== false), kept = r.on === false ? r.ids.length - l.length : 0, name = r.ids.length === 1 ? t(dev(r.ids[0])?.name || r.label) : t(r.label);
      if (r.on === null) return act(I.devices, name, [r.ids.length > 1 ? shown(l) : '', r.minutes ? long(r.minutes) : ''].filter(Boolean).join(' · '), (r.minutes && r.person?.limit?.on ? b('give', ['Δώσε', 'Give'], 'mint') : '') + b('open', r.minutes ? ['Άνοιξε για τόσο', 'Open for that long'] : ['Άνοιξε', 'Open'], r.minutes && r.person?.limit?.on ? '' : 'mint') + b('close', r.minutes ? ['Κλείσε για τόσο', 'Close for that long'] : ['Κλείσε', 'Close'], 'brick'));
      if (!l.length) return note(r.on ? ['Είναι ήδη ανοιχτά.', 'Already open.'] : r.ids.length === 1 && r.ids[0] === x.view().mine ? ['Αυτή είναι η συσκευή που κρατάς. Αν κλείσει, δεν θα μπορείς να την ανοίξεις από εδώ.', 'This is the device in your hand. If it closes, you could not open it again from here.'] : ['Αυτές είναι προστατευμένες και μένουν ανοιχτές. Γράψε το όνομα της μίας που θέλεις.', 'These are protected and stay on. Write the name of the one you mean.']);
      const already = r.on === false ? l.filter(d => d.blocked).length : 0, newly = r.on === false ? l.length - already : l.length;
      const who = [
        r.ids.length > 1 ? (r.on === false && already ? t([`${newly} νέες · ${already} ήδη σε παύση`, `${newly} new · ${already} already paused`]) : shown(l)) : '',
        kept ? t([kept === 1 ? '1 προστατευμένη μένει ανοιχτή' : `${kept} προστατευμένες μένουν ανοιχτές`, kept === 1 ? '1 protected stays on' : `${kept} protected stay on`]) : '',
      ];
      const time = r.on ? (r.wait ? t([`σε ${long(r.wait)}, ${when(r.begin)}`, `in ${long(r.wait)}, ${when(r.begin)}`]) : r.minutes ? t([`${long(r.minutes)}, κλείνει πάλι ${when(r.at)}`, `${long(r.minutes)}, closes again ${when(r.at)}`]) : '')
        : r.wait ? [t([`σε ${long(r.wait)}, ${when(r.begin)}`, `in ${long(r.wait)}, ${when(r.begin)}`]), r.minutes ? t([`ανοίγει ${when(r.at)}`, `opens ${when(r.at)}`]) : ''].filter(Boolean).join(' · ') : r.minutes ? t([`${long(r.minutes)}, ανοίγει ${when(r.at)}`, `${long(r.minutes)}, opens ${when(r.at)}`]) : t(['μέχρι να το ανοίξεις', 'until you open it']);
      return act(r.wait || (r.on && r.minutes) ? I.clock : r.on ? I.wifi : I.lock, t(r.on ? [`Ανοίγω: ${name}`, `Open: ${name}`] : [`Κλείνω: ${name}`, `Close: ${name}`]), [...who, time].filter(Boolean).join(' · '), b('go', r.wait ? ['Εντάξει', 'OK'] : r.on ? ['Άνοιξε', 'Open'] : ['Κλείσε', 'Close'], r.on ? 'mint' : 'brick'));
    }
    if (r.kind === 'plan') {
      const l = real(r, false);
      if (!l.length) return note(['Αυτές είναι προστατευμένες και μένουν ανοιχτές.', 'These are protected and stay on.']);
      const ids = new Set(l.map(d => d.id)), devices = x.view().devices || [];
      const clash = (x.view().schedules || []).find(o => o.enabled && overlaps(r, o) && affected(o.target, devices).some(d => ids.has(d.id)));
      const schedTxt = `${r.days.length === 7 ? t(['Κάθε μέρα', 'Every day']) : r.days.length === 5 ? t(['Καθημερινές', 'Weekdays']) : r.days.map(d => t(DAYS[d])).join(', ')}, ${r.start} – ${r.end} · ${shown(l)}`;
      const clashTxt = clash ? t([` · Συμπίπτει με «${clash.name}»`, ` · Overlaps “${clash.name}”`]) : '';
      return act(I.cal, t([`Πρόγραμμα: ${r.label[0]}`, `Schedule: ${r.label[1]}`]), schedTxt + clashTxt, b('go', ['Φτιάξ’ το', 'Create it'], 'brick'));
    }
    if (r.kind === 'give') return r.person.limit?.on ? act(I.clock, `${r.person.name}: +${long(r.minutes)}`, t(['Για σήμερα', 'For today']), b('go', ['Δώσε', 'Give'], 'mint')) : note([`${r.person.name}: δεν έχει όριο χρόνου, οπότε δεν χρειάζεται.`, `${r.person.name} has no time limit, so there is nothing to add.`]);
    if (r.kind === 'speed') return act(I.activity, t(['Μέτρηση ταχύτητας', 'Speed test']), t(['Έλεγχος λήψης, αποστολής και καθυστέρησης', 'Measure download, upload and latency']), b('go', ['Άνοιγμα', 'Open'], 'mint'));
    if (r.kind === 'scene') {
      const pool = affected(r.scene.target, x.view().devices || []).filter(d => d.online || d.blocked);
      const already = r.scene.mode === 'open' ? 0 : pool.filter(d => d.blocked).length;
      const newly = r.scene.mode === 'open' ? pool.filter(d => d.blocked).length : pool.length - already;
      const impact = r.scene.mode === 'open'
        ? (newly ? t([`Θα ανοίξουν ${newly} συσκευές`, `Will open ${newly} devices`]) : t(['Όλες είναι ήδη ανοιχτές', 'All are already open']))
        : newly && already ? t([`Θα κλείσουν ${newly} νέες · ${already} ήδη σε παύση`, `Will pause ${newly} new · ${already} already paused`])
        : newly ? t([`Θα κλείσουν ${newly === 1 ? '1 συσκευή' : `${newly} συσκευές`}`, `Will pause ${newly === 1 ? '1 device' : `${newly} devices`}`])
        : already ? t([`Και οι ${already} είναι ήδη σε παύση`, `All ${already} are already paused`]) : (r.scene.desc ? t(r.scene.desc) : '');
      return act(I.zap, t(r.scene.name), impact, b('go', ['Κάν’ το', 'Do it'], 'brick'));
    }
    if (r.kind === 'both') return note([`Ποιον εννοείς;`, `Which one do you mean?`], pick(r.people.map(p => [swap(r.word, p.name), p.name])));
    if (r.kind === 'mine') return note(['Δεν ξέρω ποιο είναι το δικό σου. Διάλεξέ το:', 'I do not know which one is yours. Pick it:'], pick(r.ids.map(dev).filter(Boolean).slice(0, 6).map(d => [(/^\s*(ά|α)νοι|^\s*open/i.test(words) ? t(['άνοιξε ', 'open ']) : t(['κλείσε ', 'close '])) + t(d.name), t(d.name)])));
    if (r.kind === 'word') return note([`Δεν ξέρω το «${word(r.word)}».${r.near ? ' Μήπως εννοείς:' : ' Γράψε το όνομα όπως το βλέπεις στην οθόνη.'}`, `I do not know “${word(r.word)}”.${r.near ? ' Did you mean:' : ' Write the name as you see it on the screen.'}`], r.near ? pick([[swap(r.word, r.near), r.near]]) : '');
    return note(r.kind === 'when' ? ['Δεν κατάλαβα την ώρα. Γράψε π.χ. «για 2 ώρες», «σε 10 λεπτά» ή «μέχρι τις 8». Το πολύ 2 μέρες.', 'I did not get the time. Write “for 2 hours”, “in 10 minutes” or “until 8”. Two days at most.']
      : r.kind === 'daily' ? ['Για κάθε μέρα χρειάζομαι και τις δύο ώρες: «κλείσε το τάμπλετ κάθε βράδυ από τις 10 μέχρι τις 7».', 'For every day I need both times: “close the tablet every night from 10 until 7”.']
      : r.kind === 'not' ? ['Γράψε τι θέλεις να γίνει, όχι τι να μη γίνει.', 'Write what should happen, not what should not.']
      : r.kind === 'who' ? ['Σε ποιον; Γράψε και το όνομα, π.χ. «Νίκος +30».', 'For whom? Write the name too, e.g. “Nick +30”.']
      : r.kind === 'none' ? [`Δεν βρήκα συσκευή για: ${r.label[0]}.`, `No device found for: ${r.label[1]}.`]
      : r.kind === 'which' ? (r.on ? ['Τι να ανοίξω;', 'What should I open?'] : ['Τι να κλείσω; Μια συσκευή, ένα δωμάτιο ή ένα άτομο.', 'What should I close? A device, a room or a person.']) : ['Γράψε «κλείσε» ή «άνοιξε» και το όνομα.', 'Write “close” or “open” and a name.']);
  }
  function draw(fresh) {
    const i = input(), out = box.querySelector('#sayOut'); if (!i) return; const typed = i.value.trim(), h = house(); box.querySelector('[data-order-x]').hidden = !typed;
    now = typed ? (/^(?:speed\s*test|speedtest|τεστ\s+ταχυτητασ|μετρηση\s+ταχυτητασ|ταχυτητα(?:\s+ιντερνετ)?)$/.test(flat(typed)) ? { kind: 'speed' } : read(typed, h)) : null; let html = '';
    if (typed) html = look(now); else if (box.classList.contains('open')) html = `<div class="order-ideas">${ideas(h, x.lang()).map(s => `<button type="button" data-order-idea="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
    if (html !== sig || fresh) { if (html !== sig) { const f = out.contains(document.activeElement) && document.activeElement.dataset.order; out.innerHTML = html; if (f) out.querySelector(`[data-order="${f}"]`)?.focus(); } sig = html; }
  }
  async function go(on = null) {
    const r = now; if (!r) return; const done = () => { clear(); input().blur(); };
    if (r.kind === 'net') {
      const way = on ?? r.on, l = real(r, way); if (way === null || !l.length) return; done(); const ids = l.map(d => d.id), force = l.length === 1;
      if (way) return r.wait ? x.put(ids, false, { minutes: r.wait, force: true }) : r.minutes ? x.openFor(ids, r.minutes) : x.put(ids, true, { force });
      return r.wait ? x.closeIn(ids, r.wait, r.minutes) : x.put(ids, false, { minutes: r.minutes, force });
    }
    if (r.kind === 'plan') { const l = real(r, false); if (!l.length) return; done(); return x.plan({ name: t(r.label).slice(0, 40), days: r.days, start: r.start, end: r.end, target: r.whole ? { all: true } : r.person && r.ids.length === house().devices.filter(d => d.owner === r.person.id).length ? { people: [r.person.id] } : { ids: l.map(d => d.id) } }); }
    if (r.kind === 'give' && r.person.limit?.on) { done(); return x.give(r.person.id, r.minutes); }
    if (r.kind === 'speed') { done(); return x.openSpeed?.(); }
    if (r.kind === 'scene') { done(); return x.scene(r.scene.id); }
  }
  function click(s) {
    if ('orderX' in s) { clear(); input().focus(); return true; }
    if (s.orderIdea) { input().value = s.orderIdea; draw(true); input().focus(); return true; }
    if (s.order === 'give') { const r = now; clear(); input().blur(); x.give(r.person.id, r.minutes); return true; }
    if (s.order) { go(s.order === 'open' ? true : s.order === 'close' ? false : null); return true; }
    return false;
  }
  document.addEventListener('pointerdown', e => { if (box.classList.contains('open') && !box.contains(e.target) && !input()?.value.trim()) { box.classList.remove('open'); draw(true); } });
  return { paint, click, focus() { input()?.focus(); input()?.select(); } };
}
