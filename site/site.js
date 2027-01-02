// The invented house of the demo, on the public page: the visitor moves the hour, and every switch works.
import { House } from './demo/house.js';
import { Demo } from './demo/demo.js';
import { art } from './demo/draw.js';
import { read } from './demo/say.js';

const L = document.documentElement.lang === 'en' ? 1 : 0, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], t = p => Array.isArray(p) ? p[L] : p, esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, buzz = ms => { if (navigator.vibrate) navigator.vibrate(ms); }, tip = $('#tip'), all = $('#all');

/* ---- the evening ---- */
const ROOM = { bedroom: ['Υπνοδωμάτιο', 'Bedroom'], kids: ['Παιδικό', 'Kids’ room'], office: ['Γραφείο', 'Office'], kitchen: ['Κουζίνα', 'Kitchen'], living: ['Σαλόνι', 'Living room'], hall: ['Είσοδος', 'Hallway'] };
// From which minute, which devices are closed (null: all of them), and what to say about it.
const PARTS = [
  [960, [], ['Απόγευμα. Όλοι είναι στο ίντερνετ.', 'Afternoon. Everyone is online.']],
  [1020, ['ps', 'tab', 'tv1'], ['Διάβασμα. Παιχνίδια, τάμπλετ και τηλεόραση κλείνουν για δύο ώρες.', 'Homework. Games, tablet and TV close for two hours.']],
  [1140, [], ['Το διάβασμα τελείωσε. Άνοιξαν όλα μόνα τους.', 'Homework is over. Everything opened by itself.']],
  [1230, ['ps', 'tab', 'tv1', 'box', 'p1', 'p2'], ['Όλοι στο τραπέζι. Κινητά και οθόνες κλείνουν για μία ώρα.', 'Everyone at the table. Phones and screens close for an hour.']],
  [1290, [], ['Το τραπέζι τελείωσε. Ανοιχτά ως τις δέκα.', 'Dinner is over. Open until ten.']],
  [1320, null, ['Καληνύχτα. Η κάμερα και ο υπολογιστής μένουν ανοιχτά.', 'Good night. The camera and the computer stay on.']],
  [1860, [], ['Καλημέρα. Άνοιξαν όλα μόνα τους.', 'Good morning. Everything opened by itself.']]];
// The evening is wide on the line, the night is short: place on the line and minute of the day.
const LINE = [[0, 960], [125, 1020], [375, 1230], [625, 1320], [875, 1860], [1000, 1920]], SKY = { day: '#2a5f8a', dusk: '#14264a', night: '#060e20', dawn: '#2c4a7c' };
const along = (v, a, b) => { let i = 1; while (i < LINE.length - 1 && v > LINE[i][a]) i++; const p = LINE[i - 1], q = LINE[i]; return p[b] + (v - p[a]) / (q[a] - p[a]) * (q[b] - p[b]); };
const hour = $('#hour'), sun = $('#sun'), moon = $('#moon'), glow = $('#glow'), root = document.documentElement;
let demo, tipT, part = null, ride = 0; const can = () => demo.d.filter(d => !d.fixed && !d.protected && d.id !== 'old'), begun = new Map();
const word = d => d.fixed ? (d.kind === 'router' ? t(['Δεν κόβεται ποτέ', 'Never cut']) : t(['Από εδώ τρέχει το πρόγραμμα', 'The program runs here'])) : d.protected ? t(['Προστατευμένη (πάντα ανοιχτή)', 'Protected (always on)']) : d.blocked ? t(['Χωρίς ίντερνετ', 'No internet']) : t(['Έχει ίντερνετ', 'Online']);
const put = (d, on) => { d.blocked = !on; d.online = on; if (d.power) d.power.state = on ? begun.get(d.id) : 'off'; const run = on && d.power?.state !== 'off'; d.down = run ? d.base : 0; d.up = Math.round(d.down * .06); };

