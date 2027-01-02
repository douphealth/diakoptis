// The family on the screen: how much time each person has, more of it with one press, and how the week went.
import { groupResume } from './next.js';
export const LADDER = [0, 15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 360, 420, 480, 1440];
export const COLORS = [['sea', ['Θαλασσί', 'Sea']], ['gold', ['Χρυσό', 'Gold']], ['mint', ['Πράσινο', 'Green']], ['indigo', ['Μπλε', 'Blue']], ['brick', ['Κόκκινο', 'Red']]];
export const WHY = { study: ['Για διάβασμα', 'For homework'], game: ['Για παιχνίδι', 'For a game'], video: ['Για βίντεο ή ταινία', 'For a video or film'], friends: ['Για να μιλήσει με φίλους', 'To talk with friends'], other: ['Χωρίς λόγο', 'No reason given'] };
// Small jobs most homes know, ready to press.
export const TASKS = [[['Τακτοποίηση δωματίου', 'Tidy the room'], 15], [['Διάβασμα βιβλίου', 'Read a book'], 30], [['Βοήθεια στην κουζίνα', 'Help in the kitchen'], 15], [['Παιχνίδι έξω', 'Play outside'], 30]];
const WEEK = [['Κυρ', 'Sun'], ['Δευ', 'Mon'], ['Τρί', 'Tue'], ['Τετ', 'Wed'], ['Πέμ', 'Thu'], ['Παρ', 'Fri'], ['Σάβ', 'Sat']];
const FULL = [['Κυριακή', 'Sunday'], ['Δευτέρα', 'Monday'], ['Τρίτη', 'Tuesday'], ['Τετάρτη', 'Wednesday'], ['Πέμπτη', 'Thursday'], ['Παρασκευή', 'Friday'], ['Σάββατο', 'Saturday']];

// 80 -> "1ω 20λ"
export const dur = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? [`${h}ω${r ? ` ${r}λ` : ''}`, `${h}h${r ? ` ${r}m` : ''}`] : [`${r}λ`, `${r}m`]; };
export const long = m => m >= 1440 ? ['Ελεύθερα', 'No limit'] : m === 0 ? ['Καθόλου', 'None'] : m === 60 ? ['1 ώρα', '1 hour'] : m % 60 === 0 ? [`${m / 60} ώρες`, `${m / 60} hours`] : m < 60 ? [`${m} λεπτά`, `${m} min`] : dur(m);
// How much is left, as a ring around the first letter of the name.
export const ring = (p, esc, size = 56) => {
  const T = p.time || {}, all = T.limit === null || T.free ? 0 : T.limit + T.bonus, part = all ? Math.min(1, T.left / all) : 0, R = 25, C = 2 * Math.PI * R;
  return `<span class="ring p-${esc(p.color || 'gold')} ${T.out ? 'is-out' : ''} ${T.active ? 'is-live' : ''}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 56 56" aria-hidden="true"><circle class="r0" cx="28" cy="28" r="${R}"/>${part > 0 ? `<circle class="r1 ${part <= .17 ? 'low' : ''}" cx="28" cy="28" r="${R}" stroke-dasharray="${(C * part).toFixed(1)} ${C.toFixed(1)}"/>` : ''}</svg><b>${esc(p.name.slice(0, 1).toUpperCase())}</b></span>`;
};

