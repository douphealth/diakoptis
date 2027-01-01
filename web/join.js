// The first screen of the installed app: type or scan the code of the home, once.
import { cleanCode, showCode } from './seal.js';
import { join, saved } from './remote.js';
import { canOffer, how, install, IOS, keepReady, onOffer, phoneName, standalone } from './install.js';

export function welcome() {
  keepReady(); const now = saved(), typed = cleanCode(/^#p=([\w-]+)$/.exec(location.hash)?.[1]);
  if (now && !typed) return Promise.resolve(now);
  let L = /^el/i.test(navigator.language || 'el') ? 0 : 1; try { const l = localStorage.getItem('diakoptis.lang'); if (l) L = l === 'en' ? 1 : 0; } catch {}
  const t = p => p[L], esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), box = Object.assign(document.createElement('main'), { className: 'join' });
  document.documentElement.lang = L ? 'en' : 'el'; document.documentElement.dataset.joining = '1'; document.body.prepend(box);
  const HOUSE = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 37 17v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V17z" fill="#c2613f"/><rect x="13" y="15" width="14" height="19" rx="7" fill="#fff4d8"/><circle cx="20" cy="22" r="5" fill="#2b1d14"/></svg>';
  const WRONG = { code: ['Ο κωδικός έληξε ή χρησιμοποιήθηκε. Πάτα «Νέο κινητό» στον υπολογιστή για καινούριο.', 'The code has expired or was used. Press “New phone” on the computer for a new one.'], late: ['Το σπίτι δεν απάντησε. Ο υπολογιστής πρέπει να είναι ανοιχτός.', 'The home did not answer. The computer must be on.'], offline: ['Το κινητό δεν έχει ίντερνετ.', 'This phone has no internet.'], relay: ['Δεν βρίσκω το σπίτι. Δοκίμασε ξανά σε λίγο.', 'I cannot reach the home. Try again in a moment.'], store: ['Ο browser δεν αφήνει να θυμηθώ το σπίτι. Άνοιξέ το σε κανονική καρτέλα.', 'The browser does not let me remember the home. Open it in a normal tab.'] };
  return new Promise(done => {
    const end = o => { history.replaceState(null, '', location.pathname); box.remove(); delete document.documentElement.dataset.joining; done(o); };
    const head = (h, p) => `<div class="join-in"><div class="join-logo">${HOUSE}</div><h1>${esc(t(h))}</h1><p>${esc(t(p))}</p>`;
    async function go(code) {
      box.innerHTML = head(['Βρίσκω το σπίτι σου…', 'Finding your home…'], ['Μια στιγμή.', 'One moment.']) + '<div class="join-wait" role="status"></div></div>';
      try { ready(await join(code, phoneName())); } catch (e) { form(t(WRONG[e?.error] || WRONG.relay)); }
    }
    // On an iPhone the icon keeps its own memory, so the code is typed there and not in Safari.
    function first() {
      box.innerHTML = head(['Βάλε τον Διακόπτη στο iPhone', 'Put Homeswitch on your iPhone'], ['Γίνεται εφαρμογή με δικό της εικονίδιο και ειδοποιήσεις.', 'It becomes an app with its own icon and messages.']) + `<ol>${how().map(s => `<li>${esc(t(s))}</li>`).join('')}<li>${esc(t(['Γράψε εκεί αυτόν τον κωδικό:', 'Type this code there:']))}<b class="join-code">${showCode(typed)}</b></li></ol><button class="btn" type="button" data-copy>${esc(t(['Αντιγραφή κωδικού', 'Copy the code']))}</button><button class="btn quiet" type="button" data-here>${esc(t(['Συνέχισε εδώ, χωρίς εγκατάσταση', 'Continue here without installing']))}</button></div>`;
      box.querySelector('[data-copy]').onclick = async e => { try { await navigator.clipboard.writeText(showCode(typed)); e.target.textContent = t(['Αντιγράφηκε', 'Copied']); } catch {} }; box.querySelector('[data-here]').onclick = () => go(typed);
    }
    function form(bad = '') {
      box.innerHTML = head(['Σύνδεσε το σπίτι σου', 'Connect your home'], ['Στον υπολογιστή του σπιτιού άνοιξε τον Διακόπτη και πάτα «Στο κινητό». Θα δεις έναν κωδικό.', 'On the home computer open Homeswitch and press “On phone”. You will see a code.']) + `<form novalidate><label for="jCode">${esc(t(['Κωδικός', 'Code']))}</label><input id="jCode" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="XXXX-XXXX-XXXX"><p class="err" role="alert">${esc(bad)}</p><button class="btn">${esc(t(['Σύνδεση', 'Connect']))}</button></form>${now ? `<button class="btn quiet" type="button" data-back>${esc(t(['Πίσω στο σπίτι μου', 'Back to my home']))}</button>` : `<p class="join-more"><a href="../">${esc(t(['Δεν έχω ακόμα τον Διακόπτη στον υπολογιστή', 'I do not have Homeswitch on the computer yet']))}</a></p>`}</div>`;
      const i = box.querySelector('input'); i.oninput = () => { const at = i.selectionStart === i.value.length, c = i.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12); if (at) i.value = showCode(c); };
      box.querySelector('form').onsubmit = e => { e.preventDefault(); const c = cleanCode(i.value); if (c) go(c); else { box.querySelector('.err').textContent = t(['Ο κωδικός έχει 12 γράμματα και αριθμούς.', 'The code has 12 letters and numbers.']); i.focus(); } };
      box.querySelector('[data-back]')?.addEventListener('click', () => end(now)); if (matchMedia('(pointer:fine)').matches) i.focus();
    }
    function ready(o) {
      history.replaceState(null, '', location.pathname); if (standalone()) return end(o);
      const paint = () => { box.innerHTML = head(['Συνδέθηκε!', 'Connected!'], ['Βάλε και το εικονίδιο, για να ανοίγει σαν κανονική εφαρμογή.', 'Add the icon too, so it opens like a normal app.']) + (canOffer() ? `<button class="btn" type="button" data-add>${esc(t(['Εγκατάσταση', 'Install']))}</button>` : IOS ? '' : `<ol>${how().map(s => `<li>${esc(t(s))}</li>`).join('')}</ol>`) + `<button class="btn quiet" type="button" data-go>${esc(t(['Άνοιξε το σπίτι', 'Open my home']))}</button></div>`; const b = box.querySelector('[data-add]'); if (b) b.onclick = async () => { await install(); end(o); }; box.querySelector('[data-go]').onclick = () => end(o); };
      onOffer(() => { if (box.isConnected && !standalone()) paint(); }); paint();
    }
    if (typed && IOS && !standalone()) first(); else if (typed) go(typed); else form();
  });
}