const house = new House($('#house'), {
  label: d => `${t(d.name)}. ${word(d)}`,
  roomLabel: r => t(ROOM[r] || [r, r]),
  onPick: (id, g) => { const d = demo.d.find(x => x.id === id); if (!d) return; if (!d.fixed) put(d, d.blocked); draw(); say(d, g); buzz(10); },
  onRoom: r => { const ds = can().filter(d => d.room === r); if (!ds.length) return; const on = !ds.some(d => !d.blocked); for (const d of ds) put(d, on); draw(); buzz(12); },
});
function say(d, g) { const h = ($(`#house [data-id="${d.id}"]`) || g).querySelector('.halo').getBoundingClientRect(), s = $('.s-hero').getBoundingClientRect(), b = document.createElement('small'); tip.textContent = t(d.name); b.textContent = word(d); tip.append(b); tip.hidden = false; tip.style.width = 'max-content'; const w = tip.offsetWidth / 2 + 8; tip.style.left = Math.max(w, Math.min(s.width - w, h.left + h.width / 2 - s.left)) + 'px'; tip.style.top = Math.max(120, h.top - s.top) + 'px'; clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, 2400); }
function draw() {
  house.set(demo.d.filter(d => d.id !== 'old').map(d => ({ ...d, name: [...d.name] }))); const l = can(), on = l.filter(d => !d.blocked).length; all.setAttribute('aria-checked', String(!!on));
  const c = on ? t(on === 1 ? ['1 συσκευή έχει ίντερνετ', '1 device is online'] : [`${on} συσκευές έχουν ίντερνετ`, `${on} devices are online`]) : t(['Το σπίτι ησύχασε', 'The house is quiet']); if ($('#count').textContent !== c) $('#count').textContent = c;
}
// The sun goes down behind the hills on the right of the village, the moon comes up, and at six the sun is back.
function light(m) {
  const box = $('.s-sky'), W = box.clientWidth, H = box.clientHeight, wide = W > 899, low = H * (wide ? .69 : .6), at = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
  const morning = m > 1700, k = morning ? (m - 1770) / 190 : (m - 960) / 240, x = morning ? W * (.3 - .03 * k) : W * ((wide ? .52 : .62) - .14 * k), y = morning ? low - H * .42 * k : H * .3 + (low - H * .3) * Math.pow(Math.max(0, k), 1.35) + (k > 1 ? (k - 1) * H * .5 : 0);
  at(sun, x, y); at(glow, x, y); const q = Math.max(0, Math.min(1, (m - 1180) / 560)); at(moon, W * (wide ? .45 + .025 * q : .84 - .14 * q), m < 1180 || m > 1790 ? H * 2 : low - (low - H * .36) * Math.sin(Math.min(1, q * 1.9) * Math.PI / 2) + Math.max(0, q - .8) * H * 1.6);
  const sky = m < 1095 ? 'day' : m < 1225 ? 'dusk' : m < 1775 ? 'night' : 'dawn', cls = sky + (m > 1400 && m < 1760 ? ' late' : ''); if (root.className !== cls) { root.className = cls; $('meta[name=theme-color]').content = SKY[sky]; }
}
function move(v, from = false) {
  const m = Math.round(along(v, 0, 1) / 5) * 5, h = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, now = PARTS.findLast(p => m >= p[0]);
  if (!from) hour.value = v; hour.setAttribute('aria-valuetext', h); $('#clock').textContent = h; light(along(v, 0, 1));
  if (now === part) return; part = now; tip.hidden = true; $('#what').textContent = t(now[2]); for (const d of can()) put(d, !!now[1] && !now[1].includes(d.id)); draw();
  for (const b of $$('[data-at]')) b.setAttribute('aria-pressed', String(+b.dataset.at === now[0]));
}
function glide(to, ms = 1500) { cancelAnimationFrame(ride); const a = +hour.value, s = performance.now(); if (calm) return move(to); const step = n => { const k = Math.min(1, (n - s) / ms), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; move(a + (to - a) * e); if (k < 1) ride = requestAnimationFrame(step); }; ride = requestAnimationFrame(step); }
demo = new Demo(() => { if (demo) draw(); }); for (const d of demo.d) if (d.power) begun.set(d.id, d.power.state);
hour.addEventListener('input', () => { cancelAnimationFrame(ride); move(+hour.value, true); });
for (const b of $$('[data-at]')) b.addEventListener('click', () => { glide(along(+b.dataset.at, 1, 0) + (+b.dataset.at === 1020 ? 20 : 0)); buzz(10); });
all.addEventListener('click', () => { const on = all.getAttribute('aria-checked') !== 'true'; for (const d of can()) put(d, on); draw(); buzz(18); });
$('#house').addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const g = e.target.closest?.('[data-id]'), d = g && demo.d.find(x => x.id === g.dataset.id); if (d) say(d, g); });
addEventListener('resize', () => light(along(+hour.value, 0, 1)));
// It opens with the last light of the day going.
if (calm || scrollY > 200) move(286); else { move(268); glide(286, 2600); }

