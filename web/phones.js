// The phones and computers that reach this home from anywhere: a code to let one in, a list, and one press to take it back.
import { showCode } from './seal.js';
import { APP, canNotes, canOffer, how, install, notesOff, notesOn, onOffer, standalone } from './install.js';

export function makePhones(x) {
  const { t, esc, I, show, xBtn, say, wrong, clock, put1 } = x, sheet = document.querySelector('#sheet'), act = (a, b) => x.wire().act(a, b);
  let on = '', qr = null, pair = null, pairTimer = 0, hadIds = new Set(); onOffer(() => x.repaint());
  const A = () => x.view()?.away || {}, kidName = id => x.view().people?.find(p => p.id === id)?.name || '';
  const svg = text => { const c = qr(0, 'M'); c.addData(text); c.make(); return c.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
  const stopTick = () => { clearInterval(pairTimer); pairTimer = 0; };
  const leftText = until => { const s = Math.max(0, Math.ceil((until - Date.now()) / 1000)), m = Math.floor(s / 60), r = s % 60; return `${m}:${String(r).padStart(2, '0')}`; };
  const seen = p => p.live ? t(['Ανοιχτό τώρα', 'Open now']) : !p.seen ? t(['Δεν έχει ανοίξει ακόμα', 'Not opened yet']) : new Date(p.seen).toDateString() === new Date().toDateString() ? t([`Τελευταία φορά ${clock(p.seen)}`, `Last seen ${clock(p.seen)}`]) : t([`Τελευταία φορά ${new Date(p.seen).toLocaleDateString('el-GR', { day: 'numeric', month: 'long' })}`, `Last seen ${new Date(p.seen).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`]);

  function open() {
    const v = x.view(); if (v.demo) return sample(); if (!A().can) return x.wifiOnly();
    stopTick(); pair = null;
    show(`<header class="plain"><div><h2>${esc(t(['Ο Διακόπτης παντού', 'Homeswitch anywhere']))}</h2><p>${esc(t(['Σε κινητό, τάμπλετ ή άλλον υπολογιστή, και όταν λείπεις από το σπίτι.', 'On a phone, tablet or another computer, also when you are away.']))}</p></div>${xBtn()}</header><div id="phBody" class="ph-body"></div>`); on = 'list'; live();
  }
  function sample() { show(`<header class="plain"><div><h2>${esc(t(['Ο Διακόπτης παντού', 'Homeswitch anywhere']))}</h2><p>${esc(t(['Στο δικό σου σπίτι εδώ βγαίνει ένας κωδικός QR. Τον σκανάρεις μία φορά και ελέγχεις το σπίτι από όπου κι αν είσαι.', 'In your own home a QR code appears here. Scan it once and control the home from wherever you are.']))}</p></div>${xBtn()}</header><a class="btn" href="../">${esc(t(['Βάλ’ το στον υπολογιστή σου', 'Put it on your computer']))}</a>`); }
  function showExpired(b) {
    stopTick(); on = 'expired';
    const kid = pair?.kid || '';
    put1(b, `<p class="ph-state is-mid">${I.alert}<span>${esc(t(['Ο κωδικός έληξε. Ζήτησε καινούριο για να συνδέσεις τη συσκευή.', 'This code has expired. Get a new one to connect the device.']))}</span></p><button class="btn" type="button" data-ph-retry="${esc(kid)}">${esc(t(['Νέος κωδικός', 'New code']))}</button><button class="btn quiet" type="button" data-ph-back>${esc(t(['Πίσω', 'Back']))}</button>`);
  }
  async function add(kid = '') {
    if (x.view().demo) return sample(); qr ||= (await import('./qrcode.mjs')).qrcode;
    stopTick(); hadIds = new Set((A().phones || []).map(p => p.id));
    let r; try { r = await act('pairPhone', { kid }); } catch (e) { return say(wrong(e)); }
    const who = kidName(kid); on = 'code'; pair = { id: r.id || '', code: r.code, until: r.until, kid, seenServer: false };
    show(`<header class="plain"><div><h2>${esc(kid ? t([`Στο κινητό: ${who}`, `On ${who}’s phone`]) : t(['Νέο κινητό', 'New phone']))}</h2></div>${xBtn()}</header><div id="phBody" class="ph-body"><p>${esc(kid ? t(['Πάρε το κινητό του παιδιού και σκάναρε με την κάμερα:', 'Take the child’s phone and scan with its camera:']) : t(['Σκάναρε με την κάμερα του κινητού:', 'Scan with the camera of the phone:']))}</p><div class="qr">${svg(r.link)}</div><div class="ph-code"><small>${esc(t([`ή άνοιξε το ${new URL(r.link).host}/app και γράψε`, `or open ${new URL(r.link).host}/app and type`]))}</small><b>${esc(showCode(r.code))}</b><small id="phLeft">${esc(t([`Ισχύει ως τις ${clock(r.until)} (${leftText(r.until)}), για μία συσκευή.`, `Good until ${clock(r.until)} (${leftText(r.until)}), for one device.`]))}</small></div>${kid ? `<p class="small">${esc(t(['Βλέπει μόνο τον χρόνο και τις δουλειές του. Δεν μπορεί να ανοίξει ή να κλείσει τίποτα.', 'They only see their time and tasks. They cannot open or close anything.']))}</p>` : ''}</div>`);
    pairTimer = setInterval(() => {
      if (on !== 'code' || !pair || !sheet.open) { stopTick(); return; }
      const b = sheet.querySelector('#phBody'); if (!b) { stopTick(); return; }
      if (Date.now() >= pair.until) { showExpired(b); return; }
      const el = b.querySelector('#phLeft');
      if (el) el.textContent = t([`Ισχύει ως τις ${clock(pair.until)} (${leftText(pair.until)}), για μία συσκευή.`, `Good until ${clock(pair.until)} (${leftText(pair.until)}), for one device.`]);
    }, 1000);
  }
  function live() {
    if (!on) return; const b = sheet.querySelector('#phBody'), a = A(); if (!b || !sheet.open) { stopTick(); on = ''; return; }
    if (on === 'code' && pair) {
      const matched = pair.id && a.paired?.id === pair.id
        ? a.phones?.find(p => p.id === a.paired.phoneId)
        : !pair.id ? a.phones?.find(p => !hadIds.has(p.id)) : null;
      if (matched) {
        stopTick(); on = 'name'; pair = null; if (navigator.vibrate) navigator.vibrate(20);
        b.innerHTML = `<div class="ph-ok">${I.check}</div><h3>${esc(t(['Συνδέθηκε!', 'Connected!']))}</h3>${matched.kid ? '' : `<form id="phName"><label for="phN">${esc(t(['Πώς να το λέω;', 'What should I call it?']))}</label><input id="phN" maxlength="30" value="${esc(matched.name)}"></form>`}<button class="btn" type="button" data-ph-done="${esc(matched.id)}">${esc(t(['Έτοιμο', 'Done']))}</button>`;
        const f = b.querySelector('form'); if (f) { f.onsubmit = e => { e.preventDefault(); b.querySelector('[data-ph-done]').click(); }; f.querySelector('input').select(); } return;
      }
      if (Date.now() >= pair.until) { showExpired(b); return; }
      const active = a.pairStatus !== undefined ? a.pairStatus : a.pairing;
      if (active && (!pair.id || active.id === pair.id)) pair.seenServer = true;
      else if (active === null && pair.seenServer) { showExpired(b); return; }
      else if (active && pair.id && active.id !== pair.id && pair.seenServer) { showExpired(b); return; }
      return;
    }
    if (on !== 'list') return; const v = x.view(), l = a.phones || [];
    put1(b, `${a.on && !a.up && v.local ? `<p class="ph-warn">${I.alert}<span>${esc(t(['Δεν έχω σύνδεση με έξω αυτή τη στιγμή. Ξαναδοκιμάζω μόνος μου.', 'There is no connection to the outside right now. I keep trying.']))}</span></p>` : ''}
      ${l.length ? `<div class="ph-list">${l.map(p => `<div class="ph-row"><span class="set-ico">${p.kid ? I.users : I.phone}</span><span class="set-txt"><b>${esc(p.name)}${p.id === a.me ? ` <em>${esc(t(['αυτό εδώ', 'this one']))}</em>` : ''}</b><small>${p.live ? '<i class="dot"></i> ' : ''}${esc([p.kid ? t(['Σελίδα παιδιού', 'Child’s page']) : '', seen(p), p.push ? t(['με ειδοποιήσεις', 'with messages']) : ''].filter(Boolean).join(' · '))}</small></span><button class="mini-btn" type="button" data-ph-out="${esc(p.id)}" aria-label="${esc(t(['Αφαίρεση: ', 'Remove: ']) + p.name)}">${I.trash}</button></div>`).join('')}</div>` : `<ul class="ph-why"><li>${I.globe}<span>${esc(t(['Δουλεύει και με δεδομένα, από όπου κι αν είσαι.', 'Works on mobile data too, wherever you are.']))}</span></li><li>${I.lock}<span>${esc(t(['Όλα ταξιδεύουν κλειδωμένα. Τα ανοίγουν μόνο το κινητό και αυτός ο υπολογιστής.', 'Everything travels locked. Only the phone and this computer can open it.']))}</span></li><li>${I.bell}<span>${esc(t(['Ειδοποιήσεις όταν ένα παιδί ζητάει χρόνο ή πέφτει το ίντερνετ.', 'Messages when a child asks for time or the internet goes down.']))}</span></li></ul>`}
      ${v.local ? `<button class="btn" type="button" data-ph-add>${I.plus} ${esc(t(['Νέο κινητό', 'New phone']))}</button>` : `<p class="small">${esc(t(['Νέο κινητό γονιού μπαίνει μόνο από τον υπολογιστή του σπιτιού.', 'A new parent’s phone is added only from the home computer.']))}</p>`}
      ${v.local ? `<p class="small">${esc(t(['Ο υπολογιστής του σπιτιού πρέπει να είναι ανοιχτός.', 'The home computer must stay on.']))}</p><p class="ph-links"><button class="link" type="button" data-ph-wifi>${esc(t(['Μόνο μέσα στο Wi-Fi', 'Only inside the Wi-Fi']))}</button>${a.on ? `<button class="link" type="button" data-ph-off>${esc(t(['Κλείσε την πρόσβαση από έξω', 'Turn off access from outside']))}</button>` : ''}</p>` : ''}`);
  }
  // Inside the app: the messages of this phone.
  async function notes(want) {
    if (!canNotes()) return say(t(standalone() ? ['Αυτό το κινητό δεν δέχεται ειδοποιήσεις.', 'This phone does not take messages.'] : ['Πρώτα βάλε την εφαρμογή στην αρχική οθόνη και άνοιξέ την από εκεί.', 'First add the app to the home screen and open it from there.']), 7000);
    try { if (want) { await notesOn(x.wire(), x.view().webPush.key); await act('pushTry'); say(t(['Έτοιμο. Σου έστειλα μία για δοκιμή.', 'Done. I sent you one to try.'])); } else { await notesOff(x.wire()); say(t(['Σταμάτησαν.', 'Turned off.'])); } }
    catch (e) { say(e?.error === 'denied' ? t(['Το κινητό δεν τις επιτρέπει. Άλλαξέ το από τις ρυθμίσεις του, στις Ειδοποιήσεις.', 'The phone does not allow them. Change it in its settings, under Notifications.']) : wrong(e), 8000); }
  }
  async function setup() {
    if (canOffer()) { await install(); return; }
    show(`<header class="plain"><div><h2>${esc(t(['Σαν κανονική εφαρμογή', 'Like a normal app']))}</h2><p>${esc(t(['Με δικό της εικονίδιο και δικό της παράθυρο.', 'With its own icon and its own window.']))}</p></div>${xBtn()}</header><ol class="steps">${how().map(s => `<li>${esc(t(s))}</li>`).join('')}</ol>`);
  }
  // Is there a filter for adult pages on this home's line?
  function filter() {
    const f = x.view().shield, deco = x.view().mesh?.found || x.view().router.kind === 'deco';
    const S = {
      on: ['ok', ['Το φίλτρο επιβεβαιώθηκε στο router και σε αυτόν τον υπολογιστή.', 'The filter was confirmed on the router and this computer.']],
      partial: ['mid', ['Η προστασία δεν επιβεβαιώθηκε σε όλες τις συσκευές.', 'Protection was not confirmed on all devices.']],
      pc: ['mid', ['Η προστασία δεν επιβεβαιώθηκε σε όλες τις συσκευές.', 'Protection was not confirmed on all devices.']],
      off: ['bad', ['Δεν υπάρχει φίλτρο. Οι σελίδες για ενηλίκους ανοίγουν κανονικά.', 'There is no filter. Adult pages open normally.']],
      unknown: ['mid', ['Δεν μπόρεσα να το ελέγξω. Δοκίμασε ξανά σε λίγο.', 'I could not check. Try again in a moment.']],
    }[f?.state];
    const probeWord = s => ({ on: ['Ενεργό', 'Active'], off: ['Ανενεργό', 'Off'], unknown: ['Άγνωστο', 'Unknown'] }[s] || ['Άγνωστο', 'Unknown']);
    const probeCls = s => s === 'on' ? 'is-ok' : s === 'off' ? 'is-bad' : 'is-mid';
    const breakdown = f && (f.router || f.pc) ? `<dl class="ph-checks"><div><dt>${esc(t(['Έλεγχος router (DNS)', 'Router DNS check']))}</dt><dd class="${probeCls(f.router)}">${esc(t(probeWord(f.router)))}</dd></div><div><dt>${esc(t(['Έλεγχος υπολογιστή', 'This computer check']))}</dt><dd class="${probeCls(f.pc)}">${esc(t(probeWord(f.pc)))}</dd></div></dl>${f.router === 'on' && f.pc === 'off' ? `<p class="small">${esc(t(['Το router φιλτράρει, αλλά αυτός ο υπολογιστής παρέκαμψε το DNS του (π.χ. ιδιωτικό DNS, IPv6 ή ρυθμίσεις browser).', 'The router filters, but this computer bypassed its DNS (e.g. private DNS, IPv6 or browser settings).']))}</p>` : ''}` : '';
    show(`<header class="plain"><div><h2>${esc(t(['Φίλτρο για ακατάλληλες σελίδες', 'Filter for adult pages']))}</h2><p>${esc(t(['Το ίδιο το δίκτυο του σπιτιού σταματάει σελίδες για ενηλίκους και επικίνδυνες σελίδες.', 'The home network itself stops adult and dangerous pages.']))}</p></div>${xBtn()}</header>${S ? `<p class="ph-state is-${S[0]}">${S[0] === 'ok' ? I.check : I.alert}<span>${esc(t(S[1]))}</span></p>` : ''}${breakdown}<button class="btn" type="button" data-ph-check>${esc(t(f ? ['Έλεγξε ξανά', 'Check again'] : ['Έλεγξε το σπίτι μου', 'Check my home']))}</button>${f?.state === 'on' ? '' : `<div class="box"><b>${esc(t(['Πώς το βάζεις, μία φορά', 'How to set it, once']))}</b><ol class="steps">${(deco ? [['Άνοιξε στο κινητό την εφαρμογή Deco, μέσα στο Wi-Fi του σπιτιού.', 'Open the Deco app on your phone, on the home Wi-Fi.'], ['Πάτα More → Internet Connection → IPv4 → DNS Address και διάλεξε Manual. Αν δεν το βρεις εκεί: More → Advanced → DHCP Server.', 'Tap More → Internet Connection → IPv4 → DNS Address and choose Manual. If it is not there: More → Advanced → DHCP Server.']] : [['Άνοιξε τη σελίδα του router και βρες τις ρυθμίσεις DNS.', 'Open the page of the router and find the DNS settings.']]).map(s => `<li>${esc(t(s))}</li>`).join('')}<li>${esc(t(['Γράψε αυτά τα δύο και αποθήκευσε:', 'Write these two and save:']))} <b class="ph-dns">1.1.1.3</b> <b class="ph-dns">1.0.0.3</b></li></ol></div>`}<p class="small">${esc(t(['Είναι η δωρεάν υπηρεσία «1.1.1.1 for Families» της Cloudflare. Δεν τα πιάνει όλα: τα δεδομένα του κινητού, ένα VPN ή «ιδιωτικό DNS» στο κινητό το παρακάμπτουν.', 'It is the free “1.1.1.1 for Families” service of Cloudflare. It does not catch everything: mobile data, a VPN or “private DNS” on a phone go around it.']))}</p>`);
  }

  function click(s) {
    if ('phAdd' in s) { add(); return true; } if (s.phKid) { add(s.phKid); return true; } if ('phRetry' in s) { add(s.phRetry); return true; } if ('phWifi' in s) { stopTick(); on = ''; x.wifiOnly(); return true; }
    if ('phOff' in s) { act('awayOn', { on: false }).then(() => { sheet.close(); say(t(['Έκλεισε. Τα κινητά σου θα συνδεθούν ξανά αν το ανοίξεις.', 'Turned off. Your phones connect again if you turn it on.'])); }).catch(e => say(wrong(e))); return true; }
    if (s.phDone) { const n = sheet.querySelector('#phN')?.value.trim(), id = s.phDone; stopTick(); on = ''; (n ? act('phoneName', { id, name: n }) : Promise.resolve()).catch(() => {}).finally(() => open()); return true; }
    if (s.phOut) { const p = A().phones.find(o => o.id === s.phOut); if (!p) return true; stopTick(); on = '';
      show(`<header class="plain"><div><h2>${esc(t([`Να αφαιρεθεί: ${p.name};`, `Remove ${p.name}?`]))}</h2><p>${esc(t(['Χάνει αμέσως την πρόσβαση στο σπίτι. Για να ξαναμπεί θέλει νέο κωδικό.', 'It loses access to the home at once. To come back it needs a new code.']))}</p></div>${xBtn()}</header><button class="btn danger" type="button" data-ph-yes="${esc(p.id)}">${esc(t(['Αφαίρεση', 'Remove']))}</button><button class="btn quiet" type="button" data-ph-back>${esc(t(['Άσ’ το', 'Leave it']))}</button>`); return true; }
    if (s.phYes) { act('phoneOut', { id: s.phYes }).then(open).catch(e => say(wrong(e))); return true; } if ('phBack' in s || 'phones' in s) { open(); return true; }
    if ('phNotes' in s) { notes(!x.view().webPush?.on); return true; } if ('phSetup' in s) { setup(); return true; } if ('phFilter' in s) { filter(); return true; }
    if ('phCheck' in s) { if (x.view().demo) { say(t(['Στο δοκιμαστικό σπίτι αυτό δεν χρειάζεται.', 'The sample house does not need this.'])); return true; } const b = sheet.querySelector('[data-ph-check]'); b.disabled = true; b.textContent = t(['Ελέγχω…', 'Checking…']); act('filterCheck').then(r => { x.view().shield = r; if (sheet.open && b.isConnected) filter(); }).catch(e => { say(wrong(e)); b.disabled = false; }); return true; }
    return false;
  }
  const closed = () => { stopTick(); if (on === 'code' && x.view()?.away?.can) act('pairEnd').catch(() => {}); on = ''; pair = null; };
  // One quiet card on Home, until the home is on a phone or the person says no.
  function card() {
    const v = x.view(), no = k => { try { return localStorage.getItem('diakoptis.no.' + k); } catch { return 1; } }, c = (k, ico, h, p, attr, b) => `<div class="alert-card tip-card"><div class="alert-head"><span class="alert-ico">${ico}</span><div><b>${esc(t(h))}</b><small>${esc(t(p))}</small></div></div><div class="alert-btns"><button class="btn" type="button" ${attr}>${esc(t(b))}</button><button class="mini-btn" type="button" data-ph-no="${k}">${esc(t(['Όχι τώρα', 'Not now']))}</button></div></div>`;
    if (APP && canNotes() && v.webPush && !v.webPush.on && Notification.permission !== 'denied' && !no('notes')) return c('notes', I.bell, ['Να σε ειδοποιώ;', 'Shall I tell you?'], ['Όταν ένα παιδί ζητάει χρόνο, μπαίνει άγνωστη συσκευή ή πέφτει το ίντερνετ.', 'When a child asks for time, an unknown device joins or the internet goes down.'], 'data-ph-notes', ['Ναι', 'Yes']);
    if (v.local && !v.demo && v.router.ready && A().can && !A().phones.length && v.prefs?.guideDone !== false && !no('phone')) return c('phone', I.phone, ['Πάρε το σπίτι μαζί σου', 'Take the home with you'], ['Έλεγξέ το από το κινητό, όπου κι αν είσαι.', 'Control it from your phone, wherever you are.'], 'data-phones', ['Στο κινητό', 'On phone']);
    return '';
  }
  return { open, add, live, click, card, closed, no: k => { try { localStorage.setItem('diakoptis.no.' + k, '1'); } catch {} x.repaint(); } };
}
