// Settings: everything that is not pressed every day, in groups, with the same kind of line everywhere.
import { LOOKS, MOST } from './rooms.js';
import { REPO } from './makes.js';
import { APP, hasUnsavedWork, standalone } from './install.js';

export function makeSettings(x) {
  const { t, esc, I, show, xBtn, say, wrong, clock } = x, sheet = document.querySelector('#sheet'), act = (a, b) => x.wire().act(a, b);
  let edit = null, upTrack = null;

  const row = (ico, name, line, more, attr = '') => { const body = `<span class="set-ico">${ico}</span><span class="set-txt"><b>${esc(t(name))}</b>${line ? `<small>${esc(t(line))}</small>` : ''}</span>`; return attr ? `<button class="set-row" type="button" ${attr}>${body}${more || `<span class="set-go">${I.next}</span>`}</button>` : `<div class="set-row">${body}${more || ''}</div>`; };
  const sw = (on, attr, name) => `<button class="sw" type="button" role="switch" aria-checked="${!!on}" ${attr} aria-label="${esc(t(name))}"></button>`;
  const seg = (name, list, now) => `<span class="seg" role="group" aria-label="${esc(t(name))}">${list.map(([v, l, attr]) => `<button type="button" ${attr} aria-pressed="${v === now}">${esc(t(l))}</button>`).join('')}</span>`;
  const group = (name, rows, more = '') => { const l = rows.filter(Boolean).join(''); return l || more ? `<section class="set"><h3>${esc(t(name))}</h3>${l ? `<div class="set-box">${l}</div>` : ''}${more}</section>` : ''; };

  function network(v, dev) {
    const r = v.router, m = v.mesh || {}, h = v.health, mine = v.local && !v.demo, on = dev.filter(d => d.online && !d.blocked), n = f => on.filter(f).length;
    const box = (ok, name, host, line) => `<div class="dual-box ${ok ? 'is-ok' : ''}"><b><span class="dot ${ok ? '' : 'warn'}"></span>${esc(name)}</b><small>${esc([host, line].filter(Boolean).join(' · '))}</small></div>`, yes = ms => t(['Συνδεδεμένο', 'Connected']) + (ms ? ` (${ms} ms)` : '');
    const main = r.name || r.detected || t(['Κεντρικό router', 'Main router']), deco = m.found || m.natDetected, two = deco && (r.primaryReady || r.found) && r.kind !== 'deco';
    const nodes = m.nodes?.length ? m.nodes : r.nodes || [];
    return `<section class="set"><h3>${esc(two ? t(['Τα routers του σπιτιού', 'The routers of the house']) : t(['Το router', 'The router']))}</h3><div class="hub-card">
      <div class="dual-row">${box(r.primaryReady, main, r.host, r.primaryReady ? yes(h?.routerMs) : r.found ? t(['Θέλει κωδικό', 'Needs password']) : t(['Χωρίς έλεγχο συσκευών', 'Cannot control devices']))}${deco ? box(m.ready, m.name || m.natDetected?.name || 'TP-Link Deco', m.host || m.natDetected?.ip, m.ready ? yes(h?.meshMs) : m.found ? t(['Θέλει κωδικό', 'Needs password']) : t(['Δεν φαίνεται από εδώ', 'Not visible from here'])) : ''}</div>
      <div class="stats-grid"><div class="stat-box ${h?.routerOk === false ? 'bad' : 'ok'}"><small>Router</small><strong>${h?.routerMs != null ? `${h.routerMs} ms` : r.ready ? 'OK' : '–'}</strong></div><div class="stat-box ${h ? (h.wanOk ? 'ok' : 'bad') : ''}"><small>${esc(t(['Ίντερνετ', 'Internet']))}</small><strong>${h ? (h.wanOk ? `${h.wanMs} ms` : esc(t(['Έπεσε', 'Down']))) : '–'}</strong></div><div class="stat-box"><small>${esc(t(['Συσκευές', 'Devices']))}</small><strong>${on.length} / ${dev.length}</strong></div></div>
      <p class="small">${esc(t([`${n(d => d.band === '5g' || d.band === '6g')} στα 5 GHz · ${n(d => d.band === '2.4g')} στα 2,4 GHz · ${n(d => d.wired || d.band === 'wired')} με καλώδιο`, `${n(d => d.band === '5g' || d.band === '6g')} on 5 GHz · ${n(d => d.band === '2.4g')} on 2.4 GHz · ${n(d => d.wired || d.band === 'wired')} wired`]))}</p>
      <ul class="caps" aria-label="${esc(t(['Τι μπορεί το router', 'What the router can do']))}">${[[r.canBlock !== false && (r.ready || m.ready), ['Παύση συσκευών', 'Pause devices']], [r.flow || m.ready, ['Mbps ανά συσκευή', 'Mbps per device']], [r.canRestart, ['Επανεκκίνηση', 'Restart']]].map(([ok, n]) => `<li class="${ok ? 'is-yes' : 'is-no'}">${ok ? I.check : I.x}<span>${esc(t(n))}<span class="sr">: ${esc(t(ok ? ['ναι', 'yes'] : ['όχι', 'no']))}</span></span></li>`).join('')}</ul>
      ${nodes.length ? `<div class="mini-rows">${nodes.map(o => `<div><span><span class="dot ${o.online === false ? 'bad' : ''}"></span> <b>${esc(o.name)}</b>${o.main ? ` <span class="small">${esc(t(['κύριο', 'main']))}</span>` : ''}</span><span class="small">${esc([o.model, o.ip].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>` : ''}
      <div class="hub-acts"><button class="mini-btn" type="button" data-do="health">${I.activity} ${esc(t(['Έλεγχος τώρα', 'Check now']))}</button>${r.page && r.name ? `<a class="mini-btn" href="${esc(r.page)}" target="_blank" rel="noreferrer">${I.router} ${esc(t(['Σελίδα router', 'Router page']))}</a>` : ''}${m.page ? `<a class="mini-btn" href="${esc(m.page)}" target="_blank" rel="noreferrer">${I.wifi} ${esc(t(['Σελίδα Deco', 'Deco page']))}</a>` : ''}${r.canRestart ? `<button class="mini-btn" type="button" data-set="restart">${I.refresh} ${esc(t(['Επανεκκίνηση', 'Restart']))}</button>` : ''}${mine ? `<button class="mini-btn" type="button" data-do="router-ip">${I.edit} ${esc(t(['Διεύθυνση', 'Address']))}</button>` : ''}${mine && r.primaryReady ? `<button class="mini-btn" type="button" data-do="forget">${esc(t(['Ξέχασε τον κωδικό', 'Forget the password']))}</button>` : ''}${mine && m.ready ? `<button class="mini-btn" type="button" data-do="forget-mesh">${esc(t(['Ξέχασε τον κωδικό του Deco', 'Forget the Deco password']))}</button>` : ''}</div>
    </div></section>`;
  }

  // What a home needs to run by itself. Each line that is missing has the one button that puts it right.
  function steps(v) {
    if (v.local === false || v.demo) return [];
    const r = v.router, m = v.mesh || {}, phones = v.away?.phones?.length || 0, left = v.devices.filter(d => x.usable(d) && !d.twin && x.lives(d) && !d.still && !d.owner && !d.sorted).length, open = r.primaryReady || m.ready;
    return [
      (r.found || r.primaryReady) && [!!r.primaryReady, I.router, [r.name || 'Router', r.name || 'Router'], r.primaryReady ? ['Συνδεδεμένο', 'Connected'] : ['Θέλει τον κωδικό του, μία φορά', 'Needs its password, once'], ['Σύνδεση', 'Connect'], 'data-unlock'],
      m.found && r.kind !== 'deco' && [!!m.ready, I.wifi, [m.name || 'TP-Link Deco', m.name || 'TP-Link Deco'], m.ready ? ['Συνδεδεμένο', 'Connected'] : ['Θέλει τον κωδικό του, μία φορά', 'Needs its password, once'], ['Σύνδεση', 'Connect'], 'data-unlock'],
      open && [!!v.people?.length && !left, I.users, ['Ποιανού είναι τι', 'Whose is what'], !v.people?.length ? ['Πες μου ποιοι μένουν εδώ', 'Tell me who lives here'] : left ? [left === 1 ? 'Μένει 1 συσκευή' : `Μένουν ${left} συσκευές`, left === 1 ? '1 device left' : `${left} devices left`] : ['Κάθε συσκευή στη θέση της', 'Every device in its place'], ['Ξεκινάμε', 'Start'], 'data-guide="go"'],
      v.away?.can !== false && [!!phones, I.phone, ['Το κινητό σου', 'Your phone'], phones ? [phones === 1 ? '1 συσκευή ελέγχει το σπίτι από παντού' : `${phones} συσκευές ελέγχουν το σπίτι από παντού`, phones === 1 ? '1 device controls the home from anywhere' : `${phones} devices control the home from anywhere`] : ['Έλεγξε το σπίτι από όπου κι αν είσαι', 'Control the home from wherever you are'], ['Σύνδεση', 'Connect'], 'data-do="phone"'],
      typeof v.autostart === 'boolean' && [v.autostart, I.power, ['Ξεκινάει με τα Windows', 'Starts with Windows'], v.autostart ? ['Ναι. Τα προγράμματα τρέχουν πάντα', 'Yes. Schedules always run'] : ['Αλλιώς τα προγράμματα σταματούν όταν κλείσει ο υπολογιστής', 'Otherwise schedules stop after the computer restarts'], ['Άνοιξέ το', 'Turn on'], 'data-autostart'],
    ].filter(Boolean);
  }
  function readyList(v) {
    const l = steps(v), done = l.filter(s => s[0]).length; if (!l.length) return '';
    return `<section class="set ready" id="readyList"><h3>${esc(t(done === l.length ? ['Όλα είναι έτοιμα', 'Everything is ready'] : ['Είναι όλα έτοιμα;', 'Is everything ready?']))} <span>${done} / ${l.length}</span></h3><div class="set-box">${l.map(([ok, ico, name, line, btn, attr]) => `<div class="set-row ${ok ? 'is-done' : 'is-todo'}"><span class="set-ico">${ok ? I.check : ico}</span><span class="set-txt"><b>${esc(t(name))}</b><small>${esc(t(line))}</small></span>${ok ? '' : `<button class="mini-btn" type="button" ${attr}>${esc(t(btn))}</button>`}</div>`).join('')}</div></section>`;
  }
  // On the first screen only one line, and only while something is missing.
  function readyLine(v) {
    const l = steps(v), miss = l.filter(s => !s[0]); if (!miss.length || hideReady()) return '';
    return `<div class="ready-line"><button type="button" data-tab="router" data-ready><span class="ready-dots" aria-hidden="true">${l.map(s => `<i class="${s[0] ? 'on' : ''}"></i>`).join('')}</span><span><b>${esc(t([`Έτοιμα ${l.length - miss.length} από ${l.length}`, `${l.length - miss.length} of ${l.length} ready`]))}</b><small>${esc(t(['Λείπει: ', 'Missing: ']) + miss.map(s => t(s[2])).join(', '))}</small></span>${I.next}</button><button type="button" class="x" data-ready-hide aria-label="${esc(t(['Να μη φαίνεται εδώ', 'Hide it here']))}">${I.x}</button></div>`;
  }
  const hideReady = set => { try { if (set) localStorage.setItem('diakoptis.ready', '1'); return localStorage.getItem('diakoptis.ready') === '1'; } catch { return !!set; } };

  function html(v, dev, ready) {
    const mine = v.local && !v.demo, p = v.prefs || {}, up = v.update, n = v.people?.length || 0, logs = v.log || [];
    const HELP = { guard: ['Κλείδωσε έξω άγνωστες συσκευές', 'Lock unknown devices out'], alert: ['Πες μου για νέες συσκευές', 'Tell me about new devices'], pc: ['Μηνύματα στον υπολογιστή', 'Messages on this computer'], win: ['Ξεκίνα μαζί με τα Windows', 'Start with Windows'], here: ['Ειδοποιήσεις σε αυτή τη συσκευή', 'Messages on this device'], week: ['Η εβδομάδα των παιδιών', 'The children’s week'], up: ['Να κοιτάζει μόνο του για νέα έκδοση', 'Look for a new version by itself'] };
    return `<div class="set-page">${readyList(v)}${network(v, dev)}
    ${group(['Το σπίτι', 'The home'], [
      row(I.users, ['Μέλη οικογένειας', 'Family members'], n ? [`${n} ${n === 1 ? 'μέλος' : 'μέλη'}`, `${n} ${n === 1 ? 'member' : 'members'}`] : ['Κανένα ακόμα', 'None yet'], '', 'data-person-manage'),
      row(I.home, ['Δωμάτια', 'Rooms'], [`${v.rooms?.length === 1 ? '1 δωμάτιο' : `${v.rooms?.length || 0} δωμάτια`}. Άλλαξε ονόματα, πρόσθεσε ή βγάλε`, `${v.rooms?.length === 1 ? '1 room' : `${v.rooms?.length || 0} rooms`}. Rename, add or remove`], '', 'data-set="rooms"'),
      ready && row(I.check, ['Ποιανού είναι τι', 'Whose is what'], ['Κάθε συσκευή στον άνθρωπο και στο δωμάτιό της', 'Every device to its person and room'], '', 'data-guide="people"'),
      row(I.search, ['Ποιο κινητό είναι ποιο;', 'Which phone is which?'], ['Κλείνεις το Wi-Fi του και το βρίσκω', 'Switch off its Wi-Fi and I will spot it'], '', 'data-do="find"'),
      row(I.refresh, ['Ψάξε ξανά για συσκευές', 'Look for devices again'], null, '', 'data-do="look"'),
    ])}
    ${group(['Ασφάλεια και μηνύματα', 'Safety and messages'], [
      ready && row(I.shield, HELP.guard, p.guardNewDevices ? ['Ό,τι καινούριο μπει στο Wi-Fi μένει χωρίς ίντερνετ μέχρι να το εγκρίνεις.', 'Anything new on the Wi-Fi stays without internet until you approve it.'] : ['Μια κλειστή συσκευή μπορεί να ξαναμπεί σαν «καινούρια». Με αυτό δεν περνάει.', 'A closed device can come back pretending to be new. This stops it.'], sw(p.guardNewDevices, 'data-guard', HELP.guard)),
      row(I.alert, HELP.alert, null, sw(p.alertNewDevices !== false, 'data-set="alertNew"', HELP.alert)),
      mine && row(I.bell, HELP.pc, ['Όταν ένα παιδί ζητάει χρόνο, χαλάει κάτι ή πέφτει το ίντερνετ', 'When a child asks for time, something breaks or the internet goes down'], sw(p.pcNotes !== false, 'data-pcnotes', HELP.pc)),
      APP && v.webPush && row(I.bell, HELP.here, ['Παιδιά που ζητάνε χρόνο, άγνωστες συσκευές, διακοπή του ίντερνετ', 'Children asking for time, unknown devices, internet outages'], sw(v.webPush.on, 'data-ph-notes', HELP.here)),
      v.people?.some(p => p.kid) && !v.demo && row(I.cal, HELP.week, ['Κάθε Κυριακή βράδυ, πόση ώρα πέρασε κάθε παιδί', 'Every Sunday evening, how long each child was online'], sw(p.weekly !== false, 'data-set="weekly"', HELP.week)),
      row(I.lock, ['Φίλτρο για ακατάλληλες σελίδες', 'Filter for adult pages'], v.shield ? { on: ['Επιβεβαιώθηκε', 'Confirmed'], partial: ['Δεν επιβεβαιώθηκε παντού', 'Not confirmed everywhere'], pc: ['Μόνο σε αυτόν τον υπολογιστή', 'Only on this computer'], off: ['Δεν υπάρχει', 'There is none'], unknown: ['Δεν ελέγχθηκε', 'Not checked'] }[v.shield.state] : ['Δες αν το σπίτι έχει και πώς μπαίνει', 'See if the home has one and how to set it'], '', 'data-ph-filter'),
      mine && v.push?.on && row(I.phone, ['Μηνύματα με το ntfy', 'Messages with ntfy'], v.push?.on ? ['Ανοιχτά', 'On'] : ['Κλειστά', 'Off'], '', 'data-do="push"'),
    ])}
    ${group(['Αυτή η εφαρμογή', 'This app'], [
      !v.demo && (v.away?.can || mine) && row(I.phone, ['Κινητά και άλλοι υπολογιστές', 'Phones and other computers'], v.away?.phones?.length ? [`${v.away.phones.length === 1 ? '1 συσκευή ελέγχει' : `${v.away.phones.length} συσκευές ελέγχουν`} το σπίτι από παντού`, `${v.away.phones.length === 1 ? '1 device controls' : `${v.away.phones.length} devices control`} the home from anywhere`] : ['Έλεγξε το σπίτι από όπου κι αν είσαι', 'Control the home from wherever you are'], '', 'data-do="phone"'),
      !v.demo && (APP || mine) && !standalone() && row(I.download, ['Εγκατάσταση σαν εφαρμογή', 'Install as an app'], ['Δικό της εικονίδιο και παράθυρο', 'Its own icon and window'], '', 'data-ph-setup'),
      row(I.sun, ['Εμφάνιση', 'Look'], null, seg(['Εμφάνιση', 'Look'], [['auto', ['Αυτόματα', 'Auto'], 'data-theme="auto"'], ['day', ['Μέρα', 'Day'], 'data-theme="day"'], ['night', ['Νύχτα', 'Night'], 'data-theme="night"']], x.theme())),
      row(I.globe, ['Γλώσσα', 'Language'], null, seg(['Γλώσσα', 'Language'], [[0, ['Ελληνικά', 'Ελληνικά'], 'data-lang="0"'], [1, ['English', 'English'], 'data-lang="1"']], x.lang())),
      mine && typeof v.autostart === 'boolean' && row(I.power, HELP.win, ['Χρειάζεται για προγράμματα και χρονοδιακόπτες', 'Schedules and timers need it'], sw(v.autostart, 'data-autostart', HELP.win)),
      row(I.download, ['Αντίγραφο ρυθμίσεων', 'Back up settings'], ['Ένα αρχείο χωρίς κωδικούς', 'One file, without passwords'], `<span class="set-two"><button class="mini-btn" type="button" data-do="export">${esc(t(['Αποθήκευση', 'Save']))}</button><button class="mini-btn" type="button" data-do="import">${esc(t(['Επαναφορά', 'Restore']))}</button></span>`),
    ])}
    ${mine && up ? (() => {
      const st = upTrack?.state || up.state || '';
      const tgt = upTrack?.target || up.target || up.found?.version || '';
      const busyUp = ['downloading', 'downloaded', 'restarting'].includes(st) || !!up.busy;
      const stateTitle = st === 'downloading' ? ['Λήψη νέας έκδοσης…', 'Downloading new version…']
        : st === 'downloaded' ? [`Λήφθηκε η ${tgt}`, `Downloaded ${tgt}`]
        : st === 'restarting' ? [`Επανεκκίνηση στη ${tgt}…`, `Restarting into ${tgt}…`]
        : st === 'verified' ? [`Επαληθεύτηκε η ${v.version}`, `Verified ${v.version}`]
        : st === 'rolled_back' ? [`Έγινε επαναφορά στην ${v.version}`, `Rolled back to ${v.version}`]
        : up.found ? [`Βγήκε η ${up.found.version}`, `Version ${up.found.version} is out`]
        : [`Έχεις την ${v.version}`, `You have ${v.version}`];
      const stateSub = st === 'downloading' ? ['Κατεβαίνει και ελέγχεται η ακεραιότητα του αρχείου…', 'Downloading and verifying package integrity…']
        : st === 'downloaded' ? ['Ετοιμάζεται η αντικατάσταση αρχείων…', 'Preparing file replacement…']
        : st === 'restarting' ? ['Περιμένω να απαντήσει η νέα έκδοση για επαλήθευση.', 'Waiting for the new version to respond and verify.']
        : st === 'verified' ? ['Η αναβάθμιση ολοκληρώθηκε και επαληθεύτηκε.', 'The update completed and was verified.']
        : st === 'rolled_back' ? [`Η έκδοση ${tgt || 'νέα'} δεν ξεκίνησε, οπότε επανήλθε η προηγούμενη.`, `Version ${tgt || 'new'} did not start, so the previous one is back.`]
        : up.found ? (up.found.notes || ['Οι ρυθμίσεις σου μένουν όπως είναι', 'Your settings stay as they are'])
        : up.checked ? [`Είναι η πιο καινούρια (${clock(up.checked)})`, `It is the newest (${clock(up.checked)})`] : null;
      const btnText = st === 'downloading' ? ['Λήψη…', 'Downloading…']
        : st === 'downloaded' ? ['Λήφθηκε…', 'Downloaded…']
        : st === 'restarting' ? ['Επανεκκίνηση…', 'Restarting…']
        : ['Βάλ’ την', 'Install'];
      return group(['Έκδοση', 'Version'], [
        row(st === 'rolled_back' ? I.alert : up.found && st !== 'verified' ? I.spark : I.check, stateTitle, stateSub, up.found || busyUp ? (up.can ? `<button class="mini-btn mint" type="button" data-set="install" ${busyUp ? 'disabled' : ''}>${esc(t(btnText))}</button>` : `<a class="mini-btn" href="${REPO}" target="_blank" rel="noreferrer">${esc(t(['Δες την', 'See it']))}</a>`) : `<button class="mini-btn" type="button" data-set="check">${esc(t(['Έλεγχος', 'Check']))}</button>`),
        row(I.clock, HELP.up, ['Μία φορά τη μέρα ζητάει ένα αρχείο από τη σελίδα του. Δεν στέλνει τίποτα για το σπίτι σου.', 'Once a day it asks its page for one file. It sends nothing about your home.'], sw(up.auto, 'data-set="autoUpdate"', HELP.up)),
      ]);
    })() : ''}
    <section class="set"><h3>${esc(t(['Τι έγινε', 'What happened']))}</h3><div class="hub-card">${logs.length ? `<ul class="log-list">${logs.map(e => `<li><time>${esc(new Date(e.at).toDateString() === new Date().toDateString() ? clock(e.at) : new Date(e.at).toLocaleDateString(x.lang() ? 'en-GB' : 'el-GR', { day: 'numeric', month: 'numeric' }) + ' ' + clock(e.at))}</time><span>${esc(t(e.text))}</span></li>`).join('')}</ul>` : `<p class="small">${esc(t(['Τίποτα ακόμα.', 'Nothing yet.']))}</p>`}</div></section>
    <p class="small set-help"><a href="${REPO}/issues" target="_blank" rel="noreferrer">${esc(t(['Κάτι δεν δουλεύει; Πες το μας', 'Something not working? Tell us']))}</a></p></div>`;
  }

  /* ---- the rooms of this home ---- */
  function rooms(focus) {
    edit ||= x.view().rooms.map(r => ({ id: r.id, look: r.look, name: r.name[x.lang()] }));
    show(`<header class="plain"><div><h2>${esc(t(['Τα δωμάτια', 'The rooms']))}</h2><p>${esc(t(['Με τη σειρά που θα φαίνονται.', 'In the order they will be shown.']))}</p></div>${xBtn()}</header>
      <form id="rForm" class="sheet" style="padding:0"><ol class="room-list">${edit.map((r, i) => `<li><span class="room-move"><button type="button" data-room-up="${i}" ${i ? '' : 'disabled'} aria-label="${esc(t(['Πιο πάνω', 'Move up']))}">${I.up}</button></span><input data-room-name="${i}" maxlength="24" required value="${esc(r.name)}" aria-label="${esc(t(['Όνομα δωματίου', 'Room name']))}"><select data-room-look="${i}" aria-label="${esc(t(['Εικόνα', 'Picture']))}">${Object.entries(LOOKS).map(([k, n]) => `<option value="${k}" ${k === r.look ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select><button class="room-del" type="button" data-room-del="${i}" ${edit.length > 1 ? '' : 'disabled'} aria-label="${esc(t(['Βγάλε το', 'Remove']))}">${I.trash}</button></li>`).join('')}</ol>
      <p class="small">${esc(t(['Δεξιά διαλέγεις ποια εικόνα θα έχει στο σπίτι. Αν βγάλεις ένα δωμάτιο, οι συσκευές του πάνε σε άλλο.', 'On the right you pick its picture in the house. If you remove a room, its devices move to another.']))}</p>
      ${edit.length < MOST ? `<button class="btn quiet" type="button" data-room-add>${I.plus} ${esc(t(['Νέο δωμάτιο', 'New room']))}</button>` : ''}<button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button></form>`);
    const f = sheet.querySelector('#rForm');
    f.oninput = e => { const a = e.target.dataset; if (a.roomName) edit[a.roomName].name = e.target.value; };
    f.onchange = e => { const a = e.target.dataset; if (!a.roomLook) return; const r = edit[a.roomLook], was = t(LOOKS[r.look]); r.look = e.target.value; if (!r.name.trim() || r.name === was) { r.name = t(LOOKS[r.look]); rooms(); } };
    f.onsubmit = async e => { e.preventDefault(); try { await act('saveRooms', { rooms: edit.map(r => ({ ...r, name: LOOKS[r.look].includes(r.name.trim()) && r.id === r.look ? '' : r.name })) }); edit = null; sheet.close(); say(t(['Αποθηκεύτηκε.', 'Saved.'])); } catch (y) { say(wrong(y)); } };
    if (focus !== undefined) { const i = sheet.querySelector(`[data-room-name="${focus}"]`); i?.focus(); i?.select(); }
  }

  function restart() {
    const n = x.view().router.name || 'Router';
    show(`<header class="plain"><div><h2>${esc(t([`Επανεκκίνηση: ${n}`, `Restart ${n}`]))}</h2></div>${xBtn()}</header><p>${esc(t(['Το ίντερνετ κόβεται σε όλο το σπίτι για 2 με 3 λεπτά. Ό,τι είναι κλειστό μένει κλειστό.', 'The whole house loses the internet for 2 to 3 minutes. What is closed stays closed.']))}</p><button class="btn danger" type="button" data-set="restart-yes">${esc(t(['Κάνε επανεκκίνηση', 'Restart it']))}</button><button class="btn quiet" type="button" data-x>${esc(t(['Άσ’ το', 'Leave it']))}</button>`);
  }

  function click(s) {
    if ('roomAdd' in s) { let n = 1; while (edit.some(r => r.id === 'r-' + n) || x.view().rooms.some(r => r.id === 'r-' + n)) n++; edit.push({ id: 'r-' + n, look: 'bedroom', name: t(['Νέο δωμάτιο', 'New room']) }); rooms(edit.length - 1); return true; }
    if (s.roomUp) { const i = +s.roomUp; [edit[i - 1], edit[i]] = [edit[i], edit[i - 1]]; rooms(); sheet.querySelector(`[data-room-up="${i - 1}"]:not(:disabled)`)?.focus(); return true; }
    if (s.roomDel) { edit.splice(+s.roomDel, 1); rooms(); return true; }
    if (!s.set) return false;
    const v = x.view(), fail = e => say(wrong(e));
    if (s.set === 'rooms') { edit = null; rooms(); }
    else if (s.set === 'alertNew') act('prefs', { alertNewDevices: v.prefs?.alertNewDevices === false }).catch(fail);
    else if (s.set === 'weekly') act('prefs', { weekly: v.prefs?.weekly === false }).catch(fail);
    else if (s.set === 'autoUpdate') act('prefs', { updates: !v.update?.auto }).then(() => !v.update?.auto && act('checkUpdate').catch(() => {})).catch(fail);
    else if (s.set === 'check') { say(t(['Κοιτάζω…', 'Looking…']), 2000); act('checkUpdate').then(r => say(t(r.found ? [`Βγήκε η ${r.found.version}.`, `Version ${r.found.version} is out.`] : ['Έχεις την πιο καινούρια.', 'You have the newest.']))).catch(fail); }
    else if (s.set === 'install') {
      const from = v.version, target = v.update?.found?.version || '';
      upTrack = { state: 'downloading', target, from }; x.repaint();
      act('applyUpdate').then(r => {
        const want = r?.version || target;
        upTrack = { state: 'restarting', target: want, from }; x.repaint();
        say(t([`Λήφθηκε η ${want}. Γίνεται επανεκκίνηση για επαλήθευση…`, `Downloaded ${want}. Restarting to verify…`]), 20000);
        verifyRestart(want, from);
      }).catch(e => { upTrack = null; x.repaint(); fail(e); });
    }
    else if (s.set === 'restart') restart();
    else if (s.set === 'restart-yes') { sheet.close(); say(t(['Ξεκινάει πάλι…', 'Restarting…']), 6000); act('restartRouter').catch(fail); }
    return true;
  }
  async function verifyRestart(want, from) {
    let sawDown = false;
    for (let i = 0; i < 35; i++) {
      await new Promise(r => setTimeout(r, 1000));
      const curState = x.view()?.update?.state;
      if (curState === 'rolled_back') {
        upTrack = { state: 'rolled_back', target: want, from }; x.repaint();
        say(t([`Η έκδοση ${want} δεν ξεκίνησε — έγινε επαναφορά στην ${from}.`, `Version ${want} did not start — rolled back to ${from}.`]), 12000);
        return;
      }
      try {
        const r = await fetch('api/version', { headers: { 'X-Home': '1' }, cache: 'no-store' });
        if (!r.ok) { sawDown = true; continue; }
        const j = await r.json();
        if (j?.version === want) {
          upTrack = { state: 'verified', target: want, from }; x.repaint();
          say(t([`Επαληθεύτηκε η έκδοση ${want}.`, `Verified version ${want}.`]), 8000);
          if (!hasUnsavedWork()) setTimeout(() => { if (!hasUnsavedWork()) location.reload(); }, 600);
          return;
        }
        if (sawDown && j?.version === from) {
          upTrack = { state: 'rolled_back', target: want, from }; x.repaint();
          say(t([`Η έκδοση ${want} δεν ξεκίνησε — έγινε επαναφορά στην ${from}.`, `Version ${want} did not start — rolled back to ${from}.`]), 12000);
          return;
        }
      } catch { sawDown = true; }
    }
  }
  return { readyLine, hideReady, html, click, rooms: () => { edit = null; rooms(); }, closed() { edit = null; } };
}