/* ---- a sentence, and the shelves that answer ---- */
const shelf = $('#shelf'), box = $('#sayIn'), heard = $('#heard'), things = demo.d.filter(d => !d.fixed && d.id !== 'old').map(d => ({ id: d.id, kind: d.kind, name: d.name, room: d.room, owner: d.owner, maker: d.maker, model: d.model, protected: d.protected, online: true, blocked: false, note: '' }));
things.push({ id: 'watch', kind: 'watch', name: ['Ρολόι της Άννας', 'Anna’s watch'], room: 'bedroom', owner: 'p-anna', maker: '', model: '', protected: false, online: true, blocked: false, note: '' });
const people = demo.people.map(p => ({ ...p, name: L && p.id === 'p-nikos' ? 'Nick' : L && p.id === 'p-anna' ? 'Anna' : L && p.id === 'p-giorgos' ? 'George' : p.name })), place = { devices: things, people, scenes: demo.scenes, rooms: Object.entries(ROOM).map(([id, name]) => ({ id, name })) };
const two = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, span = m => t(m % 60 ? [m === 1 ? '1 λεπτό' : `${m} λεπτά`, m === 1 ? '1 minute' : `${m} minutes`] : [m === 60 ? '1 ώρα' : `${m / 60} ώρες`, m === 60 ? '1 hour' : `${m / 60} hours`]);
shelf.innerHTML = things.map(d => `<li data-thing="${d.id}"><div class="dev k-${d.kind}">${art(d.kind)}</div><small>${esc(t(d.name))}<em></em></small></li>`).join('');
const cells = new Map($$('[data-thing]').map(e => [e.dataset.thing, e]));
function shelves(aim = []) { for (const d of things) { const e = cells.get(d.id), g = e.firstChild; e.classList.toggle('no', d.blocked); g.classList.toggle('on', !d.blocked); g.classList.toggle('cut', d.blocked); e.classList.toggle('aim', aim.includes(d.id)); e.querySelector('em').textContent = d.note || (d.blocked ? t(['Κλειστό', 'Closed']) : d.protected ? t(['Μένει πάντα', 'Always on']) : ''); } }
// Protected things stay on unless one is called by its own name, as in the app.
const meant = r => r.ids.filter(id => r.ids.length === 1 || !things.find(d => d.id === id).protected);
function hear(text) {
  const r = text.trim() ? read(text, place) : { kind: 'empty' }, name = r.label && (r.ids?.length === 1 ? t(things.find(d => d.id === r.ids[0]).name) : t(r.label)); let ids = [], out = '', go = null;
  if (r.kind === 'net' && r.on !== null) {
    ids = meant(r); const time = r.wait ? t([`στις ${two(r.begin)}`, `at ${two(r.begin)}`]) : r.at ? t([`ως τις ${two(r.at)}`, `until ${two(r.at)}`]) : r.on ? '' : t(['μέχρι να το ανοίξεις', 'until you open it']);
    out = `${t(r.on ? ['Ανοίγω', 'Opening'] : ['Κλείνω', 'Closing'])}: ${name}${time ? ', ' + time : ''}.`;
    go = () => { for (const d of things) if (ids.includes(d.id)) { if (r.wait) d.note = t(r.on ? [`Ανοίγει ${two(r.begin)}`, `Opens ${two(r.begin)}`] : [`Κλείνει ${two(r.begin)}`, `Closes ${two(r.begin)}`]); else { d.blocked = !r.on; d.note = r.at ? t([`Ως τις ${two(r.at)}`, `Until ${two(r.at)}`]) : ''; } } };
  } else if (r.kind === 'plan') { ids = meant(r); out = `${t(['Πρόγραμμα', 'Schedule'])}: ${name}, ${r.start} – ${r.end}.`; go = () => { for (const d of things) if (ids.includes(d.id)) d.note = `${r.start}–${r.end}`; }; }
  else if (r.kind === 'give') { ids = things.filter(d => d.owner === r.person.id).map(d => d.id); out = t([`${r.person.name}: ${span(r.minutes)} ακόμα για σήμερα.`, `${r.person.name}: ${span(r.minutes)} more for today.`]); go = () => { for (const d of things) if (ids.includes(d.id)) { d.blocked = false; d.note = `+${span(r.minutes)}`; } }; }
  else if (r.kind === 'scene') { const g = r.scene.target; ids = things.filter(d => !d.protected && (g.all || g.kinds?.includes(d.kind))).map(d => d.id); const open = r.scene.mode === 'open', end = r.scene.untilHour ? '07:00' : r.scene.minutes ? two(new Date(Date.now() + r.scene.minutes * 6e4)) : ''; out = `${t(r.scene.name)}${end ? t([`, ως τις ${end}`, `, until ${end}`]) : ''}.`; go = () => { for (const d of things) if (ids.includes(d.id)) { d.blocked = !open; d.note = open || !end ? '' : t([`Ως τις ${end}`, `Until ${end}`]); } }; }
  else if (r.kind === 'word') out = t([`Δεν ξέρω το «${r.word}».${r.near ? ` Μήπως «${r.near}»;` : ' Δεν κλείνω ποτέ κάτι στην τύχη.'}`, `I do not know “${r.word}”.${r.near ? ` Did you mean “${r.near}”?` : ' I never close something by guessing.'}`]);
  else if (r.kind !== 'empty') out = t(r.kind === 'when' || r.kind === 'daily' ? ['Δεν κατάλαβα την ώρα. Γράψε «για 2 ώρες» ή «μέχρι τις 8».', 'I did not get the time. Write “for 2 hours” or “until 8”.'] : r.kind === 'not' ? ['Γράψε τι θέλεις να γίνει, όχι τι να μη γίνει.', 'Write what should happen, not what should not.'] : ['Γράψε «κλείσε» ή «άνοιξε» και ένα όνομα από τα ράφια.', 'Write “close” or “open” and a name from the shelves.']);
  return { ids, out, go };
}
let typing = 0; const stopTyping = () => { clearInterval(typing); typing = 0; };
function look() { const h = hear(box.value); shelves(h.ids); heard.textContent = h.out || '\u00a0'; return h; }
function act() { const h = look(); if (!h.go) { if (!box.value.trim()) box.focus(); return; } h.go(); shelves(); heard.textContent = h.out; buzz(14); }
box.addEventListener('input', () => { stopTyping(); look(); });
$('#ask').addEventListener('submit', e => { e.preventDefault(); stopTyping(); act(); if (matchMedia('(pointer: coarse)').matches) box.blur(); });
for (const b of $$('.s-tries button')) b.addEventListener('click', () => { stopTyping(); const s = b.textContent; if (calm) { box.value = s; return act(); } let i = 0; box.value = ''; typing = setInterval(() => { box.value = s.slice(0, ++i); look(); if (i >= s.length) { stopTyping(); setTimeout(() => { if (box.value === s) act(); }, 350); } }, 28); });
shelves();

