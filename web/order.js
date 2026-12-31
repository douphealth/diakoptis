// The line where one writes what one wants. It shows what it understood before anything happens.
import { flat, ideas, read } from './say.js';

export function makeOrder(x) {
  const { t, esc, I, usable, lives, say, clock } = x, box = document.querySelector('#order'); let lang = null, sig = '', now = null;
  const house = () => { const v = x.view(); return { devices: v.devices.filter(d => usable(d) && !d.twin && lives(d)), people: v.people || [], rooms: v.rooms || [], scenes: v.scenes || [] }; };
  const input = () => box.querySelector('input');

  function paint(on) {
    box.hidden = !on; if (!on) return;
    if (lang !== x.lang()) {
      lang = x.lang(); const old = input()?.value || '';
      box.innerHTML = `<form class="order"><span class="order-ico">${I.spark}</span><label class="sr" for="say">${esc(t(['Γράψε τι θέλεις', 'Write what you want']))}</label><input id="say" autocomplete="off" autocapitalize="none" enterkeyhint="go" maxlength="120" placeholder="${esc(t(['Γράψε: κλείσε το τάμπλετ για 1 ώρα', 'Write: close the tablet for 1 hour']))}"><button class="order-x" type="button" data-order-x hidden aria-label="${esc(t(['Καθάρισε', 'Clear']))}">${I.x}</button><kbd>Ctrl K</kbd></form><div class="order-out" id="sayOut" aria-live="polite"></div>`;
      input().value = old; input().oninput = () => draw(true); input().onfocus = () => { box.classList.add('open'); draw(true); };
      input().onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); clear(); input().blur(); } };
      box.querySelector('form').onsubmit = e => { e.preventDefault(); if (now?.kind === 'net' && now.on === null) return; go(); }; draw(true);
    } else draw(false);
  }
  const clear = () => { if (input()) input().value = ''; box.classList.remove('open'); draw(true); };
  const count = n => t([n === 1 ? '1 συσκευή' : `${n} συσκευές`, n === 1 ? '1 device' : `${n} devices`]);
  // Devices that would really change: protected ones stay on unless one is called by its own name.
  const real = (r, on) => { const v = x.view(), l = r.ids.map(id => v.devices.find(d => d.id === id)).filter(Boolean); return l.filter(d => (on || (d.id !== v.mine && (l.length === 1 || !d.protected)))); };
  const long = m => m % 60 ? (m < 60 ? t([`${m} λεπτά`, `${m} minutes`]) : t([`${Math.floor(m / 60)} ώρ. ${m % 60} λεπτά`, `${Math.floor(m / 60)} h ${m % 60} min`])) : t([m === 60 ? '1 ώρα' : `${m / 60} ώρες`, m === 60 ? '1 hour' : `${m / 60} hours`]);

  function look(r) {
    const word = w => (input().value.split(/\s+/).find(p => flat(p) === w) || w).replace(/[;,.!?]+$/, '');
    const act = (ico, head, sub, btns) => `<div class="order-do"><span class="order-do-ico">${ico}</span><div><b>${esc(head)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="order-btns">${btns}</div></div>`, note = p => `<p class="order-note">${esc(t(p))}</p>`;
    const b = (k, p, c = '') => `<button class="mini-btn ${c}" type="button" data-order="${k}">${esc(t(p))}</button>`;
    if (r.kind === 'net') {
      const shown = l => l.length && l.length < 4 ? l.map(d => t(d.name)).join(', ') : count(l.length), what = t(r.label), l = real(r, r.on !== false), kept = r.on === false ? r.ids.length - l.length : 0, name = r.ids.length === 1 ? t(x.view().devices.find(d => d.id === r.ids[0]).name) : what;
      if (r.on === null) return act(I.devices, name, r.ids.length > 1 ? shown(l) : '', b('open', ['Άνοιξε', 'Open'], 'mint') + b('close', ['Κλείσε', 'Close'], 'brick'));
      if (!l.length) return note(['Αυτές είναι προστατευμένες και μένουν ανοιχτές. Γράψε το όνομα της μίας που θέλεις.', 'These are protected and stay on. Write the name of the one you mean.']);
      const sub = [r.ids.length > 1 ? shown(l) : '', kept ? t([`${kept} μένουν ανοιχτές`, `${kept} stay on`]) : '', r.on ? '' : r.minutes ? t([`${r.minutes < 1440 ? long(r.minutes) : 'μία μέρα'}, ανοίγει στις ${clock(+r.at)}`, `${long(r.minutes)}, opens at ${clock(+r.at)}`]) : t(['μέχρι να το ανοίξεις', 'until you open it'])].filter(Boolean).join(' · ');
      return act(r.on ? I.wifi : I.lock, t(r.on ? [`Ανοίγω: ${name}`, `Open: ${name}`] : [`Κλείνω: ${name}`, `Close: ${name}`]), sub, b('go', r.on ? ['Άνοιξε', 'Open'] : ['Κλείσε', 'Close'], r.on ? 'mint' : 'brick'));
    }
    if (r.kind === 'give') return r.person.limit?.on ? act(I.clock, `${r.person.name}: +${long(r.minutes)}`, t(['Για σήμερα', 'For today']), b('go', ['Δώσε', 'Give'], 'mint')) : note([`${r.person.name}: δεν έχει όριο χρόνου, οπότε δεν χρειάζεται.`, `${r.person.name} has no time limit, so there is nothing to add.`]);
    if (r.kind === 'scene') return act(I.zap, t(r.scene.name), r.scene.desc ? t(r.scene.desc) : '', b('go', ['Κάν’ το', 'Do it'], 'brick'));
    return note(r.kind === 'word' ? [`Δεν ξέρω το «${word(r.word)}». Γράψε το όνομα όπως το βλέπεις στην οθόνη.`, `I do not know “${word(r.word)}”. Write the name as you see it on the screen.`]
      : r.kind === 'when' ? ['Δεν κατάλαβα την ώρα. Γράψε π.χ. «για 2 ώρες» ή «μέχρι τις 8». Το πολύ 24 ώρες.', 'I did not get the time. Write “for 2 hours” or “until 8”. 24 hours at most.']
      : r.kind === 'who' ? ['Σε ποιον; Γράψε και το όνομα, π.χ. «Νίκος +30».', 'For whom? Write the name too, e.g. “Nick +30”.']
      : r.kind === 'none' ? [`Δεν βρήκα συσκευή για: ${r.label[0]}.`, `No device found for: ${r.label[1]}.`]
      : r.kind === 'which' ? (r.on ? ['Τι να ανοίξω;', 'What should I open?'] : ['Τι να κλείσω; Μια συσκευή, ένα δωμάτιο ή ένα άτομο.', 'What should I close? A device, a room or a person.']) : ['Γράψε «κλείσε» ή «άνοιξε» και το όνομα.', 'Write “close” or “open” and a name.']);
  }
  function draw(fresh) {
    const i = input(), out = box.querySelector('#sayOut'); if (!i) return; const typed = i.value.trim(), h = house(); box.querySelector('[data-order-x]').hidden = !typed;
    now = typed ? read(typed, h) : null; let html = '';
    if (typed) html = look(now); else if (box.classList.contains('open')) html = `<div class="order-ideas">${ideas(h, x.lang()).map(s => `<button type="button" data-order-idea="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
    if (html !== sig || fresh) { if (html !== sig) { const f = out.contains(document.activeElement) && document.activeElement.dataset.order; out.innerHTML = html; if (f) out.querySelector(`[data-order="${f}"]`)?.focus(); } sig = html; }
  }
  async function go(on = null) {
    const r = now; if (!r) return;
    if (r.kind === 'net') { const way = on ?? r.on, l = real(r, way); if (way === null || !l.length) return; clear(); input().blur(); return x.put(l.map(d => d.id), way, { minutes: way ? 0 : r.minutes, force: l.length === 1 }); }
    if (r.kind === 'give' && r.person.limit?.on) { clear(); input().blur(); return x.give(r.person.id, r.minutes); }
    if (r.kind === 'scene') { clear(); input().blur(); return x.scene(r.scene.id); }
  }
  function click(s) {
    if ('orderX' in s) { clear(); input().focus(); return true; }
    if (s.orderIdea) { input().value = s.orderIdea; draw(true); input().focus(); return true; }
    if (s.order) { go(s.order === 'open' ? true : s.order === 'close' ? false : null); return true; }
    return false;
  }
  document.addEventListener('pointerdown', e => { if (box.classList.contains('open') && !box.contains(e.target) && !input()?.value.trim()) { box.classList.remove('open'); draw(true); } });
  return { paint, click, focus() { input()?.focus(); input()?.select(); } };
}
