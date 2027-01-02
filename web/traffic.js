// Rates reported by the router (KB/s) and an on-demand internet test (Mbps)
// are different measurements. Keep their labels and sample histories separate.
const dial = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.3 18a10 10 0 1 1 17.4 0M12 14l5-6M5 13h1m12 0h1M7.5 8.5l-.8-.8M12 6V5"/><circle cx="12" cy="14" r="1.7"/></svg>';
const running = s => ['ping', 'down', 'up'].includes(s?.stage);
const full = ['Μέτρηση ταχύτητας', 'Speed test'];
const labels = {
  down: ['Λήψη', 'Download'], up: ['Αποστολή', 'Upload'], ping: ['Καθυστέρηση', 'Latency'],
  idle: ['Έτοιμο για μέτρηση', 'Ready to test'], done: ['Η μέτρηση ολοκληρώθηκε', 'Test complete'],
  error: ['Η μέτρηση διακόπηκε', 'Test interrupted'], stopped: ['Σταμάτησες τη μέτρηση', 'Test stopped'],
};
const arrows = { down: '↓', up: '↑', ping: '↔' };

export const mbps = kb => kb * 8 / 1000;
export const available = d => !!(d.measured && d.online && !d.blocked && !d.twin && d.kind !== 'router');

// The same picture must give the same text, or the whole strip is drawn again at every look.
function graph(samples, width, height, gid) {
  if (!samples.length) return '';
  const pts = samples.length === 1 ? [samples[0], samples[0]] : samples;
  const top = Math.max(1, ...pts.flat());
  const coords = j => pts.map((p, i) => [+(i / (pts.length - 1) * width).toFixed(1), +(height - 4 - p[j] / top * (height - 9)).toFixed(1)]);
  const down = coords(0), up = coords(1), last = down.at(-1);
  const line = arr => arr.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `M0,${height} L${down.map(([x, y]) => `${x},${y}`).join(' L')} L${width},${height} Z`;
  return `<svg class="trend" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--down)" stop-opacity=".28"/><stop offset="100%" stop-color="var(--down)" stop-opacity="0"/></linearGradient></defs>
    <path class="rate-fill" d="${area}" fill="url(#${gid})"/>
    <polyline class="rate-up" points="${line(up)}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity=".75" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline class="rate-down" points="${line(down)}" fill="none" stroke="currentColor" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>
    <circle class="rate-dot" cx="${last[0]}" cy="${last[1]}" r="2.6" fill="var(--down)"/>
  </svg>`;
}

export function quality(s) {
  if (s?.stage !== 'done' || !Number.isFinite(s.down)) return null;
  const d = s.down, u = Number.isFinite(s.up) ? s.up : null, p = Number.isFinite(s.ping) ? s.ping : null;
  const video = d >= 50 ? { level: 'great', text: ['Βίντεο 4K', '4K video'] }
    : d >= 15 ? { level: 'good', text: ['Βίντεο HD', 'HD video'] }
    : d >= 5 ? { level: 'ok', text: ['Βασικό βίντεο', 'Basic video'] }
    : { level: 'poor', text: ['Αργό βίντεο', 'Slow video'] };
  const calls = u === null ? { level: 'unknown', text: ['Κλήσεις: άγνωστο (χωρίς αποστολή)', 'Calls: unknown (no upload)'] }
    : u < 1.5 || d < 3 || (p !== null && p > 150) ? { level: 'poor', text: ['Πρόβλημα σε κλήσεις', 'Poor for calls'] }
    : u < 5 || d < 10 || (p !== null && p > 80) ? { level: 'ok', text: ['Βασικές κλήσεις', 'Basic calls'] }
    : p === null ? { level: 'unknown', text: ['Κλήσεις: άγνωστη καθυστέρηση', 'Calls: latency unknown'] }
    : d >= 25 && u >= 10 && p <= 50 ? { level: 'great', text: ['Άνετες κλήσεις', 'Smooth calls'] }
    : { level: 'good', text: ['Καλές κλήσεις', 'Good calls'] };
  const gaming = p === null ? { level: 'unknown', text: ['Gaming: άγνωστη καθυστέρηση', 'Gaming: latency unknown'] }
    : u === null ? { level: 'unknown', text: ['Gaming: άγνωστη αποστολή', 'Gaming: upload unknown'] }
    : p <= 35 && d >= 25 && u >= 5 ? { level: 'great', text: ['Άνετο gaming', 'Smooth gaming'] }
    : p <= 65 && d >= 10 && u >= 2 ? { level: 'good', text: ['Καλό gaming', 'Good gaming'] }
    : p <= 100 && d >= 5 && u >= 1 ? { level: 'ok', text: ['Βασικό gaming', 'Basic gaming'] }
    : { level: 'poor', text: ['Δύσκολο gaming', 'Poor for gaming'] };
  const uses = { video, calls, gaming };
  if (d >= 100 && u !== null && u >= 20 && p !== null && p <= 35) {
    return { cls: 'v-great', text: ['Εξαιρετική γραμμή · 4K, κλήσεις & gaming', 'Excellent line · 4K, calls & gaming'], uses };
  }
  if (d >= 40 && u !== null && u >= 10 && p !== null && p <= 65) {
    return { cls: 'v-good', text: ['Πολύ καλή · Άνετη για όλο το σπίτι', 'Very good · Smooth for the whole home'], uses };
  }
  if (u !== null && u < 1.5 && d >= 15) {
    return { cls: 'v-ok', text: ['Πολύ χαμηλή αποστολή · Καλή για βίντεο, δύσκολη για κλήσεις', 'Very low upload · Fine for video, poor for calls'], uses };
  }
  if (p === null && d >= 15) {
    return { cls: 'v-ok', text: ['Καλή ταχύτητα · άγνωστη καθυστέρηση', 'Good speed · latency unknown'], uses };
  }
  if (u === null && d >= 15) {
    return { cls: 'v-ok', text: ['Καλή λήψη · άγνωστη αποστολή', 'Good download · upload unknown'], uses };
  }
  if (d >= 15) {
    return { cls: 'v-ok', text: ['Καλή · Άνετη για βίντεο HD & περιήγηση', 'Good · Smooth for HD video & browsing'], uses };
  }
  return { cls: 'v-slow', text: ['Αργή · Μπορεί να κολλάει σε βίντεο ή κλήσεις', 'Slow · Video or calls may stutter'], uses };
}