/* ---- two phones ---- */
const kid = $('#kidScr'), you = $('#youScr'), wire = $('#wire'), T = { limit: 120, bonus: 0, left: 16, ask: true, said: '' }, mins = n => t([`${n} λεπτά`, `${n} minutes`]), mark = document.querySelector('.mark svg').outerHTML;
function phones(first) {
  const all = T.limit + T.bonus, p = Math.min(1, T.left / all), C = 2 * Math.PI * 88, mood = p < .2 ? 'M84 120h32' : 'M82 116q18 17 36 0', big = T.left < 60 ? mins(T.left) : t([`${Math.floor(T.left / 60)} ώ ${T.left % 60} λ`, `${Math.floor(T.left / 60)} h ${T.left % 60} m`]);
  if (first) kid.innerHTML = `<h3>${esc(people[0].name)}</h3><svg class="s-face" viewBox="0 0 200 200" aria-hidden="true"><circle class="a" cx="100" cy="100" r="88"/><circle class="b" cx="100" cy="100" r="88"/><circle class="f" cx="100" cy="100" r="62"/><circle class="e" cx="82" cy="92" r="5.5"/><circle class="e" cx="118" cy="92" r="5.5"/><path class="mo"/></svg><strong></strong><span class="sub">${t(['ακόμα για σήμερα', 'left for today'])}</span><div id="kidSay" role="status"></div>`;
  kid.querySelector('.b').setAttribute('stroke-dasharray', `${(C * p).toFixed(1)} ${C.toFixed(1)}`); kid.querySelector('.mo').setAttribute('d', mood); kid.querySelector('strong').textContent = big;
  $('#kidSay').innerHTML = (T.ask ? `<p class="s-wait">${t(['Ζήτησες 30 λεπτά. Περιμένουμε απάντηση…', 'You asked for 30 minutes. Waiting for an answer…'])}</p>` : `<p class="s-wait ${T.said ? 'yes' : 'no'}">${T.said ? t([`Ναι! Πήρες ${T.said} λεπτά ακόμα.`, `Yes! You got ${T.said} more minutes.`]) : t(['Όχι τώρα. Ρώτα ξανά σε λίγο.', 'Not now. Ask again in a while.'])}</p><button class="s-pb" type="button" data-kid>${t(['Θέλω λίγο ακόμα', 'I would like a little more'])}</button>`);
  you.innerHTML = `<div class="s-hh" aria-hidden="true">19:42</div><div class="s-push"><small>${mark}${t(['Διακόπτης', 'Homeswitch'])}</small>` + (T.ask ? `<b>${t(['Ο Νίκος ζητάει 30 λεπτά', 'Nick asks for 30 minutes'])}</b><p>${t([`Για παιχνίδι. Του μένουν ${T.left} λεπτά.`, `For a game. ${T.left} minutes are left.`])}</p><button class="s-pb y" type="button" data-yes="30">${t(['Ναι', 'Yes'])}</button><div class="two"><button class="s-pb" type="button" data-yes="15">${t(['Μόνο 15', 'Only 15'])}</button><button class="s-pb" type="button" data-yes="0">${t(['Όχι τώρα', 'Not now'])}</button></div></div>` : `<b>${T.said ? t([`Έδωσες ${T.said} λεπτά`, `You gave ${T.said} minutes`]) : t(['Είπες όχι τώρα', 'You said not now'])}</b><p>${t(['Ο Νίκος το βλέπει ήδη.', 'Nick can already see it.'])}</p></div>`);
}
const send = (way, then) => { if (calm) return then(); wire.classList.remove('to', 'back'); void wire.offsetWidth; wire.classList.add(way); setTimeout(then, 820); };
you.addEventListener('click', e => { const b = e.target.closest('[data-yes]'); if (!b || !T.ask) return; for (const x of you.querySelectorAll('button')) x.disabled = true; buzz(12); send('back', () => { const n = +b.dataset.yes; Object.assign(T, { ask: false, said: n, left: T.left + n, bonus: T.bonus + n }); phones(); kid.querySelector('[data-kid]').focus({ preventScroll: true }); }); });
kid.addEventListener('click', e => { const b = e.target.closest('[data-kid]'); if (!b) return; b.disabled = true; buzz(12); send('to', () => { if (T.left > 100) Object.assign(T, { left: 16, bonus: 0 }); T.ask = true; phones(); you.querySelector('button').focus({ preventScroll: true }); }); });
phones(true);

