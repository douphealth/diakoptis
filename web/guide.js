// The first two minutes: who lives here, whose is each device, and how much time the children have.
import { COLORS, LADDER, long, ring } from './family.js';

const NAMES = [['Μαμά', 'Mum'], ['Μπαμπάς', 'Dad'], ['Εγώ', 'Me']];
const PERSONAL = new Set(['phone', 'tablet', 'watch', 'unknown']);
const KINDS = ['phone', 'tablet', 'computer', 'tv', 'box', 'console', 'speaker', 'camera', 'printer', 'thing'];

export function makeGuide(x) {
  const { t, esc, I, show, xBtn, say, wrong, usable, lives, art, status, ROOM, KIND } = x, sheet = document.querySelector('#sheet');
  let g = null; const act = (a, b) => x.wire().act(a, b), people = () => x.view().people || [];
  // Whatever has an owner, or was said to be shared, is in its place.
  const all = () => x.view().devices.filter(d => usable(d) && !d.twin && lives(d) && !d.still), left = () => all().filter(d => !d.owner && !d.sorted).sort((a, b) => b.online - a.online || PERSONAL.has(b.kind) - PERSONAL.has(a.kind));

  function card(whole) {
    const v = x.view(), todo = left().length, n = all().length;
    if (!whole || v.mesh?.natDetected || v.prefs?.guideDone || !n || (!todo && people().length)) return '';
    const done = n - todo, fresh = !people().length;
    return `<div class="start">${!fresh ? '' : `<div class="start-art" aria-hidden="true"><span class="k-phone on">${art('phone')}</span><span class="k-console on">${art('console')}</span><span class="k-tv on">${art('tv')}</span></div>`}<div><h2>${esc(t(fresh ? ['Στήσε το σπίτι σου σε 2 λεπτά', 'Set up your home in 2 minutes'] : ['Συνέχισε από εκεί που έμεινες', 'Carry on where you left off']))}</h2><p>${esc(t(fresh ? [`Βρήκα ${n} συσκευές. Πες μου ποιανού είναι η καθεμία, μία φορά.`, `I found ${n} devices. Tell me whose each one is, just once.`] : [`${done} από ${n} συσκευές είναι στη θέση τους.`, `${done} of ${n} devices are in their place.`]))}</p></div>${fresh ? '' : `<div class="start-bar"><i style="width:${Math.round(done / n * 100)}%"></i></div>`}<div class="start-btns"><button class="btn" type="button" data-guide="go">${esc(t(fresh ? ['Ξεκινάμε', 'Start'] : ['Συνέχεια', 'Continue']))}</button><button class="btn quiet" type="button" data-guide="later">${esc(t(['Όχι τώρα', 'Not now']))}</button></div></div>`;
  }

  const head = (h, p, part) => `<header class="plain"><div><h2>${esc(t(h))}</h2>${p ? `<p>${esc(t(p))}</p>` : ''}</div>${xBtn()}</header><div class="start-bar" role="progressbar" aria-valuenow="${Math.round(part * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(4, Math.round(part * 100))}%"></i></div>`;
  // Asked for by hand, the guide goes through every device again, with what is known already filled in.
  function start() { g = { step: 'people', redo: !left().length }; draw(); }
  const queue = () => (g.redo ? all().sort((a, b) => b.online - a.online) : left()).filter(d => !g.skip?.has(d.id));
  // Redrawing a step keeps the place on the screen and the button under the finger.
  function draw() {
    const box = () => sheet.querySelector('.sheet'), key = g.step + (g.id || ''), top = g.key === key ? box()?.scrollTop || 0 : 0, f = document.activeElement?.dataset?.guide && document.activeElement.dataset, at = f && g.key === key && `[data-guide="${f.guide}"]` + (f.id !== undefined ? `[data-id="${f.id}"]` : '') + (f.d ? `[data-k="${f.k}"][data-d="${f.d}"]` : '');
    g.key = key; ({ people: drawPeople, device: drawDevice, time: drawTime, end: drawEnd })[g.step](); if (!g) return; g.on = true;
    if (box()) box().scrollTop = top; if (at) sheet.querySelector(at)?.focus({ preventScroll: true });
  }

  function drawPeople() {
    const l = people(), used = NAMES.filter(n => !l.some(p => p.name === t(n))), typed = g.added ? '' : sheet.querySelector('#gName')?.value || ''; g.added = false;
    show(head(['Ποιοι μένουν εδώ;', 'Who lives here?'], ['Βάλε όλους, και πες μου ποιοι είναι παιδιά.', 'Add everyone, and tell me who is a child.'], .05) + `${l.length ? `<div class="mini-rows">${l.map(p => `<div><span class="gp">${ring(p, esc, 44)}<b>${esc(p.name)}</b></span><button class="kidchip ${p.kid ? 'sel' : ''}" type="button" aria-pressed="${!!p.kid}" data-guide="kid" data-id="${esc(p.id)}">${esc(t(['Παιδί', 'Child']))}</button></div>`).join('')}</div>` : ''}<form id="gAdd" class="gadd"><input id="gName" maxlength="30" autocomplete="off" aria-label="${esc(t(['Όνομα', 'Name']))}" placeholder="${esc(t(['Όνομα, π.χ. Νίκος', 'Name, e.g. Nick']))}"><button class="btn quiet" aria-label="${esc(t(['Πρόσθεσε', 'Add']))}">${I.plus}</button></form>${used.length ? `<div class="picks">${used.map(n => `<button type="button" data-guide="name" data-name="${esc(t(n))}">+ ${esc(t(n))}</button>`).join('')}</div>` : ''}<button class="btn" type="button" data-guide="devices" ${l.length ? '' : 'disabled'}>${esc(t(['Επόμενο', 'Next']))}</button>`);
    sheet.querySelector('#gAdd').onsubmit = e => { e.preventDefault(); const n = sheet.querySelector('#gName').value.trim(); if (n) add(n); };
    const i = sheet.querySelector('#gName'); i.value = typed; if (matchMedia('(pointer:fine)').matches) i.focus();
  }
  async function add(name) {
    const l = people(), color = (COLORS.find(([c]) => !l.some(p => p.color === c)) || COLORS[l.length % COLORS.length])[0];
    try { await act('savePerson', { person: { name, color } }); await seen(() => people().some(p => p.name === name)); if (g) { g.added = sheet.querySelector('#gName')?.value.trim() === name; draw(); } } catch (e) { say(wrong(e)); }
  }
  // The screen hears from the program a moment after an order.
  const seen = async f => { for (let i = 0; i < 40 && !f(); i++) await new Promise(r => setTimeout(r, 50)); };

  function next() {
    const l = queue();
    if (!l.length) { g.step = people().some(p => p.kid) ? 'time' : 'end'; return draw(); }
    const d = l[0]; g.total ||= l.length; Object.assign(g, { step: 'device', id: d.id, kind: d.kind, who: d.owner || (d.sorted ? '' : null), room: d.room, typed: d.given ? t(d.name) : '', wasOn: d.online }); draw();
  }
  const auto = () => { const p = people().find(p => p.id === g.who), n = t(KIND[g.kind] || KIND.unknown); return p ? `${n} · ${p.name}` : ''; };
  function drawDevice() {
    const d = x.view().devices.find(y => y.id === g.id); if (!d) return next();
    const n = queue().length, at = g.total - n, shared = g.who === '', roomy = shared || !PERSONAL.has(g.kind);
    const chip = (sel, data, body) => `<button type="button" class="${sel ? 'sel' : ''}" aria-pressed="${!!sel}" ${data}>${body}</button>`;
    show(head(['Ποιανού είναι αυτό;', 'Whose is this?'], [`Συσκευή ${at + 1} από ${g.total}`, `Device ${at + 1} of ${g.total}`], .1 + .75 * at / g.total) +
      `<div class="gdev"><span class="${d.online ? 'on' : ''} k-${esc(g.kind)}">${art(g.kind)}</span><div><b>${esc(t(d.name))}</b><span id="gSt"></span></div></div>
      <div class="picks gwho">${people().map(p => chip(g.who === p.id, `data-guide="who" data-id="${esc(p.id)}"`, `${ring({ ...p, time: {} }, esc, 34)}${esc(p.name)}`)).join('')}${chip(shared, 'data-guide="who" data-id=""', `${I.users} ${esc(t(['Όλων', 'Everyone’s']))}`)}</div>
      <details class="gmore" ${g.more || g.kind === 'unknown' ? 'open' : ''}><summary>${esc(t(['Είναι: ', 'It is: ']) + t(KIND[g.kind] || KIND.unknown))}</summary><div class="picks">${KINDS.map(k => chip(g.kind === k, `data-guide="kind" data-id="${k}"`, esc(t(KIND[k])))).join('')}</div></details>
      ${roomy ? `<h3>${esc(t(['Πού βρίσκεται;', 'Where is it?']))}</h3><div class="picks">${Object.entries(ROOM).map(([k, r]) => chip(g.room === k, `data-guide="room" data-id="${k}"`, esc(t(r)))).join('')}</div>` : ''}
      <div class="field"><label for="gCall">${esc(t(['Πώς θα το λέμε;', 'What shall we call it?']))}</label><input id="gCall" maxlength="40" autocomplete="off" value="${esc(g.typed || auto())}" placeholder="${esc(t(d.name))}"></div>
      <button class="btn" type="button" data-guide="save" ${g.who === null ? 'disabled' : ''}>${esc(t(['Σωστά, επόμενο', 'Right, next one']))}</button>
      <button class="btn quiet" type="button" data-guide="skip">${esc(t(['Δεν ξέρω, πάμε παρακάτω', 'Not sure, move on']))}</button>
      <p class="small">${esc(t(['Για να το βρεις: κλείσε το Wi-Fi στο κινητό που κρατάς. Αν φύγει από εδώ, είναι αυτό.', 'To find out: switch off Wi-Fi on the phone you are holding. If it leaves from here, this is the one.']))}</p>`);
    sheet.querySelector('#gCall').oninput = e => { g.typed = e.target.value; };
    sheet.querySelector('.gmore').ontoggle = e => { g.more = e.target.open; };
    live();
  }
  function live() {
    const el = sheet.querySelector('#gSt'), d = g?.step === 'device' && x.view().devices.find(y => y.id === g.id); if (!el || !d) return;
    const gone = g.wasOn && !d.online && !d.blocked; if (gone && !g.told && navigator.vibrate) navigator.vibrate([20, 60, 20]); g.told = gone;
    el.className = gone ? 'gone' : ''; el.textContent = gone ? t(['Μόλις έφυγε από το Wi-Fi. Είναι αυτό!', 'It just left the Wi-Fi. This is the one!']) : [status(d), d.maker].filter(Boolean).join(' · ');
  }
  async function save() {
    const d = x.view().devices.find(y => y.id === g.id), name = (g.typed || auto()).trim(), b = { id: g.id, owner: g.who, kind: g.kind, sorted: true }; if (name && name !== t(d.name)) b.name = name; if (g.who === '' || !PERSONAL.has(g.kind)) b.room = g.room;
    try { await act('edit', b); await seen(() => { const y = x.view().devices.find(y => y.id === b.id); return !y || y.sorted || y.owner; }); } catch (e) { return say(wrong(e)); }
    if (navigator.vibrate) navigator.vibrate(10); if (g) { (g.skip ||= new Set()).add(b.id); next(); }
  }

  function drawTime() {
    const step = (p, k, n) => `<div class="step"><span>${esc(t(n))}</span><div><button type="button" data-guide="lim" data-id="${esc(p.id)}" data-k="${k}" data-d="-1" aria-label="${esc(t(['Λιγότερο', 'Less']))}">−</button><output>${esc(t(long(p.limit[k])))}</output><button type="button" data-guide="lim" data-id="${esc(p.id)}" data-k="${k}" data-d="1" aria-label="${esc(t(['Περισσότερο', 'More']))}">+</button></div></div>`;
    show(head(['Πόσο χρόνο τη μέρα;', 'How much time each day?'], ['Προαιρετικό. Το αλλάζεις όποτε θέλεις.', 'Optional. Change it whenever you like.'], .92) + people().filter(p => p.kid).map(p => `<div class="box"><div class="box-top"><span class="gp">${ring({ ...p, time: {} }, esc, 40)}<b>${esc(p.name)}</b></span><button class="sw" type="button" role="switch" aria-checked="${!!p.limit?.on}" data-guide="limon" data-id="${esc(p.id)}" aria-label="${esc(t(['Χρόνος για: ', 'Time for ']) + p.name)}"></button></div>${p.limit?.on ? step(p, 'week', ['Καθημερινές', 'Weekdays']) + step(p, 'weekend', ['Σαββατοκύριακο', 'Weekend']) : ''}</div>`).join('') + `<button class="btn" type="button" data-guide="end">${esc(t(['Τελείωσα', 'Done']))}</button>`);
  }
  async function limit(id, change) { const p = people().find(p => p.id === id); p.limit = { on: false, week: 120, weekend: 180, ...p.limit, ...change }; draw(); try { await act('savePerson', { person: { id, name: p.name, limit: p.limit } }); } catch (e) { say(wrong(e)); } }
  function drawEnd() {
    const n = all().length - left().length; act('prefs', { guideDone: true }).catch(() => {});
    show(`<div class="gend"><div class="gend-art" aria-hidden="true">${I.check}</div><h2>${esc(t(['Το σπίτι είναι έτοιμο', 'Your home is ready']))}</h2><p>${esc(t([`${n} συσκευές στη θέση τους. Από εδώ και πέρα όλα γίνονται με ένα πάτημα.`, `${n} devices in their place. From now on everything takes one press.`]))}</p>${x.view().local && x.view().autostart === false ? `<div class="box"><b>${esc(t(['Ένα τελευταίο', 'One last thing']))}</b><span>${esc(t(['Τα προγράμματα και ο χρόνος δουλεύουν όσο ο Διακόπτης είναι ανοιχτός. Να ξεκινάει μόνος του με τα Windows;', 'Schedules and daily time work while Homeswitch runs. Shall it start with Windows by itself?']))}</span><button class="btn quiet" type="button" data-autostart>${esc(t(['Ναι, να ξεκινάει μόνος του', 'Yes, start by itself']))}</button></div>` : ''}<button class="btn" type="button" data-x>${esc(t(['Πάμε στο σπίτι', 'Go to the house']))}</button></div>`);
  }

  function click(s) {
    const w = s.guide; if (!w) return false;
    if (w === 'go') { if (people().length && left().length) { g = {}; next(); } else start(); }
    else if (w === 'people') start();
    else if (w === 'later') { act('prefs', { guideDone: true }).catch(() => {}); say(t(['Εντάξει. Θα το βρεις στις Ρυθμίσεις, «Ποιανού είναι τι».', 'All right. You will find it in Settings, “Whose is what”.'])); }
    else if (!g) return true;
    else if (w === 'name') add(s.name);
    else if (w === 'kid') { const p = people().find(p => p.id === s.id); p.kid = !p.kid; draw(); act('savePerson', { person: { id: p.id, name: p.name, kid: p.kid } }).catch(e => say(wrong(e))); }
    else if (w === 'devices') { const n = sheet.querySelector('#gName')?.value.trim(); if (n) add(n); else next(); }
    else if (w === 'who') { g.who = s.id; draw(); }
    else if (w === 'kind') { g.kind = s.id; g.more = false; draw(); }
    else if (w === 'room') { g.room = s.id; draw(); }
    else if (w === 'save') save();
    else if (w === 'skip') { (g.skip ||= new Set()).add(g.id); next(); }
    else if (w === 'limon') limit(s.id, { on: !people().find(p => p.id === s.id)?.limit?.on });
    else if (w === 'lim') { const p = people().find(p => p.id === s.id), i = LADDER.findIndex(n => n >= p.limit[s.k]); limit(s.id, { [s.k]: LADDER[Math.max(0, Math.min(LADDER.length - 1, i + +s.d))] }); }
    else if (w === 'end') { g.step = 'end'; draw(); }
    return true;
  }
  return { card, click, live: () => { if (g?.on) live(); }, closed: () => { g = null; } };
}