export function makeTraffic({ t, esc, lang, put1, show, xBtn, wire, view, wrong, say, I, clock }) {
  const format = (n, dec = 1) => n == null ? '—' : n > 0 && n < .01 ? (lang() ? '<0.01' : '<0,01') : n.toLocaleString(lang() ? 'en-GB' : 'el-GR', { maximumFractionDigits: n < 1 ? 2 : dec });
  const val = (n, key) => `<span class="rate-${key}"><span aria-hidden="true">${arrows[key]}</span> ${esc(format(n))}</span>`;
  const time = at => new Date(at).toLocaleDateString(lang() ? 'en-GB' : 'el-GR', { day: 'numeric', month: 'short' }) + ' · ' + clock(at);
  const samples = new Map();
  const record = (key, at, down, up) => {
    let list = samples.get(key);
    if (!list || at - list.at > 45000) samples.set(key, list = []);
    if (list.at && at - list.at < 1500) return;
    list.at = at;
    list.push([down, up]);
    if (list.length > 40) list.shift();
  };
  function track(v) {
    const live = v.devices.filter(available);
    const ids = new Set(live.map(d => d.id));
    for (const id of samples.keys()) if (id !== 'home' && !ids.has(id)) samples.delete(id);
    for (const d of live) record(d.id, v.at, d.down, d.up);
    if (live.length) record('home', v.at, v.down, v.up);
    else samples.delete('home');
  }
  function home(v, disconnected) {
    const s = v.speedTest, active = running(s), last = s?.history?.[0];
    const devices = v.devices.filter(d => d.online && !d.twin && d.kind !== 'router');
    const measured = disconnected ? [] : devices.filter(available);
    const count = measured.length;
    const coverage = count < devices.length ? ` · ${count}/${devices.length}` : '';
    const top = count > 1 ? measured.reduce((best, d) => (d.down + d.up > (best?.down + best?.up || 0) ? d : best), null) : null;
    const topMbps = top ? mbps(top.down + top.up) : 0;
    const topHint = top && topMbps >= 1 ? `<span class="top-dev"><span>${esc(t(['Κυρίως: ', 'Top: ']) + t(top.name))}</span><b>${esc(format(topMbps))} Mbps</b></span>` : '';
    const use = count ? `<button type="button" class="traffic-live" data-traffic>
      <span class="traffic-copy"><small><i class="live-dot" aria-hidden="true"></i>${esc(t(['Χρήση τώρα', 'Live usage']) + coverage)} ${I.next}</small>
      <b>${val(mbps(v.down), 'down')} ${val(mbps(v.up), 'up')} <em>Mbps</em></b>${topHint}</span>
      ${graph(samples.get('home') || [], 115, 42, 'trendHome')}</button>` :
      `<div class="no-rates">${I.wifi}<span>${esc(t(disconnected ? ['Χάθηκε η σύνδεση', 'Connection lost'] : ['Χωρίς ζωντανά στοιχεία χρήσης', 'Live usage unavailable']))}</span></div>`;
    const note = active ? t(labels[s.stage]) + '…' : last && v.demo ? t(['Προσομοίωση', 'Simulation']) : last ? `↓ ${format(last.down)} Mbps · ${clock(last.at)}` : t(['Ταχύτητα ίντερνετ', 'Internet speed']);
    return `<div class="traffic-strip">${use}<button class="speed-launch ${active ? 'is-running' : ''}" type="button" data-speed aria-haspopup="dialog" ${disconnected ? 'disabled' : ''}>
      ${dial}<span><b>Speed test</b><small>${esc(note)}</small></span></button></div>`;
  }
  function row(d) {
    return `<span class="rates-now" aria-label="${esc(t(labels.down) + ' ' + format(mbps(d.down)) + ' Mbps, ' + t(labels.up) + ' ' + format(mbps(d.up)) + ' Mbps')}">${val(mbps(d.down), 'down')} ${val(mbps(d.up), 'up')} Mbps</span>`;
  }
  function card(d, amount, disconnected) {
    const live = !disconnected && available(d);
    const total = d.today > 0 || live ? `<div><dt>${esc(t(['Σήμερα', 'Today']))}</dt><dd>${esc(amount(d.today))}</dd></div>` : '';
    const fields = live ? ['down', 'up'].map(k => `<div><dt>${esc(t(labels[k]))}</dt><dd>${val(mbps(d[k]), k)} <em>Mbps</em></dd></div>`).join('') : '';
    const missing = disconnected ? ['Η σύνδεση διακόπηκε.', 'Connection lost.'] : d.blocked || !d.online ? ['Η συσκευή είναι εκτός σύνδεσης.', 'This device is offline.'] : ['Το router δεν δίνει μέτρηση για αυτή τη συσκευή τώρα.', 'The router has no reading for this device right now.'];
    return `${live || total ? `<dl>${fields}${total}</dl>` : ''}${live ? graph(samples.get(d.id) || [], 300, 58, 'trendCard') : ''}
      <p class="small">${esc(t(live ? ['Τρέχουσα χρήση της συσκευής. Η μέγιστη ταχύτητά της μπορεί να είναι μεγαλύτερη.', 'Current traffic on this device. Its maximum speed may be higher.'] : missing))}</p>`;
  }

  function open() {
    const ticks = Array.from({ length: 19 }, (_, i) => {
      const a = Math.PI + (i / 18) * Math.PI, r1 = 100, r2 = i % 3 === 0 ? 92 : 95;
      return `<line x1="${(130 + Math.cos(a) * r1).toFixed(1)}" y1="${(130 + Math.sin(a) * r1).toFixed(1)}" x2="${(130 + Math.cos(a) * r2).toFixed(1)}" y2="${(130 + Math.sin(a) * r2).toFixed(1)}" class="${i % 3 === 0 ? 'tick-maj' : 'tick-min'}"/>`;
    }).join('');
    show(`<header class="plain"><div><h2>${esc(t(full))}</h2><p>${esc(t(['Από τον υπολογιστή του σπιτιού', 'From the home computer']))}</p></div>${xBtn()}</header>
      <div id="testStats"><div class="speed-face" id="speedFace">
        <svg viewBox="0 0 260 144" aria-hidden="true"><defs>
          <linearGradient id="speedGradDown" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="var(--sea)"/><stop offset="100%" stop-color="var(--down)"/></linearGradient>
          <linearGradient id="speedGradUp" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="var(--up)"/><stop offset="100%" stop-color="var(--sea)"/></linearGradient>
        </defs><g class="meter-ticks">${ticks}</g><path d="M14 130a116 116 0 0 1 232 0" pathLength="100"/><path d="M14 130a116 116 0 0 1 232 0" pathLength="100" stroke-dasharray="0 100" class="meter-arc"/></svg>
        <div id="testNow"></div></div><b class="test-stage" id="testStage" role="status"></b><div id="testVerdict"></div><dl class="test-metrics" id="testMetrics"></dl><div id="testWrong" role="alert"></div></div>
      <p class="speed-about">${esc(t(view().demo
        ? ['Προσομοίωση με ενδεικτικές τιμές. Δεν μεταφέρονται δεδομένα.', 'Demo with simulated results. No test data is transferred.']
        : ['Το Wi-Fi και η κίνηση στο σπίτι επηρεάζουν το αποτέλεσμα. Με την έναρξη ανταλλάσσονται έως 60 MB δοκιμαστικών δεδομένων με το Cloudflare, που βλέπει τη δημόσια IP σου.', 'Wi-Fi and other traffic affect the result. Starting a test exchanges up to 60 MB of test data with Cloudflare, which sees your public IP.']))}</p>
      <button class="btn" type="button" id="testAction"></button><div id="testHistory"></div>`);
    paintTest();
  }
  function paintTest(disconnected = false) {
    const stats = document.querySelector('dialog[open] #testStats');
    if (!stats) return;
    const s = view().speedTest || { stage: 'idle', history: [] };
    const active = running(s), done = s.stage === 'done';
    const value = active ? s.sample : done ? s.down : null;
    const progress = ({ ping: 8, down: 10 + 45 * (s.part || 0), up: 56 + 42 * (s.part || 0), done: 100 })[s.stage] || 0;
    const stage = disconnected ? t(['Χάθηκε η σύνδεση', 'Connection lost']) : t(labels[s.stage]) + (active ? '…' : done ? ' · ' + clock(s.at) : '');
    const metrics = ['down', 'up', 'ping'].map(k => `<div><dt>${esc(t(labels[k]))}</dt><dd>${val(s[k], k)} <em>${k === 'ping' ? 'ms' : 'Mbps'}</em></dd></div>`).join('');
    const error = s.stage === 'error' ? `<p class="err">${esc(t(s.failed === 'up' ? ['Δεν ολοκληρώθηκε η αποστολή. Δοκίμασε ξανά.', 'Upload did not complete. Try again.'] : ['Έλεγξε τη σύνδεση και δοκίμασε ξανά.', 'Check the connection and try again.']))}</p>` : '';
    const q = quality(s);
    // The arc stays the same element, so it can glide from one reading to the next.
    const arc = stats.querySelector('.meter-arc');
    arc.setAttribute('stroke-dasharray', `${progress} 100`);
    arc.classList.toggle('sending', s.stage === 'up');
    document.getElementById('speedFace')?.classList.toggle('is-running', active);
    put1(document.getElementById('testNow'), value != null ? `<strong>${esc(format(value, value < 100 ? 1 : 0))}</strong><small>${done ? esc(t(labels.down)) + ' · ' : ''}Mbps</small>` : dial);
    put1(document.getElementById('testStage'), esc(stage));
    const useHtml = q?.uses ? `<div class="test-uses">${Object.values(q.uses).map(u => `<span class="use-chip is-${u.level}">${esc(t(u.text))}</span>`).join('')}</div>` : '';
    put1(document.getElementById('testVerdict'), q ? `<p class="test-verdict ${q.cls}">${esc(t(q.text))}</p>${useHtml}` : '');
    put1(document.getElementById('testMetrics'), metrics);
    put1(document.getElementById('testWrong'), error);
    const btn = document.getElementById('testAction');
    btn.disabled = disconnected;
    btn.classList.toggle('quiet', active);
    btn.textContent = t(active ? ['Διακοπή μέτρησης', 'Stop test'] : s.stage !== 'idle' ? ['Νέα μέτρηση', 'Test again'] : view().demo ? ['Δοκιμή σε προσομοίωση', 'Run simulation'] : ['Έναρξη μέτρησης', 'Start test']);
    btn.onclick = async () => {
      btn.disabled = true;
      try { await wire().act(active ? 'stopSpeed' : 'startSpeed'); }
      catch (e) { say(wrong(e)); btn.disabled = false; }
    };
    const earlier = s.history.slice(done ? 1 : 0);
    put1(document.getElementById('testHistory'), earlier.length ? `<h3>${esc(t(['Προηγούμενες μετρήσεις · Mbps', 'Earlier tests · Mbps']))}</h3>
      ${earlier.map(x => `<div class="test-entry"><time>${esc(time(x.at))}</time>${val(x.down, 'down')}${val(x.up, 'up')}<span>${x.ping != null ? `${x.ping} ms` : '—'}</span></div>`).join('')}` : '');
  }
  return { track, home, row, card, open, paintTest };
}