/* ---- which router: what was tried on a real one, what was only simulated, what cannot be done ---- */
const rIn = $('#rCheck'), rOut = $('#rCheckOut'), YES = ['Ναι', 'Yes'], SOON = ['Ναι, αλλά είναι καινούριο', 'Yes, but it is new'], NOT = ['Όχι μόνο του', 'Not on its own'];
const RULES = [
  [/speedport|cosmote/i, 'ok', YES, ['Το Speedport Plus 2 έχει δοκιμαστεί σε πραγματικό εξοπλισμό. Κλείνει και ανοίγει κάθε συσκευή. Δεν δείχνει Mbps για καθεμία.', 'The Speedport Plus 2 was tried on real equipment. It closes and opens each device. It does not show Mbps for each one.']],
  [/deco|m4r|\b(x20|x50|s4|e4)\b/i, 'ok', YES, ['Το Deco M4R έχει δοκιμαστεί σε πραγματικό εξοπλισμό, μόνο του και πίσω από Speedport. Κλείνει κάθε συσκευή και δείχνει πόσο τραβάει.', 'The Deco M4R was tried on real equipment, on its own and behind a Speedport. It closes each device and shows how much it uses.']],
  [/fritz|asus|netgear|keenetic/i, 'try', SOON, ['Κλείνει κάθε συσκευή και κάνει επανεκκίνηση στο router. Έχει δοκιμαστεί μόνο σε προσομοίωση, όχι ακόμα σε αληθινό.', 'It closes each device and restarts the router. Tried in simulation only, not on a real one yet.']],
  [/unifi|ubiquiti|mikrotik|openwrt|gl\.?inet/i, 'try', SOON, ['Κλείνει κάθε συσκευή. Έχει δοκιμαστεί μόνο σε προσομοίωση, όχι ακόμα σε αληθινό.', 'It closes each device. Tried in simulation only, not on a real one yet.']],
  [/archer|zte|huawei|sagemcom|vodafone|nova|wind|technicolor|sercomm|tp-?link/i, 'no', NOT, ['Βλέπει τις συσκευές, αλλά δεν τις κλείνει. Γίνεται αν βάλεις από πίσω ένα TP-Link Deco ή άλλο router της λίστας.', 'It sees the devices but cannot close them. It can if you put a TP-Link Deco or another router of the list behind it.']],
];
function check(raw) {
  const q = String(raw || '').trim(), hit = q && RULES.find(([re]) => re.test(q)), kind = hit ? hit[1] : q ? 'no' : ''; for (const b of $$('[data-rpick]')) b.setAttribute('aria-pressed', String(b.dataset.rpick === q));
  const [h, p] = hit ? [t(hit[2]), t(hit[3])] : q ? [t(['Δεν το ξέρω ακόμα', 'I do not know it yet']), t([`Για το «${q}» θα βλέπεις ποιος είναι στο Wi-Fi. Για να κλείνεις συσκευές χρειάζεται ένα router της λίστας.`, `With “${q}” you will see who is on the Wi-Fi. To close devices you need a router of the list.`])] : [t(['Ποιο έχεις;', 'Which one is yours?']), t(['Το όνομα είναι γραμμένο πάνω στο router ή στο αυτοκόλλητό του.', 'The name is on the router or on its sticker.'])];
  rOut.className = 's-verdict' + (kind ? ' is-' + kind : ''); rOut.innerHTML = `<div class="dev k-router ${kind === 'no' ? 'cut' : kind ? 'on' : ''}">${art('router')}</div><b>${esc(h)}</b><p>${esc(p)}</p>`;
}
rIn.addEventListener('input', () => check(rIn.value)); for (const b of $$('[data-rpick]')) b.addEventListener('click', () => { rIn.value = b.dataset.rpick; check(rIn.value); }); check('');