export function makeFamily(x) {
  const { t, esc, I, show, xBtn, say, toast, wrong, toggle, put1, usable, isOn, lives, clock } = x;
  let open = null, saving = 0; const chosen = new Map(); // what was just pressed and the program has not repeated yet
  const P = id => x.view()?.people?.find(p => p.id === id), act = (a, b) => x.wire().act(a, b), sheet = document.querySelector('#sheet');
  const mine = p => x.view().devices.filter(d => usable(d) && d.owner === p.id && lives(d)), bulk = p => mine(p).filter(d => !d.protected);

  // When this person's devices close or open by themselves.
  const later = p => { const l = bulk(p).filter(d => !d.blocked && d.end?.at > Date.now() && !d.end.free); return l.length ? Math.min(...l.map(d => d.end.at)) : 0; };
  // One short sentence about a person, the same everywhere.
  function line(p) {
    const T = p.time || {}, l = bulk(p), soon = later(p);
    if (!mine(p).length) return t(['Διάλεξε τις συσκευές', 'Pick the devices']);
    const shut = l.length && !l.some(isOn);
    if (shut && T.out) return t(['Τέλος για σήμερα', 'Done for today']);
    if (shut) { const r = groupResume(l.filter(d => !isOn(d)), x.view(), clock); return t(r && !/μέχρι να το ανοίξεις/.test(r[0]) ? r : ['Κλειστά', 'Closed']); }
    if (soon) return t([`Κλείνουν στις ${clock(soon)}`, `Closing at ${clock(soon)}`]);
    if (T.pass) return t([`Ως τις ${clock(T.pass)}`, `Until ${clock(T.pass)}`]);
    if (T.free) return t(['Σήμερα ελεύθερα', 'No limit today']);
    if (T.out) return t(['Ανοιχτά από εσένα', 'Opened by you']);
    if (T.left !== null && T.left !== undefined) return t([`${dur(T.left)[0]} ακόμα`, `${dur(T.left)[1]} left`]);
    return T.used ? t([`${dur(T.used)[0]} σήμερα`, `${dur(T.used)[1]} today`]) : t(['Ήσυχα σήμερα', 'Quiet today']);
  }

  function paint(whole) {
    const v = x.view(), people = v.people || [];
    put1(document.querySelector('#family'), !whole ? '' : `<div class="sec-head"><h2>${esc(t(['Οικογένεια', 'Family']))}</h2><button class="sec-add" type="button" data-person-new>${I.plus} ${esc(t(['Μέλος', 'Person']))}</button></div>${people.length ? `<div class="fam-grid">${people.map(p => {
      const l = bulk(p), on = l.some(isOn), T = p.time || {};
      return `<div class="fam ${l.length && !on ? 'is-cut' : ''}"><button class="fam-open" type="button" data-person="${esc(p.id)}">${ring(p, esc, 50)}<span><b>${esc(p.name)}</b><small>${esc(line(p))}</small></span></button>${T.limit !== null && T.limit !== undefined && !T.free ? `<button class="fam-more" type="button" data-give="${esc(p.id)}" data-min="30" aria-label="${esc(t([`${p.name}: 30 λεπτά ακόμα`, `${p.name}: 30 more minutes`]))}">+${esc(t(['30λ', '30m']))}</button>` : ''}${l.length ? `<button class="sw" type="button" role="switch" aria-checked="${on}" data-person-toggle="${esc(p.id)}" aria-label="${esc(t(['Ίντερνετ: ', 'Internet: ']) + p.name)}"></button>` : ''}</div>`;
    }).join('')}</div>` : `<button class="fam-empty" type="button" data-person-new>${I.users}<span><b>${esc(t(['Βάλε την οικογένεια', 'Add your family']))}</b><small>${esc(t(['Όλα τα κινητά ενός παιδιού με ένα πάτημα, και χρόνος για κάθε μέρα.', 'All devices of a child with one press, and time for each day.']))}</small></span></button>`}`);
    if (open) live();
  }

  // What needs an answer or a look, above everything else.
  function alerts() {
    const v = x.view(), out = [];
    for (const a of v.asks || []) {
      const p = P(a.pid); if (!p) continue; const left = p.time?.left;
      if (a.task) { out.push(`<div class="alert-card ask-card"><div class="alert-head">${ring(p, esc, 48)}<div><b>${esc(t([`${p.name}: έκανε «${a.name}»`, `${p.name} did “${a.name}”`]))}</b><small>${esc(t([`Να πάρει ${a.minutes} λεπτά;`, `Give ${a.minutes} minutes?`]))}</small></div></div><div class="ask-btns"><button class="btn yes" type="button" data-ask="${esc(a.id)}" data-yes="${a.minutes}">${esc(t([`Μπράβο, +${a.minutes}λ`, `Well done, +${a.minutes}m`]))}</button><button class="btn quiet" type="button" data-ask="${esc(a.id)}">${esc(t(['Όχι ακόμα', 'Not yet']))}</button></div></div>`); continue; }
      out.push(`<div class="alert-card ask-card"><div class="alert-head">${ring(p, esc, 48)}<div><b>${esc(t([`${p.name}: ${a.minutes} λεπτά ακόμα;`, `${p.name}: ${a.minutes} more minutes?`]))}</b><small>${esc(t(WHY[a.why] || WHY.other))}${left === null || left === undefined ? '' : ' · ' + esc(t(left ? [`μένουν ${dur(left)[0]}`, `${dur(left)[1]} left`] : ['ο χρόνος τελείωσε', 'time is up']))}</small></div></div><div class="ask-btns"><button class="btn yes" type="button" data-ask="${esc(a.id)}" data-yes="${a.minutes}">${esc(t(['Ναι', 'Yes']))}</button>${a.minutes > 15 ? `<button class="btn quiet" type="button" data-ask="${esc(a.id)}" data-yes="15">${esc(t(['Μόνο 15λ', 'Only 15m']))}</button>` : ''}<button class="btn quiet" type="button" data-ask="${esc(a.id)}">${esc(t(['Όχι τώρα', 'Not now']))}</button></div></div>`);
    }
    if (v.wanDown) out.push(`<div class="alert-card new-dev"><div class="alert-head"><span class="alert-ico">${I.globe}</span><div><b>${esc(t(['Έπεσε το ίντερνετ', 'The internet is down']))}</b><small>${esc(t([`Από τις ${clock(v.wanDown)}. Το router λειτουργεί, η γραμμή όχι. Συνήθως επανέρχεται μόνη της.`, `Since ${clock(v.wanDown)}. The router works, the line does not. It usually comes back by itself.`]))}</small></div></div></div>`);
    const spot = n => String(n.name || '').replace(/^deco\s*/i, '') || n.model || '2';
    for (const n of v.mesh?.nodes || []) if (n.off && !n.known) out.push(`<div class="alert-card"><div class="alert-head"><span class="alert-ico">${I.wifi}</span><div><b>${esc(t([`Το Deco «${spot(n)}» δεν λειτουργεί`, `The Deco “${spot(n)}” is not working`]))}</b><small>${esc(t(['Δες αν είναι στην πρίζα και αν ανάβει το φωτάκι του. Εκεί γύρω το Wi-Fi θα είναι αδύναμο.', 'Check that it is plugged in and its light is on. The Wi-Fi around it will be weak.']))}</small></div></div><div class="alert-btns"><button class="mini-btn" type="button" data-spot-ok="${esc(n.mac)}">${esc(t(['Το ξέρω, μη μου το θυμίζεις', 'I know, do not remind me']))}</button></div></div>`);
    return out;
  }

  /* ---- one person ---- */
  const clean = p => chosen.get(p.id) || { on: !!p.limit?.on, week: p.limit?.week ?? 120, weekend: p.limit?.weekend ?? 180, ...(p.limit?.days ? { days: p.limit.days } : {}) };
  function person(id) {
    const p = P(id); if (!p) return;
    show(`<header class="who"><span id="pfRing"></span><div><h2>${esc(p.name)}</h2><p id="pfLine"></p></div>${xBtn()}</header><div id="pfNow"></div><div id="pfLim"></div><div id="pfTask"></div><div id="pfWeek"></div><div id="pfDev"></div><div id="pfKid"></div><button class="btn quiet" type="button" data-person-edit="${esc(id)}">${I.edit} ${esc(t(['Όνομα, χρώμα και συσκευές', 'Name, colour and devices']))}</button>`);
    open = id; live();
  }
  function live() {
    const p = P(open), s = i => sheet.querySelector('#' + i); if (!p || !s('pfNow')) { open = null; return; }
    const T = p.time || {}, l = mine(p), lim = clean(p), has = T.limit !== null && T.limit !== undefined, all = has ? T.limit + T.bonus : 0;
    put1(s('pfRing'), ring(p, esc, 76)); s('pfLine').textContent = line(p);
    const gifts = [[15, ['15λ', '15m']], [30, ['30λ', '30m']], [60, ['1 ώρα', '1 hour']]].map(([m, n]) => `<button type="button" data-give="${esc(p.id)}" data-min="${m}">+${esc(t(n))}</button>`).join('');
    put1(s('pfNow'), !l.length ? '' : `<div class="now ${T.out ? 'is-out' : ''}"><div class="now-top"><strong>${esc(t(T.free || !has ? dur(T.used) : dur(T.left)))}</strong><span>${esc(t(T.free || !has ? ['σήμερα ως τώρα', 'today so far'] : ['ακόμα για σήμερα', 'left for today']))}</span></div>${has && !T.free ? `<div class="now-bar" role="img" aria-label="${esc(t([`${dur(T.used)[0]} από ${dur(all)[0]}`, `${dur(T.used)[1]} of ${dur(all)[1]}`]))}"><i class="p-${esc(p.color)}" style="width:${all ? Math.min(100, T.used / all * 100).toFixed(1) : 100}%"></i></div><p>${esc(t([`Πέρασαν ${dur(T.used)[0]} από ${dur(all)[0]}${T.bonus ? `, μαζί με ${dur(T.bonus)[0]} δώρο` : ''}.`, `${dur(T.used)[1]} of ${dur(all)[1]} used${T.bonus ? `, with ${dur(T.bonus)[1]} as a gift` : ''}.`]))}</p>` : ''}<div class="picks">${has && !T.free || !l.some(isOn) ? gifts : ''}${lim.on ? `<button type="button" data-free="${esc(p.id)}" class="${T.free ? 'sel' : ''}">${esc(t(T.free ? ['Βάλε πάλι το όριο', 'Bring the limit back'] : ['Σήμερα ελεύθερα', 'No limit today']))}</button>` : ''}</div>${!bulk(p).some(isOn) ? '' : later(p) ? `<div class="picks"><button type="button" data-stay="${bulk(p).filter(d => d.end && !d.end.free).map(d => d.id).join(' ')}">${esc(t([`Ακύρωσε το κλείσιμο στις ${clock(later(p))}`, `Cancel the closing at ${clock(later(p))}`]))}</button></div>` : `<div class="picks"><button type="button" data-soon="${esc(p.id)}" data-w="10">${esc(t(['Κλείσε σε 10 λεπτά', 'Close in 10 minutes']))}</button><button type="button" data-soon="${esc(p.id)}" data-m="60">${esc(t(['Κλείσε για 1 ώρα', 'Close for 1 hour']))}</button></div>`}</div>`);
    const step = (k, n, val = lim[k]) => `<div class="step"><span>${esc(t(n))}</span><div><button type="button" data-lim="${k}" data-d="-1" aria-label="${esc(t(['Λιγότερο: ', 'Less: ']) + t(n))}" ${val <= 0 ? 'disabled' : ''}>−</button><output>${esc(t(long(val)))}</output><button type="button" data-lim="${k}" data-d="1" aria-label="${esc(t(['Περισσότερο: ', 'More: ']) + t(n))}" ${val >= 1440 ? 'disabled' : ''}>+</button></div></div>`;
    put1(s('pfLim'), `<div class="box"><div class="box-top"><div><b>${esc(t(['Χρόνος για κάθε μέρα', 'Time for each day']))}</b><span>${esc(t(lim.on ? ['Όταν τελειώσει, κλείνουν όλες οι συσκευές του μέλους. Ανοίγουν πάλι στις 5 το πρωί.', 'When it is over, all devices of this person close. They open again at 5 in the morning.'] : ['Διάλεξε πόσο. Τα υπόλοιπα γίνονται μόνα τους.', 'Choose how much. The rest happens by itself.']))}</span></div><button class="sw" type="button" role="switch" aria-checked="${lim.on}" data-lim-on="${esc(p.id)}" aria-label="${esc(t(['Χρόνος για κάθε μέρα', 'Time for each day']))}"></button></div>${lim.on ? (lim.days ? [1, 2, 3, 4, 5, 6, 0].map(i => step('d' + i, FULL[i], lim.days[i])).join('') : step('week', ['Καθημερινές', 'Weekdays']) + step('weekend', ['Σαββατοκύριακο', 'Weekend'])) + `<button class="mini-btn" type="button" data-lim-days style="justify-self:start">${esc(t(lim.days ? ['Ίδιο τις καθημερινές', 'Same on weekdays'] : ['Διαφορετικό κάθε μέρα', 'Different every day']))}</button><p class="small">${esc(t(['Μετράει μόνο όσο κάποια συσκευή χρησιμοποιεί ίντερνετ. Στην τσέπη δεν μετράει.', 'Only counts while a device uses the internet. In a pocket it does not count.']))}</p>` : ''}</div>`);
    const tasks = p.tasks || [], ideas = TASKS.filter(([n]) => !tasks.some(o => n.includes(o.name))).slice(0, tasks.length ? 2 : 4);
    put1(s('pfTask'), !p.kid || !lim.on ? '' : `<div class="box"><div><b>${esc(t(['Δουλειές που δίνουν χρόνο', 'Tasks that earn time']))}</b><span>${esc(t(['Το παιδί πατάει «Το έκανα» και εσύ λες το ναι. Μία φορά τη μέρα η καθεμία.', 'The child presses “Done” and you say yes. Each once a day.']))}</span></div>${tasks.map(o => `<div class="task"><span><b>${esc(o.name)}</b><small>+${esc(t(dur(o.minutes)))}${o.state === 'yes' ? ' · ' + esc(t(['έγινε σήμερα', 'done today'])) : o.state === 'ask' ? ' · ' + esc(t(['περιμένει εσένα', 'waits for you'])) : ''}</small></span><button class="mini-btn" type="button" data-task-del="${esc(o.id)}" aria-label="${esc(t(['Βγάλε: ', 'Remove: ']) + o.name)}">${I.trash}</button></div>`).join('')}<div class="picks">${ideas.map(([n, m]) => `<button type="button" data-task-add="${esc(t(n))}" data-m="${m}">+ ${esc(t(n))} · ${esc(t(dur(m)))}</button>`).join('')}<button type="button" data-task-own>${esc(t(['Δική μου…', 'My own…']))}</button></div></div>`);
    put1(s('pfWeek'), week(p));
    put1(s('pfDev'), l.length ? `<h3>${esc(t(['Συσκευές', 'Devices']))}</h3><div class="mini-rows">${l.map(d => `<div><button type="button" data-card="${d.id}"><b>${esc(t(d.name))}</b><small>${esc(x.status(d) + (d.uncounted && lim.on ? t([' · δεν μετράει στον χρόνο', ' · not counted']) : ''))}</small></button>${toggle(d)}</div>`).join('')}</div>` : `<div class="box"><b>${esc(t([`Ποιες συσκευές έχει: ${p.name};`, `Which devices belong to ${p.name}?`]))}</b><button class="btn" type="button" data-person-edit="${esc(p.id)}">${esc(t(['Διάλεξε συσκευές', 'Pick devices']))}</button></div>`);
    put1(s('pfKid'), (p.kid ? `<div class="box"><div><b>${esc(t(['Εφαρμογές, λήψεις και τοποθεσία', 'Apps, downloads and location']))}</b><span>${esc(t(['Αυτά τα βλέπει μόνο το ίδιο το κινητό του παιδιού. Για Android τα έχει δωρεάν το Family Link της Google, και δουλεύει μαζί με τον Διακόπτη.', 'Only the child’s own phone can see these. On Android, Google’s free Family Link has them and works alongside Homeswitch.']))}</span></div><a class="btn quiet" href="https://familylink.google.com/" target="_blank" rel="noreferrer">${esc(t(['Άνοιξε το Family Link', 'Open Family Link']))}</a></div>` : '') + (p.kid && lim.on ? `<div class="box"><div><b>${esc(t(['Σελίδα για το παιδί', 'A page for the child']))}</b><span>${esc(t(['Στο κινητό του βλέπει πόσος χρόνος μένει και ζητάει κι άλλον. Εσύ απαντάς με Ναι ή Όχι.', 'On their own phone they see how much is left and ask for more. You answer Yes or No.']))}</span></div><button class="btn quiet" type="button" data-kid-link="${esc(p.id)}">${I.phone} ${esc(t(['Βάλ’ τη στο κινητό του παιδιού', 'Put it on the child’s phone']))}</button></div>` : ''));
  }

  // Seven thin bars, the limit as a small line, and the same thing said in words.
  function week(p) {
    const w = p.week; if (!w) return ''; const D = w.days, sum = D.reduce((s, d) => s + d.min, 0), known = D.filter(d => d.known).length, lims = D.map(d => d.limit ?? 0), top = Math.max(60, ...D.map(d => d.min), ...lims.filter(n => n < 1440)), max = Math.max(...D.map(d => d.min));
    if (!sum) return `<div class="box"><b>${esc(t(['Η εβδομάδα', 'The week']))}</b><span>${esc(t(['Μόλις άρχισε να μετράει. Η εικόνα γεμίζει μέρα με τη μέρα.', 'It has just started counting. The picture fills up day by day.']))}</span></div>`;
    const diff = w.prev === null ? 0 : sum - w.prev, best = w.top.map(o => [x.view().devices.find(d => d.id === o.id), o.min]).filter(o => o[0]);
    return `<div class="box"><div class="wk-top"><div><b>${esc(t(['Η εβδομάδα', 'The week']))}</b><span>${esc(t([`${dur(sum / Math.max(1, known))[0]} τη μέρα κατά μέσο όρο`, `${dur(sum / Math.max(1, known))[1]} a day on average`]))}${w.prev !== null && Math.abs(diff) > 20 ? ' · ' + esc(t(diff < 0 ? [`${dur(-diff)[0]} λιγότερο από την προηγούμενη`, `${dur(-diff)[1]} less than the week before`] : [`${dur(diff)[0]} περισσότερο από την προηγούμενη`, `${dur(diff)[1]} more than the week before`])) : ''}</span></div><strong>${esc(t(dur(sum)))}</strong></div>
      <ol class="wk">${D.map((d, i) => { const say = `${t(FULL[d.w])}: ${d.known ? t(dur(d.min)) : t(['δεν μετρήθηκε', 'not counted'])}${d.limit !== null && d.limit < 1440 ? t([`, όριο ${dur(d.limit)[0]}`, `, limit ${dur(d.limit)[1]}`]) : ''}`; return `<li class="${i === 6 ? 'is-today' : ''}" tabindex="0" aria-label="${esc(say)}" data-say="${esc(say)}"><span class="wk-col">${d.limit !== null && d.limit < 1440 ? `<u style="bottom:${(d.limit / top * 100).toFixed(1)}%"></u>` : ''}<i style="height:${(d.min / top * 100).toFixed(1)}%">${d.min && (d.min === max || i === 6) ? `<em>${esc(t(dur(d.min)))}</em>` : ''}</i></span><small>${esc(i === 6 ? t(['Σήμερα', 'Today']) : t(WEEK[d.w]))}</small></li>`; }).join('')}</ol>${lims.some(n => n && n < 1440) ? `<p class="small wk-key"><u></u> ${esc(t(['το όριο της μέρας', 'the limit of the day']))}</p>` : ''}${best.length ? `<p class="small">${esc(t(['Περισσότερο: ', 'Mostly: ']) + best.map(([d, m]) => `${t(d.name)} (${t(dur(m))})`).join(', '))}</p>` : ''}</div>`;
  }

  /* ---- presses ---- */
  async function give(id, m) {
    const p = P(id); let r; try { r = await act('giveTime', { id, minutes: m }); } catch (e) { return say(wrong(e)); }
    if (navigator.vibrate) navigator.vibrate(12);
    const el = toast(`<div class="top"><span>${esc(t([`${p.name}: +${long(m)[0]}`, `${p.name}: +${long(m)[1]}`]))}</span>${r?.grantId || p.time?.limit !== null ? `<button class="undo" type="button">${esc(t(['Αναίρεση', 'Undo']))}</button>` : ''}</div>`, 7000), u = el.querySelector('.undo');
    if (u) u.onclick = () => { el.hidden = true; (r?.grantId ? act('undoTime', { grantId: r.grantId }) : act('setBonus', { id, minutes: r?.before || 0 })).catch(e => say(wrong(e))); };
  }
  // The time is over and the parent opens the switch: for how long?
  function howLong(p) {
    const el = toast(`<div class="top"><span>${esc(t([`${p.name}: πόσο ακόμα;`, `${p.name}: how much longer?`]))}</span></div><div class="later">${[[15, ['15 λεπτά', '15 min']], [30, ['30 λεπτά', '30 min']], [60, ['1 ώρα', '1 hour']], [0, ['Σήμερα ελεύθερα', 'No limit today']]].map(([m, n]) => `<button type="button" data-m="${m}">${esc(t(n))}</button>`).join('')}</div>`, 15000);
    el.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { el.hidden = true; +b.dataset.m ? give(p.id, +b.dataset.m) : act('freeToday', { id: p.id, on: true }).catch(e => say(wrong(e))); }; });
  }
  // The steps answer at once; the program hears the final choice.
  function setLimit(p, change) {
    const l = { ...clean(p), ...change }; chosen.set(p.id, l); live(); clearTimeout(saving);
    saving = setTimeout(async () => { try { await act('savePerson', { person: { id: p.id, name: p.name, limit: l } }); await new Promise(r => setTimeout(r, 400)); } catch (e) { say(wrong(e)); } if (chosen.get(p.id) === l) { chosen.delete(p.id); if (open) live(); } }, change.on === undefined ? 650 : 0);
  }
  const addTask = (name, minutes) => act('saveTask', { task: { pid: open, name, minutes } }).then(() => true).catch(e => { say(wrong(e)); return false; });
  function ownTask() {
    const pid = open; show(`<header class="plain"><div><h2>${esc(t(['Νέα δουλειά', 'New task']))}</h2></div>${xBtn()}</header><form id="tForm" class="sheet" style="padding:0"><div class="field"><label for="tName">${esc(t(['Τι θα κάνει;', 'What is it?']))}</label><input id="tName" maxlength="40" required autocomplete="off"></div><div class="field"><label for="tMin">${esc(t(['Πόσο χρόνο δίνει;', 'How much time does it earn?']))}</label><select id="tMin">${[10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${m === 15 ? 'selected' : ''}>${esc(t(long(m)))}</option>`).join('')}</select></div><button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button></form>`);
    const f = sheet.querySelector('#tForm'); f.onsubmit = async e => { e.preventDefault(); open = pid; if (await addTask(f.querySelector('#tName').value, +f.querySelector('#tMin').value)) person(pid); }; f.querySelector('#tName').focus();
  }
  async function kidLink(id, fresh = false) {
    if (x.view().away?.can && !x.view().demo) return x.phones.add(id);
    const p = P(id), v = x.view(); let r; try { r = await act('kidLink', { id, fresh }); } catch (e) { return say(wrong(e)); }
    if (v.demo) return window.open(r.link, '_blank');
    const { qrcode } = await import('./qrcode.mjs'), c = qrcode(0, 'M'); c.addData(r.link); c.make();
    show(`<header class="plain"><div><h2>${esc(t([`Σελίδα για: ${p.name}`, `A page for ${p.name}`]))}</h2></div>${xBtn()}</header><ol class="steps"><li>${esc(t(['Πάρε το κινητό του παιδιού, στο Wi-Fi του σπιτιού.', 'Take the child’s phone, on the home Wi-Fi.']))}</li><li>${esc(t(['Σκάναρε με την κάμερα:', 'Scan with its camera:']))}</li></ol><div class="qr">${c.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="small">${esc(t(['Από εκεί βλέπει μόνο τον χρόνο του και ζητάει κι άλλον. Δεν μπορεί να ανοίξει ή να κλείσει τίποτα.', 'From there they only see their time and ask for more. They cannot open or close anything.']))}</p><p class="ltr">${esc(r.link)}</p><button class="btn quiet" type="button" data-kid-fresh="${esc(id)}">${esc(t(['Νέος κωδικός (ο παλιός παύει)', 'New code (the old one stops)']))}</button>`);
  }

  function click(s) {
    if (s.person) { person(s.person); return true; }
    if (s.give) { give(s.give, +s.min || 30); return true; }
    if (s.soon) { const l = bulk(P(s.soon)).filter(isOn).map(d => d.id); s.w ? x.closeIn(l, +s.w) : x.put(l, false, { minutes: +s.m }); return true; }
    if (s.free) { const p = P(s.free); act('freeToday', { id: p.id, on: !p.time.free }).catch(e => say(wrong(e))); return true; }
    if (s.limOn) { const p = P(s.limOn); setLimit(p, { on: !clean(p).on }); return true; }
    if ('limDays' in s) { const p = P(open), l = clean(p); setLimit(p, { days: l.days ? undefined : [0, 1, 2, 3, 4, 5, 6].map(d => d % 6 ? l.week : l.weekend), ...(l.days ? { week: l.days[1], weekend: l.days[6] } : {}) }); return true; }
    if (s.taskAdd) { addTask(s.taskAdd, +s.m); return true; }
    if ('taskOwn' in s) { ownTask(); return true; }
    if (s.taskDel) { const pid = open, o = P(pid)?.tasks?.find(y => y.id === s.taskDel); act('deleteTask', { id: s.taskDel }).then(() => { const el = toast(`<div class="top"><span>${esc(t([`Βγήκε: ${o.name}`, `Removed: ${o.name}`]))}</span><button class="undo" type="button">${esc(t(['Αναίρεση', 'Undo']))}</button></div>`, 7000); el.querySelector('.undo').onclick = () => { el.hidden = true; act('saveTask', { task: { pid, name: o.name, minutes: o.minutes } }).catch(e => say(wrong(e))); }; }).catch(e => say(wrong(e))); return true; }
    if (s.lim?.[0] === 'd') { const p = P(open), days = [...clean(p).days], k = +s.lim[1], i = LADDER.findIndex(n => n >= days[k]); days[k] = LADDER[Math.max(0, Math.min(LADDER.length - 1, i + +s.d))]; setLimit(p, { days }); return true; }
    if (s.lim) { const p = P(open), l = clean(p), i = LADDER.findIndex(n => n >= l[s.lim]); setLimit(p, { [s.lim]: LADDER[Math.max(0, Math.min(LADDER.length - 1, i + +s.d))] }); return true; }
    if (s.ask) {
      const yes = 'yes' in s, a = x.view().asks?.find(q => q.id === s.ask), p = a && P(a.pid);
      const btns = [...document.querySelectorAll(`[data-ask="${CSS.escape(s.ask)}"]`)];
      for (const btn of btns) btn.disabled = true;
      act('answerAsk', { id: s.ask, yes, minutes: +s.yes || 0 })
        .then(() => say(t(yes ? [`${p?.name}: +${s.yes} λεπτά`, `${p?.name}: +${s.yes} minutes`] : ['Εντάξει, όχι τώρα.', 'All right, not now.'])))
        .catch(e => { for (const btn of btns) if (btn.isConnected) btn.disabled = false; say(wrong(e)); });
      return true;
    }
    if (s.spotOk) { act('spotKnown', { mac: s.spotOk }).catch(e => say(wrong(e))); return true; }
    if (s.kidLink) { kidLink(s.kidLink); return true; }
    if (s.kidFresh) { kidLink(s.kidFresh, true); return true; }
    if (s.personToggle) { const p = P(s.personToggle), l = bulk(p); if (p?.time?.out && l.length && !l.some(isOn)) { howLong(p); return true; } }
    return false;
  }
  return { paint, alerts, click, person, give, closed: () => { open = null; }, get open() { return open; } };
}
