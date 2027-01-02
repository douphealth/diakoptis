// The child's own page: how much time is left, and a kind way to ask for more. Nothing here can open or close anything.
import { Link } from './link.js';
import { dur } from './family.js';
import { Remote, forgetHome, saved } from './remote.js';
import { APP, canNotes, keepReady, notesOn } from './install.js';

const q = new URLSearchParams(location.search), DEMO = q.has('demo'), box = document.querySelector('#kid');
const qLang = q.get('lang'), savedLang = (() => { try { return localStorage.getItem('diakoptis.lang'); } catch { return ''; } })();
let L = qLang === 'en' ? 1 : qLang === 'el' ? 0 : savedLang === 'en' ? 1 : savedLang === 'el' ? 0 : /^el/i.test(navigator.language || 'el') ? 0 : 1;
const t = p => p[L], esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clock = ms => new Date(ms).toLocaleTimeString(L ? 'en-GB' : 'el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
const WHY = [['study', ['Διάβασμα', 'Homework']], ['game', ['Παιχνίδι', 'A game']], ['video', ['Βίντεο', 'A video']], ['friends', ['Φίλοι', 'Friends']]];
let view = null, down = null, asking = false, why = 'other', mins = 30, bad = '', notesBusy = false, notesBad = '';
const taskBusy = new Set(), taskErr = new Map();
const h = new Date().getHours(), sky = h >= 6 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'dusk' : 'night'; document.documentElement.className = sky; document.documentElement.lang = L ? 'en' : 'el'; document.title = t(['Ο χρόνος μου', 'My time']);

function face(T) { // a small sun that gets sleepy as the time runs out
  const all = T.limit === null || T.free ? 0 : T.limit + T.bonus, part = all ? Math.min(1, T.left / all) : 1, C = 2 * Math.PI * 88, low = part <= .17, mood = T.out ? 'M84 122q16 7 32 0' : low ? 'M84 120h32' : 'M82 116q18 17 36 0';
  return `<svg class="k-ring ${T.out ? 'out' : low ? 'low' : ''}" viewBox="0 0 200 200" aria-hidden="true"><circle class="a" cx="100" cy="100" r="88"/>${part > 0 ? `<circle class="b" cx="100" cy="100" r="88" stroke-dasharray="${(C * part).toFixed(1)} ${C.toFixed(1)}"/>` : ''}<circle class="f" cx="100" cy="100" r="62"/>${T.out ? '<path class="m" d="M74 92q8 7 16 0M110 92q8 7 16 0"/>' : '<circle class="e" cx="82" cy="92" r="5.5"/><circle class="e" cx="118" cy="92" r="5.5"/>'}<path class="m" d="${mood}"/></svg>`;
}
function paint() {
  if (down === 'key') { box.innerHTML = `<section class="k-card"><h1>${esc(t(['Αυτός ο κωδικός δεν ισχύει πια', 'This code no longer works']))}</h1><p>${esc(t(['Ζήτησε από τους γονείς σου να σου δείξουν τον καινούριο.', 'Ask your parents to show you the new one.']))}</p>${APP ? `<button class="btn" type="button" data-rejoin>${esc(t(['Γράψε κωδικό', 'Type a code']))}</button>` : ''}</section>`; return; }
  if (!view) { box.innerHTML = `<section class="k-card"><h1>${esc(t(down ? ['Δεν βρίσκω το σπίτι', 'I cannot reach home'] : ['Μια στιγμή…', 'One moment…']))}</h1>${down ? `<p>${esc(t(APP ? ['Ο υπολογιστής του σπιτιού είναι κλειστός, ή το κινητό δεν έχει ίντερνετ.', 'The home computer is off, or this phone has no internet.'] : ['Το κινητό πρέπει να είναι στο Wi-Fi του σπιτιού.', 'The phone must be on the home Wi-Fi.']))}</p>` : ''}</section>`; return; }
  const v = view, T = v.time, open = T.left === null, a = v.ask, wait = a && !a.answer, soon = !open && !T.out && T.left <= 10;
  const big = open ? t(dur(T.used)) : t(dur(T.left)), label = open ? t(['σήμερα ως τώρα', 'today so far']) : T.out ? t(['ο χρόνος τελείωσε', 'time is up']) : t(['ακόμα για σήμερα', 'left for today']);
  const shut = v.soon > Date.now() && v.soon - Date.now() < 36e5 * 3 ? v.soon : 0, inM = Math.ceil((shut - Date.now()) / 60000);
  const note = down ? ['', t(['Χάθηκε η σύνδεση με το σπίτι. Αν τελείωσε ο χρόνος, έκλεισε και το Wi-Fi.', 'The connection to home was lost. If the time is up, the Wi-Fi closed too.'])]
    : wait ? ['wait', t([`Ζήτησες ${a.minutes} λεπτά. Περιμένουμε απάντηση…`, `You asked for ${a.minutes} minutes. Waiting for an answer…`])]
    : a?.answer === 'yes' && Date.now() - a.answered < 36e5 ? ['yes', t([`Ναι! Πήρες ${a.given} λεπτά ακόμα.`, `Yes! You got ${a.given} more minutes.`])]
    : a?.answer === 'no' && Date.now() - a.answered < 36e5 ? ['no', t(['Όχι τώρα. Μπορείς να ξαναρωτήσεις σε λίγο.', 'Not now. You can ask again in a while.'])]
    : shut ? ['soon', t([`Κλείνει ${inM < 60 ? (inM === 1 ? 'σε 1 λεπτό' : `σε ${inM} λεπτά`) : `στις ${clock(shut)}`}. Τελείωσε αυτό που κάνεις.`, `It closes ${inM < 60 ? `in ${inM} minute${inM === 1 ? '' : 's'}` : `at ${clock(shut)}`}. Finish what you are doing.`])]
    : soon ? ['soon', t(['Τελειώνει σε λίγο. Αν χρειάζεσαι κι άλλο, ζήτα το τώρα, γιατί μετά κλείνει και το Wi-Fi.', 'Almost over. If you need more, ask now, because then the Wi-Fi closes too.'])]
    : T.out ? ['', t(['Τα λέμε αύριο το πρωί. Ώρα για κάτι άλλο!', 'See you tomorrow morning. Time for something else!'])] : v.bed ? ['', t([`Στις ${v.bed} κλείνει για τη νύχτα.`, `It closes for the night at ${v.bed}.`])] : null;
  const html = `<header><span class="p-av p-${esc(v.color)}">${esc(v.name.slice(0, 1).toUpperCase())}</span><h1>${esc(v.name)}</h1></header>
    <section class="k-face ${asking ? 'small' : ''} p-${esc(v.color)}">${face(T)}<strong>${esc(big)}</strong><span>${esc(label)}</span></section>
    ${open || !T.limit || asking ? '' : `<p class="k-sub">${esc(t([`Πέρασαν ${dur(T.used)[0]} από ${dur(T.limit + T.bonus)[0]}${T.active ? '. Μετράει τώρα.' : '. Τώρα δεν μετράει.'}`, `${dur(T.used)[1]} of ${dur(T.limit + T.bonus)[1]} used.${T.active ? ' Counting now.' : ' Not counting now.'}`]))}</p>`}
    ${note && !asking ? `<p class="k-note ${note[0]}" role="status">${esc(note[1])}</p>` : ''}
    ${v.tasks?.length && !asking && !down ? `<section class="k-card k-tasks"><h2>${esc(t(['Κέρδισε χρόνο', 'Earn time']))}</h2>${v.tasks.map(o => { if (o.state === 'yes' || o.state === 'ask') taskErr.delete(o.id); const err = taskErr.get(o.id), sending = taskBusy.has(o.id); return `<div class="k-task ${o.state} ${err ? 'is-err' : ''}"><span><b>${esc(o.name)}</b><small>+${esc(t(dur(o.minutes)))}${err ? ` · <span class="k-task-err" role="alert">${esc(err)}</span>` : ''}</small></span>${o.state === 'yes' ? `<em>${esc(t(['Μπράβο!', 'Well done!']))}</em>` : o.state === 'ask' ? `<em>${esc(t(['Περιμένει…', 'Waiting…']))}</em>` : `<button type="button" data-task="${esc(o.id)}" ${sending ? 'disabled' : ''}>${esc(sending ? '…' : err ? t(['Ξανά', 'Try again']) : t(['Το έκανα', 'Done']))}</button>`}</div>`; }).join('')}</section>` : ''}
    ${canNotes() && v.push && !v.push.on && Notification.permission !== 'denied' && !asking && !down ? `<button class="btn quiet" type="button" data-notes ${notesBusy ? 'disabled' : ''}>${esc(t(notesBusy ? ['Ένα λεπτό…', 'One moment…'] : ['Πες μου όταν απαντήσουν', 'Tell me when they answer']))}</button>${notesBad ? `<p class="err" role="alert">${esc(notesBad)}</p>` : ''}` : ''}
    ${open && !v.closed || wait || down ? '' : asking ? `<section class="k-card"><h2>${esc(t(['Πόσο ακόμα;', 'How much more?']))}</h2><div class="k-row">${[15, 30, 60].map(m => `<button type="button" data-m="${m}" aria-pressed="${mins === m}">${esc(t(m === 60 ? ['1 ώρα', '1 hour'] : [`${m} λεπτά`, `${m} min`]))}</button>`).join('')}</div><h2>${esc(t(['Για τι;', 'What for?']))}</h2><div class="k-row two">${WHY.map(([k, n]) => `<button type="button" data-w="${k}" aria-pressed="${why === k}">${esc(t(n))}</button>`).join('')}</div>${bad ? `<p class="err">${esc(bad)}</p>` : ''}<button class="btn" type="button" data-send>${esc(t(['Ρώτα τους γονείς', 'Ask my parents']))}</button><button class="btn quiet" type="button" data-back>${esc(t(['Άσ’ το', 'Never mind']))}</button></section>` : `<button class="btn k-ask" type="button" data-open>${esc(t(['Θέλω λίγο ακόμα', 'I would like a little more']))}</button>`}`;
  if (box.__h !== html) { const f = box.contains(document.activeElement) && Object.entries(document.activeElement.dataset)[0], at = f && `[data-${f[0]}="${f[1]}"]`; box.__h = html; box.innerHTML = html; if (at) box.querySelector(at)?.focus({ preventScroll: true }); }
}
box.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const s = b.dataset;
  if ('open' in s) asking = true; if ('back' in s) { asking = false; if (pendingReload) return location.reload(); } if (s.m) mins = +s.m; if (s.w) why = why === s.w ? 'other' : s.w;
  if ('rejoin' in s) { forgetHome(); return location.replace('./'); }
  if (s.task) {
    const id = s.task; taskErr.delete(id); taskBusy.add(id); paint();
    try { await wire.act('taskDone', { id }); }
    catch (x) { taskErr.set(id, x?.error === 'asked' ? t(['Έχει ήδη σταλεί.', 'Already sent.']) : t(['Δεν στάλθηκε.', 'Not sent.'])); }
    finally { taskBusy.delete(id); paint(); }
    return;
  }
  if ('notes' in s) {
    notesBad = ''; notesBusy = true; paint();
    try { await notesOn(wire, view.push.key); await wire.act('pushTry'); }
    catch (x) { notesBad = x?.error === 'denied' ? t(['Το κινητό δεν επιτρέπει ειδοποιήσεις.', 'This phone does not allow notifications.']) : t(['Δεν ενεργοποιήθηκαν. Δοκίμασε ξανά.', 'Could not turn on. Try again.']); }
    finally { notesBusy = false; paint(); }
    return;
  }
  if ('send' in s) { b.disabled = true; bad = ''; try { await wire.act('ask', { minutes: mins, why }); asking = false; } catch (x) { bad = t({ asked: ['Έχεις ήδη ρωτήσει. Περίμενε λίγο.', 'You have already asked. Wait a little.'], soon: ['Μόλις πήρες απάντηση. Δοκίμασε σε δέκα λεπτά.', 'You just got an answer. Try in ten minutes.'] }[x.error] || ['Δεν στάλθηκε. Δοκίμασε ξανά.', 'It was not sent. Try again.']); } }
  paint();
});
let pendingReload = false;
const got = v => { if (v.version && got.v && v.version !== got.v) { if (!asking) return location.reload(); pendingReload = true; } got.v = v.version; if (v.lang === 'el' || v.lang === 'en') { const nextL = v.lang === 'en' ? 1 : 0; if (nextL !== L) { L = nextL; document.documentElement.lang = v.lang; document.title = t(['Ο χρόνος μου', 'My time']); } } if (v.ask?.answer === 'yes' && view?.ask && !view.ask.answer && navigator.vibrate) navigator.vibrate([30, 60, 30]); view = v; down = null; paint(); };
let wire; paint();
if (DEMO) {
  const d = { name: t(['Νίκος', 'Nick']), color: 'gold', time: { used: 104, limit: 120, bonus: 0, left: 16, out: false, free: false, active: true }, bed: '22:00', closed: false, ask: null, tasks: [{ id: 't1', name: t(['Τακτοποίηση δωματίου', 'Tidy the room']), minutes: 15, state: '' }, { id: 't2', name: t(['Διάβασμα βιβλίου', 'Read a book']), minutes: 30, state: '' }] }, tell = () => got(structuredClone(d));
  wire = { act: async (a, b) => { const k = a === 'taskDone' && d.tasks.find(x => x.id === b.id); if (k) { k.state = 'ask'; tell(); setTimeout(() => { k.state = 'yes'; d.time.bonus += k.minutes; d.time.left += k.minutes; tell(); }, 3500); return; } d.ask = { minutes: b.minutes, answer: '', at: Date.now() }; tell(); setTimeout(() => { Object.assign(d.ask, { answer: 'yes', given: b.minutes, answered: Date.now() }); d.time.bonus += b.minutes; d.time.left += b.minutes; tell(); }, 3500); } }; tell();
} else if (APP) { keepReady(); if (!saved()?.kid) location.replace('./'); else wire = new Remote(got, x => { down = x; paint(); }); } else wire = new Link(got, x => { down = x; paint(); }, 'diakoptis.kid');
setInterval(paint, 30000);
