// Διακόπτης: the whole house on one screen.
import { art, ROOM_ORDER } from './draw.js';
import { House } from './house.js';
import { Link } from './link.js';
import { makeFamily, COLORS } from './family.js';
import { makeGuide } from './guide.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: k => { try { return localStorage.getItem('diakoptis.' + k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem('diakoptis.' + k, v); } catch {} },
};
const q = new URLSearchParams(location.search), DEMO = q.has('demo') || document.documentElement.hasAttribute('data-demo');

let L = store.get('lang') === 'en' || (!store.get('lang') && !/^el/i.test(navigator.language || 'el') && DEMO) ? 1 : 0;
let themeMode = store.get('theme') || 'auto'; // 'auto' | 'day' | 'night'
let activeTab = store.get('tab') || 'devices'; // 'devices' | 'schedules' | 'router'
let by = store.get('by') || 'room'; // 'room' | 'people' | 'use'
let filterStatus = 'all'; // 'all' | 'on' | 'cut'
let searchTerm = '';
let view = null, down = null, openId = null, popTarget = null;
const busy = new Map(), powering = new Set(), past = new Map();

const t = p => Array.isArray(p) ? p[L] : p;
const n1 = (x, d = 1) => x.toLocaleString(L ? 'en-GB' : 'el-GR', { maximumFractionDigits: d });

/* ---- crisp inline SVG icons ---- */
const I = {
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 14.5A8.2 8.2 0 0 1 9.5 3.8a8.5 8.5 0 1 0 10.7 10.7z"/></svg>',
  auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 4v16" opacity=".4"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5V21M9 7h7M9 11h5"/></svg>',
  utensils: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v7a3 3 0 0 0 6 0V3M9 3v18M17 3v18M17 3c2.5 0 3.5 2 3.5 5.5S19.5 13 17 13"/></svg>',
  zap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4.5 13.5H12L11 22l8.5-11.5H12z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6.2V12c0 5 3.3 8.4 7.5 9.8 4.2-1.4 7.5-4.8 7.5-9.8V6.2z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2.5 9a14.5 14.5 0 0 1 19 0M6 13a9.5 9.5 0 0 1 12 0M9.5 17a4.5 4.5 0 0 1 5 0"/><circle cx="12" cy="20" r="1.2" fill="currentColor" stroke="none"/></svg>',
  devices: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="13" height="10" rx="2"/><path d="M7 18h5M9.5 14v4"/><rect x="15" y="10" width="6" height="10" rx="1.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  router: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13V8M12 13V6M17 13V8M7 16.5h.01M11 16.5h.01M15 16.5h2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4h6v3"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18h2"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 19.5c.8-3.2 3-5 6-5s5.2 1.8 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17.5 14.8c2 .5 3.2 1.8 3.5 4.2"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5M4 20h16"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 20h16"/></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.5-7 5 14 2.5-7H21"/></svg>',
  power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 3v9M6.8 6.6a7.5 7.5 0 1 0 10.4 0"/></svg>',
  x: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="m3 3 12 12M15 3 3 15"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.8 6 3.8 9s-.8 6-3.8 9c-3-3-3.8-6-3.8-9S9 6 12 3z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2.5 20h19zM12 10v4.5"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/></svg>',
};
const ico = k => I[k] || I.zap;

/* ---- localized strings ---- */
const T = {
  mark: ['Διακόπτης', 'Homeswitch'],
  phone: ['Στο κινητό', 'On phone'],
  lang: ['EN', 'ΕΛ'],
  look: ['Κοιτάω ποιος είναι στο σπίτι…', 'Looking around the house…'],
  tvs: ['Τηλεοράσεις', 'TVs'],
  phones: ['Κινητά', 'Phones'],
  games: ['Παιχνίδια', 'Games'],
  computers: ['Υπολογιστές', 'Computers'],
  smart: ['Έξυπνο σπίτι', 'Smart home'],
  all: ['Όλο το σπίτι', 'Whole house'],
  byRoom: ['Δωμάτιο', 'Room'],
  byPeople: ['Μέλη', 'People'],
  byUse: ['Χρήση', 'Usage'],
  away: ['Δεν είναι συνδεδεμένες τώρα', 'Not connected right now'],
  cutRoom: ['Κλείσε', 'Close'],
  openRoom: ['Άνοιξε', 'Open'],
  undo: ['Αναίρεση', 'Undo'],
  close: ['Κλείσιμο', 'Close'],
  net: ['Ίντερνετ', 'Internet'],
  tvPower: ['Η τηλεόραση', 'The TV itself'],
  boxPower: ['Η ίδια η συσκευή', 'The device itself'],
  tabDevices: ['Συσκευές', 'Devices'],
  tabSchedules: ['Πρόγραμμα', 'Schedules'],
  tabRouter: ['Router', 'Router'],
};

const ROOM = {
  bedroom: ['Υπνοδωμάτιο', 'Bedroom'],
  kids: ['Παιδικό', 'Kids’ room'],
  office: ['Γραφείο', 'Office'],
  kitchen: ['Κουζίνα', 'Kitchen'],
  living: ['Σαλόνι', 'Living room'],
  hall: ['Είσοδος', 'Hallway'],
};
const KIND = {
  tv: ['Τηλεόραση', 'TV'], box: ['TV Box', 'TV box'], console: ['Παιχνιδομηχανή', 'Game console'],
  phone: ['Κινητό', 'Phone'], tablet: ['Τάμπλετ', 'Tablet'], computer: ['Υπολογιστής', 'Computer'],
  printer: ['Εκτυπωτής', 'Printer'], speaker: ['Ηχείο', 'Speaker'], camera: ['Κάμερα', 'Camera'],
  watch: ['Ρολόι', 'Watch'], thing: ['Έξυπνη συσκευή', 'Smart device'], router: ['Router', 'Router'],
  unknown: ['Κάτι άλλο', 'Something else'],
};
const DAYS = [
  ['Κ', 'Su'], ['Δ', 'Mo'], ['Τ', 'Tu'], ['Τ', 'We'], ['Π', 'Th'], ['Π', 'Fr'], ['Σ', 'Sa'],
];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

const WRONG = {
  password: ['Λάθος κωδικός, λέει το router.', 'Wrong password, says the router.'],
  locked: ['Πολλές λάθος προσπάθειες. Το router κλείδωσε για λίγο, δοκίμασε αργότερα.', 'Too many wrong tries. The router is locked for a while, try later.'],
  busy: ['Κάποιος άλλος έχει ανοιχτή τη σελίδα του router. Κλείσε την και δοκίμασε ξανά.', 'Someone else has the router’s page open. Close it and try again.'],
  router: ['Το router απάντησε κάτι που δεν περίμενα. Ο κωδικός σου δεν ελέγχθηκε.', 'The router answered something unexpected. Your password was not checked.'],
  session: ['Το router έκλεισε τη σύνδεση. Δοκίμασε ξανά.', 'The router closed the connection. Try again.'],
  newpassword: ['Το router θέλει πρώτα να ορίσεις δικό σου κωδικό. Άνοιξε τη σελίδα του, βάλε καινούριο και έλα πάλι εδώ.', 'The router first wants you to set a password of your own. Open its page, set a new one and come back.'],
  rules: ['Το κεντρικό router έχει ήδη δικούς του κανόνες για συσκευές. Δεν τους άλλαξα, για να μην κλείσει κάτι κατά λάθος.', 'The main router already has rules of its own for devices. I left them alone, so nothing gets cut by accident.'],
  behind: ['Αυτή η συσκευή είναι στο Wi-Fi του Deco. Σύνδεσε πρώτα το Deco με τον κωδικό του.', 'This device is on the Deco Wi-Fi. Connect the Deco with its password first.'],
  norouter: ['Το router δεν απαντά. Δοκίμασε ξανά σε λίγο.', 'The router is not answering. Try again in a moment.'],
  self: ['Αυτό δεν κλείνει: είναι το router, προστατευμένη συσκευή ή ο υπολογιστής του Διακόπτη.', 'This one stays on: router, protected device, or the remote host.'],
  notall: ['Το router δεν το έκανε για όλες. Δοκίμασε ξανά.', 'The router did not do it for all of them. Try again.'],
  unsupported: ['Αυτό το router δεν δέχεται να κλείσει συσκευές από εδώ.', 'This router does not let the remote cut devices.'],
  away: ['Η συσκευή δεν απαντά. Ίσως είναι βγαλμένη από την πρίζα.', 'The device is not answering. It may be unplugged.'],
  noanswer: ['Στάλθηκε, αλλά η συσκευή δεν άλλαξε.', 'Sent, but the device did not change.'],
  code: ['Λάθος κωδικός. Κοίτα ξανά την οθόνη της τηλεόρασης.', 'Wrong code. Look at the TV screen again.'],
  expired: ['Ο κωδικός έληξε. Ζήτησε καινούριο.', 'The code expired. Ask for a new one.'],
  cannot: ['Αυτή η ενέργεια δεν επιτρέπεται για αυτή τη συσκευή.', 'This action is not allowed for this device.'],
  wifi: ['Δεν συνδέθηκε. Διάλεξε το Wi-Fi του Deco από το εικονίδιο δίπλα στο ρολόι των Windows.', 'It did not connect. Pick the Wi-Fi of the Deco from the icon next to the Windows clock.'],
  computer: ['Αυτό γίνεται μόνο από τον υπολογιστή που τρέχει το πρόγραμμα.', 'This can only be done on the computer that runs the program.'],
  program: ['Το πρόγραμμα στον υπολογιστή δεν απαντά.', 'The program on the computer is not answering.'],
  demo: ['Στο δοκιμαστικό σπίτι αυτό δεν χρειάζεται.', 'The sample house does not need this.'],
  invalid: ['Συμπλήρωσε σωστά τα πεδία.', 'Please check the fields.'],
  asked: ['Υπάρχει ήδη ένα αίτημα που περιμένει.', 'A request is already waiting.'],
  push: ['Το μήνυμα δεν έφυγε. Έλεγξε το ίντερνετ και δοκίμασε ξανά.', 'The message did not go out. Check the internet and try again.'],
  failed: ['Κάτι πήγε στραβά. Δοκίμασε ξανά.', 'Something went wrong. Try again.'],
};
const wrong = e => t(WRONG[e?.error] || WRONG.failed);

/* ---- sky & theme ---- */
const hour = () => {
  const f = q.get('time'); if (f) return f;
  if (themeMode === 'day' || themeMode === 'night') return themeMode;
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h >= 5.5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 18.7 ? 'dusk' : 'night';
};
const sky = () => {
  const c = hour();
  document.documentElement.className = c;
  $('meta[name=theme-color]').content = { dawn: '#83a0cc', day: '#6da9c7', dusk: '#1d335c', night: '#091529' }[c];
  const tb = $('#themeBtn');
  if (tb) {
    tb.innerHTML = themeMode === 'day' ? I.sun : themeMode === 'night' ? I.moon : I.auto;
    tb.title = t(themeMode === 'day' ? ['Θέμα: Μέρα', 'Theme: Day'] : themeMode === 'night' ? ['Θέμα: Νύχτα', 'Theme: Night'] : ['Θέμα: Αυτόματο', 'Theme: Auto']);
  }
};
sky(); setInterval(sky, 60000);

/* ---- formatting helpers ---- */
const clock = ms => new Date(ms).toLocaleTimeString(L ? 'en-GB' : 'el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
const speed = kb => kb < 1 ? '' : kb < 1000 ? n1(kb, 0) + '\u00a0KB/s' : n1(kb / 1000) + '\u00a0MB/s';
const amount = kb => kb < 1000 ? n1(kb, 0) + '\u00a0KB' : kb < 1e6 ? n1(kb / 1000, 0) + '\u00a0MB' : n1(kb / 1e6) + '\u00a0GB';
const isOn = d => busy.has(d.id) ? busy.get(d.id) : !d.blocked;
const ready = () => view?.router.ready;
const usable = d => d.kind !== 'router' && !d.fixed && !d.behind;
// Lives here: at home now, closed, or seen in the last two weeks. A closed room stays closed for whoever comes back later.
const lives = d => d.online || d.blocked || Date.now() - d.seen < 14 * 864e5;
const flow = () => ready() && view.router.flow !== false;
const use = () => by === 'use' && flow();
const bandLabel = d => d.wired || d.band === 'wired' ? t(['Καλώδιο', 'Wired']) : d.band === '6g' ? '6 GHz' : d.band === '5g' ? '5 GHz' : d.band === '2.4g' ? '2.4 GHz' : '';
const personOf = id => view?.people?.find(p => p.id === id);

const remText = ms => {
  const s = Math.max(0, Math.round((ms - Date.now()) / 1000));
  if (s < 60) return L ? `${s}s left` : `${s}δ`;
  const m = Math.ceil(s / 60);
  if (m < 60) return L ? `${m}m left` : `${m}λ`;
  const h = Math.floor(m / 60), rm = m % 60;
  return L ? `${h}h ${rm}m` : `${h}ω ${rm}λ`;
};

const seen = ms => {
  const m = (Date.now() - ms) / 60000, d = new Date(ms);
  return m < 60 ? [`Πριν από ${Math.max(1, Math.round(m))}′`, `${Math.max(1, Math.round(m))}m ago`]
    : d.toDateString() === new Date().toDateString() ? [`Τελευταία φορά ${clock(ms)}`, `Last seen ${clock(ms)}`]
    : [`Τελευταία φορά ${d.toLocaleDateString('el-GR', { day: 'numeric', month: 'long' })}`, `Last seen ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`];
};

function status(d) {
  if (busy.has(d.id)) return t(busy.get(d.id) ? ['Ανοίγει…', 'Opening…'] : ['Κλείνει…', 'Closing…']);
  if (d.blocked && String(d.schedBy).startsWith('limit:')) return t(['Τελείωσε ο χρόνος για σήμερα', 'Time is up for today']);
  if (d.blocked && d.schedBy) { const sc = view.schedules?.find(s => s.id === d.schedBy); if (sc) return t([`Από το πρόγραμμα, ως ${sc.end}`, `By schedule, until ${sc.end}`]); }
  if (d.blocked) return d.until ? t([`Χωρίς ίντερνετ · ανοίγει ${clock(d.until)} (${remText(d.until)})`, `Paused · opens ${clock(d.until)} (${remText(d.until)})`]) : t(['Κλειστή μέχρι να την ανοίξεις', 'Closed until you open it']);
  if (d.behind && d.online) return t(['Στο Wi-Fi του Deco', 'On the Deco Wi-Fi']);
  if (!d.online) return t(d.seen ? seen(d.seen) : ['Δεν είναι συνδεδεμένη', 'Not connected']);
  if (d.power?.state === 'off') return t(['Κλειστή', 'Switched off']);
  const kb = d.down + d.up;
  if (!flow() || d.kind === 'router') return t(['Συνδεδεμένη', 'Connected']);
  const w = kb < 6 ? ['Ήσυχη', 'Quiet'] : kb < 120 ? ['Λίγη χρήση', 'Light use'] : kb < 700 ? ['Αρκετή χρήση', 'Steady use'] : ['Πολλή χρήση', 'Heavy use'];
  return t(w) + (kb >= 6 ? ', ' + speed(kb) : '');
}

const minutesTo = h => { const d = new Date(); d.setHours(h, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return Math.max(1, Math.round((d - Date.now()) / 60000)); };
const LATER = [
  [['30 λεπτά', '30 min'], () => 30, ['σε 30λ', 'in 30m']],
  [['1 ώρα', '1 hour'], () => 60, ['σε 1 ώρα', 'in 1h']],
  [['2 ώρες', '2 hours'], () => 120, ['σε 2 ώρες', 'in 2h']],
  [['Ως 07:00', 'Until 07:00'], () => minutesTo(7), ['στις 07:00', 'at 07:00']],
];

/* ---- interactive cutaway house + floating popover ---- */
const tip = $('#tip'), pop = $('#pop');
const closePop = () => { pop.hidden = true; popTarget = null; house.pick(null); };

function placeOver(el, anchorEl) {
  const b = anchorEl.getBoundingClientRect(), s = $('.stage').getBoundingClientRect();
  el.hidden = false;
  const w = el.offsetWidth, h = el.offsetHeight;
  let left = b.left + b.width / 2 - s.left - w / 2;
  let top = b.top - s.top - h - 12;
  if (top < 66) top = Math.min(s.height - h - 14, b.bottom - s.top + 10);
  left = Math.max(12, Math.min(s.width - w - 12, left));
  el.style.left = left + 'px';
  el.style.top = Math.max(62, top) + 'px';
}

function openDevicePop(id, anchorEl) {
  const d = view?.devices.find(x => x.id === id);
  if (!d) return;
  if (window.innerWidth < 640 || !anchorEl) return card(id);
  popTarget = { type: 'device', id, anchor: anchorEl };
  house.pick(id); tip.hidden = true;
  renderPop();
}

function openRoomPop(roomId, anchorEl) {
  if (!view) return;
  if (window.innerWidth < 640 || !anchorEl) { activeTab = 'devices'; by = 'room'; filterStatus = 'all'; searchTerm = ''; paint(); return; }
  popTarget = { type: 'room', id: roomId, anchor: anchorEl };
  tip.hidden = true;
  renderPop();
}

function roomState(r) {
  const all = view.devices.filter(d => d.kind !== 'router' && !d.twin && (ROOM[d.room] ? d.room : 'hall') === r && lives(d));
  const can = all.filter(d => usable(d) && !d.protected), cut = can.filter(d => !isOn(d));
  return { r, all, can, cut, open: can.some(isOn), here: all.filter(d => d.online && isOn(d)).length, locked: all.filter(d => d.behind).length, busy: can.some(d => busy.has(d.id)), until: cut.length && cut.every(d => d.until) ? Math.min(...cut.map(d => d.until)) : 0 };
}
const roomText = R => R.can.length && !R.open ? (R.until ? [`Κλειστό ως ${clock(R.until)}`, `Closed until ${clock(R.until)}`] : ['Κλειστό μέχρι να το ανοίξεις', 'Closed until you open it'])
  : [R.here ? (R.here === 1 ? '1 συσκευή ανοιχτή' : `${R.here} συσκευές ανοιχτές`) + (R.cut.length ? `, ${R.cut.length} κλειστές` : '') : R.cut.length ? `${R.cut.length} κλειστές` : 'Κανείς συνδεδεμένος τώρα', R.here ? (R.here === 1 ? '1 device on' : `${R.here} devices on`) + (R.cut.length ? `, ${R.cut.length} closed` : '') : R.cut.length ? `${R.cut.length} closed` : 'Nobody connected now'];

function renderPop() {
  if (!popTarget || !view) { pop.hidden = true; return; }
  if (popTarget.type === 'device') {
    const d = view.devices.find(x => x.id === popTarget.id);
    if (!d) return closePop();
    const canCut = usable(d) && ready() && !view.router.behind;
    const on = isOn(d);
    pop.innerHTML = `<div class="pop-head"><div><b>${esc(t(d.name))}</b><small>${esc(status(d))}</small></div><button class="pop-close" type="button" data-pop-x aria-label="${esc(t(T.close))}">${I.x}</button></div>
      <div class="pop-acts">
        ${canCut ? `<button class="pop-btn ${on ? 'primary' : 'open-act'}" type="button" data-pop-net="${d.id}">${ico(on ? 'zap' : 'wifi')} ${esc(t(on ? ['Κλείσε το ίντερνετ', 'Cut internet'] : ['Άνοιξε το ίντερνετ', 'Open internet']))}</button>` : ''}
        ${canCut && on ? `<button class="pop-btn" type="button" data-pop-hour="${d.id}">${I.clock} ${esc(t(['Κλείσε 1 ώρα', 'Pause 1h']))}</button>` : ''}
        ${canCut && !on && d.until ? `<button class="pop-btn" type="button" data-pop-ext="${d.id}">${I.clock} +30${L ? 'm' : 'λ'}</button>` : ''}
        ${d.power ? `<button class="pop-btn" type="button" data-pw="${d.id}">${I.power} ${esc(t(d.power.state === 'on' ? ['Κλείσε TV', 'TV off'] : ['Άναψε TV', 'TV on']))}</button>` : ''}
        <button class="pop-btn" type="button" data-card="${d.id}" style="${!canCut || (!d.power && !on && !d.until) ? 'grid-column:1/-1' : ''}">${I.edit} ${esc(t(['Λεπτομέρειες', 'Details']))}</button>
      </div>`;
    const g = $(`#house [data-id="${d.id}"] .halo`) || popTarget.anchor;
    if (g) placeOver(pop, g);
  } else if (popTarget.type === 'room') {
    const r = popTarget.id;
    const R = roomState(r), ds = R.can, anyOn = R.open;
    const whole = ready() && !view.router.behind;
    pop.innerHTML = `<div class="pop-head"><div><b>${esc(t(ROOM[r]))}</b><small>${esc(t([...roomText(R)]))}</small></div><button class="pop-close" type="button" data-pop-x aria-label="${esc(t(T.close))}">${I.x}</button></div>
      <div class="pop-acts">
        ${whole && ds.length ? `<button class="pop-btn ${anyOn ? 'primary' : 'open-act'}" type="button" data-roomcut="${r}">${ico(anyOn ? 'zap' : 'wifi')} ${esc(t(anyOn ? ['Κλείσε το δωμάτιο', 'Close the room'] : ['Άνοιξε το δωμάτιο', 'Open the room']))}</button>` : ''}
        <button class="pop-btn" type="button" data-room-focus="${r}" style="grid-column:1/-1">${I.devices} ${esc(t(['Δες τις συσκευές', 'View devices']))}</button>
      </div>`;
    const rm = $(`#house [data-room-btn="${r}"]`) || popTarget.anchor;
    if (rm) placeOver(pop, rm);
  }
}

const house = new House($('#house'), {
  label: d => `${t(d.name)}. ${status(d)}`,
  roomLabel: r => t(ROOM[r] || [r, r]),
  onPick: (id, el) => openDevicePop(id, el),
  onRoom: (r, el) => openRoomPop(r, el),
});

const over = e => {
  if (!pop.hidden) return;
  const g = e.target.closest?.('[data-id]'), d = g && view?.devices.find(x => x.id === g.dataset.id);
  if (!d) { tip.hidden = true; return; }
  const b = g.querySelector('.halo').getBoundingClientRect(), s = $('.stage').getBoundingClientRect();
  tip.innerHTML = `${esc(t(d.name))}<small>${esc(status(d))}</small>`;
  tip.hidden = false;
  const w = tip.offsetWidth / 2 + 8;
  tip.style.left = Math.max(w, Math.min(s.width - w, b.left + b.width / 2 - s.left)) + 'px';
  tip.style.top = Math.max(70, b.top - s.top) + 'px';
};
$('#house').addEventListener('pointerover', e => { if (e.pointerType !== 'touch') over(e); });
$('#house').addEventListener('pointerleave', () => { tip.hidden = true; });
$('#house').addEventListener('focusin', over);
$('#house').addEventListener('focusout', () => { tip.hidden = true; });

/* ---- actions & toasts ---- */
let toastT;
const toast = (html, ms = 9000) => {
  const el = $('#toast'); el.hidden = true; el.innerHTML = html; void el.offsetWidth; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms); return el;
};
const say = (m, ms) => toast(`<div class="top"><span>${esc(m)}</span></div>`, ms || 5500);

async function put(ids, on, { minutes = 0, shut = false, quiet = false, force = false } = {}) {
  const list = ids.filter(i => {
    const d = view.devices.find(x => x.id === i);
    if (!d || !usable(d)) return false;
    if (!on && !force && ids.length > 1 && d.protected) return false;
    return minutes || d.blocked === on;
  });
  if (!ready()) { gate(); return false; }
  if (!list.length) {
    if (!quiet) say(t(on ? ['Είναι ήδη ανοιχτά.', 'Already open.'] : ['Δεν υπάρχει κάτι να κλείσει (οι προστατευμένες μένουν ανοιχτές).', 'Nothing to cut (protected devices stay on).']));
    return false;
  }
  for (const i of list) busy.set(i, on);
  if (navigator.vibrate) navigator.vibrate(12);
  paint();
  let bad = null;
  try { await wire.act(shut && !on ? 'close' : 'net', { ids: list, on, minutes, force: force || list.length === 1 }); } catch (e) { bad = e; }
  const missed = new Set(bad ? bad.missed || list : []);
  for (const i of list) {
    busy.delete(i);
    const d = view.devices.find(x => x.id === i);
    if (d && !missed.has(i)) { d.blocked = !on; if (!on) d.online = false; }
  }
  paint();
  if (bad) { say(wrong(bad)); return false; }
  if (quiet) return true;
  const one = list.length === 1 && t(view.devices.find(d => d.id === list[0]).name), k = list.length;
  const till = minutes ? [` ως ${clock(Date.now() + minutes * 60000)}`, ` until ${clock(Date.now() + minutes * 60000)}`] : one ? [', μέχρι να ανοίξεις το ίντερνετ', ', until you open it'] : [', μέχρι να τις ανοίξεις', ', until you open them'];
  const el = toast(
    `<div class="top"><span>${esc(on
      ? t(one ? [`${one}: έχει πάλι ίντερνετ`, `${one}: internet is back`] : [`${k} συσκευές έχουν πάλι ίντερνετ`, `${k} devices are back online`])
      : t(one ? [`${one}: έκλεισε${till[0]}`, `${one}: closed${till[1]}`] : [`Έκλεισαν ${k} συσκευές${till[0]}`, `${k} devices closed${till[1]}`])
    )}</span><button class="undo" type="button">${esc(t(T.undo))}</button></div>` +
    (on || minutes ? '' : `<div class="later"><span>${esc(t(['Ή να ανοίξει μόνο του:', 'Or open by itself:']))}</span>${LATER.map((l, i) => `<button type="button" data-l="${i}">${esc(t(l[2]))}</button>`).join('')}</div>`),
    on ? 6500 : 12000
  );
  el.querySelector('.undo').onclick = () => { el.hidden = true; put(list, !on, { quiet: true, force: true }); };
  el.querySelectorAll('[data-l]').forEach(b => {
    b.onclick = async () => {
      const m = LATER[b.dataset.l][1](); el.hidden = true;
      if (await put(list, false, { minutes: m, quiet: true, force: true })) {
        say(t([`Θα ανοίξει μόνο του στις ${clock(Date.now() + m * 60000)}`, `Opens automatically at ${clock(Date.now() + m * 60000)}`]));
      }
    };
  });
  return true;
}

async function runScene(id) {
  if (!ready()) { gate(); return; }
  const sc = view.scenes.find(s => s.id === id);
  if (!sc) return;
  if (navigator.vibrate) navigator.vibrate(15);
  try {
    const res = await wire.act('runScene', { id });
    if (!res?.count) {
      say(t([`${t(sc.name)}: είναι ήδη σε αυτή την κατάσταση.`, `${t(sc.name)}: already in that state.`]));
      return;
    }
    const el = toast(
      `<div class="top"><span>${esc(t([`${t(sc.name)}: ${res.on ? 'άνοιξαν' : 'έκλεισαν'} ${res.count} συσκευές${res.minutes ? ` (ως ${clock(Date.now() + res.minutes * 60000)})` : ''}`, `${t(sc.name)}: ${res.on ? 'opened' : 'paused'} ${res.count} devices${res.minutes ? ` (until ${clock(Date.now() + res.minutes * 60000)})` : ''}`]))}</span><button class="undo" type="button">${esc(t(T.undo))}</button></div>`,
      9000
    );
    el.querySelector('.undo').onclick = () => { el.hidden = true; put(res.ids, !res.on, { quiet: true, force: true }); };
  } catch (e) { say(wrong(e)); }
}

async function power(id, on) {
  const d = view.devices.find(x => x.id === id); if (!d?.power) return;
  if (!d.power.paired) return pair(id);
  if (powering.has(id)) return;
  powering.add(id); paint();
  let e = null;
  try { await wire.act('power', { id, on }); const x = view.devices.find(y => y.id === id); if (x?.power) x.power.state = on ? 'on' : 'off'; } catch (x) { e = x; }
  powering.delete(id); paint();
  if (e?.error === 'pair') return pair(id);
  say(e ? wrong(e) : t(on ? [`${t(d.name)}: άναψε`, `${t(d.name)}: switched on`] : [`${t(d.name)}: έκλεισε`, `${t(d.name)}: switched off`]));
}

const gate = () => {
  const i = $('#pw');
  if (i) { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); }
  else say(t(view?.local === false ? WRONG.computer : view?.router.behind || view?.mesh?.found && !view.mesh.ready ? WRONG.behind : WRONG.norouter));
};

/* ---- rendering helpers ---- */
const put1 = (el, html) => { if (el && el.__h !== html) { el.__h = html; el.innerHTML = html; } };
const toggle = (d, big = '') => `<button class="sw ${busy.has(d.id) ? 'busy' : ''} ${big}" type="button" role="switch" aria-checked="${isOn(d)}" data-net="${d.id}" aria-label="${esc(t(['Ίντερνετ για ', 'Internet for ']) + t(d.name))}"></button>`;
const pwBtn = d => d.power ? `<button class="pw ${d.power.state === 'on' && !d.blocked ? 'on' : ''} ${powering.has(d.id) ? 'busy' : ''}" type="button" data-pw="${d.id}" aria-label="${esc(t(d.power.state === 'on' ? ['Κλείσε: ', 'Switch off: '] : d.power.paired ? ['Άναψε ή κλείσε: ', 'Switch on or off: '] : ['Σύνδεσε τηλεχειριστήριο: ', 'Connect remote: ']) + t(d.name))}">${I.power}</button>` : '<span></span>';

const lockBtn = n => `<button class="lock" type="button" data-unlock aria-label="${esc(t(['Σύνδεσε το Deco για να ελέγχεις: ', 'Connect the Deco to control: ']) + n)}">${I.lock}</button>`;

function row(d, max) {
  const on = d.online && !d.blocked && d.power?.state !== 'off';
  const band = bandLabel(d), own = d.owner && personOf(d.owner);
  const netBadge = d.dropMode === 'dual'
    ? ''
    : d.behind
      ? ''
      : d.meshNode
        ? `<span class="bdg b-mesh">${esc(d.meshNode)}</span>`
        : d.via === 'mesh' && view?.router?.dualActive
          ? `<span class="bdg b-mesh">Deco</span>`
          : '';
  const bdgs = [
    d.guardBlocked ? `<span class="bdg b-new">${esc(t(['ΑΓΝΩΣΤΗ', 'UNKNOWN']))}</span>` : d.isNew ? `<span class="bdg b-new">${esc(t(['ΝΕΑ', 'NEW']))}</span>` : '',
    d.protected ? `<span class="bdg b-prot" title="${esc(t(['Προστατευμένη', 'Protected']))}">🛡</span>` : '',
    own ? `<span class="bdg b-own">${esc(own.name)}</span>` : '',
    netBadge,
    band && d.online ? `<span class="bdg b-band">${esc(band)}</span>` : '',
    d.blocked && d.until ? `<span class="bdg b-tm">⏱ ${esc(remText(d.until))}</span>` : '',
  ].filter(Boolean).join('');
  const stText = use() && !d.blocked && !busy.has(d.id)
    ? [d.down + d.up >= 1 ? t(['Τώρα', 'Now']) + ' ' + speed(d.down + d.up) : '', t(['σήμερα', 'today']) + ' ' + amount(d.today)].filter(Boolean).join(', ').replace(/^σ/, 'Σ').replace(/^t/, 'T')
    : status(d);
  return `<li class="row ${d.blocked ? 'cut' : ''}" data-row="${d.id}"><button class="open" type="button" data-card="${d.id}"><span class="${on ? 'on' : ''} ${d.blocked ? 'cut' : ''} k-${d.kind}">${art(d.art || d.kind)}</span><span><span class="row-title"><b>${esc(t(d.name))}</b>${bdgs ? `<span class="badges">${bdgs}</span>` : ''}</span><span class="st">${esc(stText)}</span></span></button>${pwBtn(d)}${usable(d) ? toggle(d) : d.behind ? lockBtn(t(d.name)) : '<span></span>'}${use() ? `<span class="use"><i style="width:${max ? Math.max(1.5, d.today / max * 100).toFixed(1) : 0}%"></i></span>` : ''}</li>`;
}

// Per-row incremental DOM patching so focus and scroll never jump during live SSE ticks.
function rows(host, groups) {
  const keys = groups.map(g => g.key).join();
  if (host.__k !== keys) {
    host.__h = null;
    const f = document.activeElement;
    const mark = f && ['net', 'card', 'pw', 'roomcut', 'pcut'].map(k => f.dataset?.[k] && `[data-${k}="${f.dataset[k]}"]`).find(Boolean);
    const open = host.querySelector('details')?.open;
    host.innerHTML = groups.map(g => g.fold
      ? `<details class="away" ${open ? 'open' : ''}><summary></summary><ul class="rows" data-g="${g.key}"></ul></details>`
      : `<section class="room"><h2 data-h="${g.key}"></h2><ul class="rows" data-g="${g.key}"></ul></section>`
    ).join('');
    host.__k = keys; host.__f = mark;
  }
  for (const g of groups) {
    const ul = host.querySelector(`[data-g="${g.key}"]`);
    if (!ul) continue;
    const h = g.fold ? ul.previousElementSibling : host.querySelector(`[data-h="${g.key}"]`);
    put1(h, g.head);
    if (h.tagName === 'H2') h.hidden = !g.head;
    const want = g.list.map(d => d.id), have = [...ul.children].map(c => c.dataset.row);
    if (want.join() !== have.join()) {
      const old = new Map([...ul.children].map(c => [c.dataset.row, c]));
      ul.replaceChildren(...g.list.map(d => old.get(d.id) || Object.assign(document.createElement('li'), { __new: true })));
    }
    g.list.forEach((d, i) => {
      const html = row(d, g.max), li = ul.children[i];
      if (li.__h === html) return;
      const f = li.contains(document.activeElement) ? document.activeElement : null;
      const sel = f && (f.dataset.net ? '[data-net]' : f.dataset.pw ? '[data-pw]' : '[data-card]');
      const tmp = document.createElement('template'); tmp.innerHTML = html;
      const el = tmp.content.firstChild; el.__h = html;
      const a = li.querySelector('.art'), b = el.querySelector('.art');
      if (a && b && li.dataset.row === el.dataset.row && a.parentNode.className.includes('k-' + d.kind)) b.replaceWith(a);
      li.replaceWith(el);
      if (sel) el.querySelector(sel)?.focus({ preventScroll: true });
    });
  }
  if (host.__f) { host.querySelector(host.__f)?.focus({ preventScroll: true }); host.__f = null; }
}

/* ---- main paint ---- */
// While a finger is on the screen nothing under it is redrawn, otherwise the press would land on a button that is no longer there.
let pressed = 0, stale = false;
const lift = () => { if (!pressed) return; clearTimeout(pressed); pressed = 0; setTimeout(() => { if (stale && !pressed) paint(); }, 30); };
addEventListener('pointerdown', () => { clearTimeout(pressed); pressed = setTimeout(lift, 1500); }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, lift, true);
function paint() { if (pressed) { stale = true; return; } stale = false; paintNow(); }
function paintNow() {
  if (!view) return;
  const v = view, all = v.devices.filter(d => !d.twin), dev = all.filter(d => d.kind !== 'router');
  const can = dev.filter(usable);
  const near = dev.filter(d => d.online || d.blocked || busy.has(d.id));
  const far = dev.filter(d => !near.includes(d)).sort((a, b) => b.seen - a.seen);
  const on = can.filter(d => (d.online || busy.has(d.id)) && isOn(d));
  const cut = can.filter(d => !isOn(d)), lit = on.length + dev.filter(d => d.self && d.online).length; // this computer has internet too, it just cannot be closed
  const protCount = can.filter(d => d.protected).length;
  const whole = ready() && !v.router.behind, hidden = dev.filter(d => d.behind && d.online).length;

  document.documentElement.lang = L ? 'en' : 'el';
  $('#mark').textContent = t(T.mark); document.title = (v.asks?.length ? `(${v.asks.length}) ` : '') + t(T.mark);
  $('#langBtn').textContent = t(T.lang); $('#langBtn').lang = L ? 'el' : 'en';
  $('#phoneBtn').innerHTML = `${I.phone}<span>${esc(t(T.phone))}</span>`;
  $('#phoneBtn').hidden = v.local === false || !!v.demo;

  // Top Router Status Pill
  const pill = $('#routerPill');
  pill.hidden = false;
  const rOk = ready() && !v.router.error && !down;
  const rName = v.router.dualActive ? `${(v.router.name || 'Router').replace(/^Cosmote /i, '')} + Deco`
    : (v.mesh?.ready && !v.router.primaryReady ? (v.mesh.name || 'TP-Link Deco') : (v.router.name || v.router.detected || t(['Κεντρικό router', 'Main router'])));
  const rMs = v.health?.routerMs ?? v.router.ms ?? v.mesh?.ms;
  pill.innerHTML = `<span class="dot ${down || (v.router.error && !v.mesh?.ready) ? 'bad' : rOk ? '' : 'warn'}"></span><span>${esc(rName)}${rOk && rMs ? ` · ${rMs}ms` : ''}</span>`;

  paintNet(v, near.filter(d => d.online).length);

  // Update living house SVG + canvas
  house.set(all.map(d => ({ ...d, blocked: !isOn(d) && usable(d), online: d.online || (busy.get(d.id) === true), busy: busy.has(d.id) || powering.has(d.id) })).filter(d => d.online || d.blocked));

  // Bottom Stage Telemetry HUD
  const hud = $('#hud');
  hud.hidden = !dev.length;
  put1(hud, `<span class="hud-item">${I.wifi} <strong>${lit}</strong> ${esc(t(['ενεργές', 'online']))}</span>` +
    (cut.length ? `<span class="hud-item cut-pill">${I.zap} <strong>${cut.length}</strong> ${esc(t(['κλειστές', 'closed']))}</span>` : '') +
    (protCount ? `<span class="hud-item">${I.shield} <strong>${protCount}</strong> ${esc(t(['προστ.', 'prot.']))}</span>` : '') +
    (flow() && v.down + v.up >= 1 ? `<span class="hud-item">${I.activity} <strong>${esc(speed(v.down + v.up))}</strong></span>` : '') +
    `<span class="hud-item"><button type="button" data-do="look">${I.refresh} ${esc(t(v.scanning ? ['Σαρώνει…', 'Scanning…'] : ['Ανανέωση', 'Scan']))}</button></span>`);

  // Live batch progress bar (when Speedport cuts multiple devices)
  const prog = $('#progress');
  put1(prog, v.progress ? `<div class="prog-bar"><div class="prog-top"><span>${esc(v.progress.label || t(v.progress.on ? ['Ανοίγω συσκευές…', 'Opening devices…'] : ['Κλείνω συσκευές…', 'Closing devices…']))}</span><span>${v.progress.done} / ${v.progress.total}</span></div><div class="prog-track"><div class="prog-fill" style="width:${Math.max(8, Math.round(v.progress.done / Math.max(1, v.progress.total) * 100))}%"></div></div></div>` : '');

  // Router login / dual-router / error notice
  const no = $('#notice');
  const meshNeedsLogin = !!(v.mesh?.found && !v.mesh.ready && v.local !== false && !v.demo);
  const primaryNeedsLogin = !!(v.router.found && !v.router.primaryReady && v.router.need === 'password' && v.local !== false && !v.demo);
  const kind = down ? 'down-' + down
    : (!ready() && (primaryNeedsLogin || meshNeedsLogin)) ? (v.local === false ? 'ask-computer' : (meshNeedsLogin && v.router.doubleNat ? 'login-mesh-first' : 'password'))
    : (ready() && meshNeedsLogin) ? 'login-mesh-extra'
    : (ready() && primaryNeedsLogin) ? 'login-primary-extra'
    : v.router.error === 'router' && !v.router.found && !v.mesh?.found ? 'other-router'
    : v.router.error === 'nonet' ? 'nonet'
    : v.router.ready && v.router.behind && !v.mesh?.found ? 'behind'
    : v.router.ready && v.router.canBlock === false ? 'noblock' : '';
  const nTag = kind + v.router.kind + v.router.name + v.router.between + v.router.detected + (v.mesh?.host || '') + (v.mesh?.name || '') + L, sp = v.router.kind === 'speedport';
  if (no.__t !== nTag) {
    no.__t = nTag;
    const box = (h, p, more = '') => `<div class="note"><h2>${esc(t(h))}</h2><p>${esc(t(p))}</p>${more}</div>`;
    const loginForm = (target, heading, body, needUser) => `<form class="note" id="login" data-target="${target}"><h2>${esc(t(heading))}</h2><p>${esc(t(body))}</p>${needUser ? `<div class="field"><label for="user">${esc(t(['Όνομα χρήστη', 'User name']))}</label><input id="user" value="admin" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>` : ''}<div class="field"><label for="pw">${esc(t(['Κωδικός', 'Password']))}</label><div class="pass"><input id="pw" type="password" autocomplete="current-password" required><button type="button" id="eye">${esc(t(['Δείξε', 'Show']))}</button></div></div><label class="check"><input type="checkbox" id="keep" checked>${esc(t(['Να τον θυμάται, κλειδωμένο από τα Windows', 'Remember it, locked by Windows']))}</label><p class="err" id="loginErr" role="alert"></p><div id="loginHelp" hidden></div><button class="btn">${esc(t(['Σύνδεση', 'Connect']))}</button></form>`;
    const DECO_ASK = [`Οι περισσότερες συσκευές του σπιτιού είναι στο Wi-Fi του ${v.mesh?.name || 'Deco'}. Γράψε μία φορά τον κωδικό με τον οποίο μπαίνεις στην εφαρμογή Deco στο κινητό. Δεν είναι ο κωδικός του Wi-Fi.`, `Most devices at home are on the Wi-Fi of ${v.mesh?.name || 'the Deco'}. Type once the password you use in the Deco app on your phone. It is not the Wi-Fi password.`];
    no.innerHTML = {
      password: loginForm('primary',
        sp ? ['Σύνδεση στο κεντρικό router', 'Connect to the main router'] : ['Γράψε τον κωδικό του Deco', 'Type your Deco password'],
        sp ? [`Βρήκα το ${v.router.name}. Τον κωδικό τον γράφει το αυτοκόλλητο πάνω στο router (όχι του Wi-Fi). Μένει κλειδωμένος μόνο σε αυτόν τον υπολογιστή.`, `Found ${v.router.name}. The password is on the router sticker (not the Wi-Fi password). Stored locked on this computer only.`] : ['Είναι ο κωδικός TP-Link που έστησε το Deco (όχι του Wi-Fi). Μένει μόνο σε αυτόν τον υπολογιστή.', 'Your TP-Link Deco account password (not Wi-Fi). Stays on this computer only.'],
        sp),
      'login-mesh-first': loginForm('mesh',
        ['Ξεκλείδωσε το Deco', 'Unlock the Deco'],
        DECO_ASK, false),
      'login-mesh-extra': loginForm('mesh',
        ['Ένα βήμα ακόμα: ξεκλείδωσε το Deco', 'One more step: unlock the Deco'],
        DECO_ASK, false),
      'login-primary-extra': loginForm('primary',
        [`Σύνδεσε και το ${v.router.name || 'κεντρικό router'}`, `Also connect ${v.router.name || 'main router'}`],
        ['Το Deco δουλεύει ήδη. Με το κεντρικό router ελέγχεις και όσες συσκευές συνδέονται κατευθείαν πάνω του. Ο κωδικός είναι στο αυτοκόλλητο του router (όχι του Wi-Fi).', 'The Deco already works. With the main router you also control devices connected straight to it. The password is on the router sticker (not the Wi-Fi one).'],
        sp),
      'ask-computer': box(['Λείπει ο κωδικός του router', 'The router password is missing'], ['Γράψ’ τον μία φορά στον υπολογιστή που τρέχει το πρόγραμμα.', 'Type it once on the computer that runs the program.']),
      'other-router': box(
        [v.router.detected ? `Βρήκα το ${v.router.detected}` : 'Το router σου δεν υποστηρίζεται ακόμα', v.router.detected ? `Found ${v.router.detected}` : 'Your router is not supported yet'],
        ['Βλέπω όλες τις συσκευές, ελέγχω το δίκτυο και κλείνω τηλεοράσεις. Για να κλείνω και συσκευές υποστηρίζω Cosmote Speedport Plus 2 και TP-Link Deco. Αν το router ή το Deco είναι σε άλλη IP, όρισέ την στην καρτέλα Router.', 'I can monitor devices, run diagnostics, and switch TVs off. Direct blocking supports Cosmote Speedport Plus 2 & TP-Link Deco. Set a custom Router or Deco IP in the Router tab.'],
        v.router.page ? `<a class="btn quiet" href="${esc(v.router.page)}" target="_blank" rel="noreferrer">${esc(t(['Άνοιξε τη σελίδα του router', 'Open router page']))}</a>` : ''
      ),
      nonet: box(['Ο υπολογιστής δεν είναι στο Wi-Fi', 'This computer is not on the Wi-Fi'], ['Σύνδεσέ τον στο δίκτυο του σπιτιού και άνοιξε ξανά τον Διακόπτη.', 'Connect it to the home network and open Homeswitch again.']),
      noblock: box(['Το router δεν δέχεται να κλείσει συσκευές', 'The router does not cut devices'], ['Βλέπω ποιος είναι στο σπίτι, αλλά δεν βρήκα λίστα αποκλεισμού σε αυτό το router.', 'I can see who is home, but found no block list on this router.']),
      behind: box([`Το ${v.router.between || 'δεύτερο router'} κρύβει τις συσκευές`, `The ${v.router.between || 'second router'} hides the devices`], ['Συνδέθηκα στο κεντρικό router. Για να κλείνει κάθε συσκευή, βάλε το Deco σε λειτουργία Access Point:', 'Connected to the main router. Switch your Deco to Access Point mode so every device is visible:'], `<ol class="why"><li>${esc(t(['Άνοιξε την εφαρμογή Deco στο κινητό.', 'Open the Deco app on your phone.']))}</li><li>${esc(t(['Πάτα', 'Tap']))} <b>More</b> → <b>Advanced</b> → <b>Operation Mode</b>.</li><li>${esc(t(['Διάλεξε', 'Choose']))} <b>Access Point</b> ${esc(t(['και πάτα', 'and tap']))} <b>Save</b>.</li></ol>`),
      'down-away': box(['Χάθηκε η σύνδεση με το σπίτι', 'Lost connection to the house'], ['Ξαναδοκιμάζω αυτόματα. Ο υπολογιστής πρέπει να είναι ανοιχτός και το κινητό στο Wi-Fi.', 'Reconnecting automatically. Keep the computer on and your phone on home Wi-Fi.']),
      'down-key': box(['Αυτό το κινητό δεν έχει άδεια', 'This phone has no permission'], ['Σκάναρε ξανά τον κωδικό QR από τον υπολογιστή, στο κουμπί «Στο κινητό».', 'Scan the QR code on the computer again under “On phone”.']),
    }[kind] || '';
    if (['password', 'login-mesh-first', 'login-mesh-extra', 'login-primary-extra'].includes(kind)) {
      const target = $('#login').dataset.target || 'primary';
      if ((target === 'mesh' ? v.mesh?.error : v.router.error) === 'password') { $('#loginErr').textContent = t(['Ο τελευταίος κωδικός δεν ήταν σωστός.', 'The last password was not right.']); const h = $('#loginHelp'); h.hidden = false; h.innerHTML = whyWrong(target); }
      $('#eye').onclick = () => { const i = $('#pw'), s = i.type === 'password'; i.type = s ? 'text' : 'password'; $('#eye').textContent = t(s ? ['Κρύψε', 'Hide'] : ['Δείξε', 'Show']); };
      $('#login').onsubmit = async e => {
        e.preventDefault();
        const b = e.target.querySelector('button.btn'), word = $('#pw').value.trim(), odd = /[^\x20-\x7e]/.test(word);
        if (odd && $('#login').__odd !== word) {
          $('#login').__odd = word;
          $('#loginErr').textContent = t(['Ο κωδικός έχει ελληνικά γράμματα. Γύρνα το πληκτρολόγιο στα αγγλικά και γράψ’ τον ξανά.', 'The password contains non-English letters. Switch keyboard to English and try again.']);
          $('#pw').select(); return;
        }
        b.disabled = true; b.textContent = t(['Συνδέομαι…', 'Connecting…']); $('#loginErr').textContent = '';
        try {
          await wire.act('login', { target, password: word, user: $('#user')?.value.trim(), remember: $('#keep').checked });
          say(t(target === 'mesh' ? ['Έτοιμο! Ελέγχεις και όλες τις συσκευές του Deco.', 'Done! You now control every device on the Deco too.'] : ['Έτοιμο! Το σπίτι είναι στα χέρια σου.', 'Connected! The house is in your hands.']));
        } catch (x) {
          const f = $('#loginErr');
          if (f) f.textContent = wrong(x.error === 'away' ? { error: 'norouter' } : x) + (x.why ? ` (${x.why})` : '') + (x.left > 0 ? ' ' + t([x.left === 1 ? 'Μένει 1 προσπάθεια.' : `Μένουν ${x.left} προσπάθειες.`, x.left === 1 ? '1 try left.' : `${x.left} tries left.`]) : '');
          const h = $('#loginHelp');
          if (h) { h.hidden = x.error !== 'password'; h.innerHTML = h.hidden ? '' : whyWrong(target); }
          $('#pw')?.select();
        }
        if (b.isConnected) { b.disabled = false; b.textContent = t(['Σύνδεση', 'Connect']); }
      };
    }
  }

  // Alerts: new devices, a Deco that hides others, running timers
  const newDevs = dev.filter(d => d.isNew && (d.online || d.guardBlocked));
  const timedDevs = dev.filter(d => d.blocked && d.until && d.until > Date.now()).sort((a, b) => a.until - b.until);
  const nat = v.mesh?.natDetected;
  const alertsHtml = [
    ...fam.alerts(),
    ...newDevs.map(d => `<div class="alert-card new-dev"><div class="alert-head"><span class="alert-ico">${d.guardBlocked ? I.shield : I.alert}</span><div><b>${esc(t(d.guardBlocked ? ['Άγνωστη συσκευή, κλειδώθηκε έξω', 'Unknown device, locked out'] : ['Νέα συσκευή στο Wi-Fi!', 'New device joined Wi-Fi!']))}</b><small>${esc(t(d.name))}${d.maker ? ` · ${esc(d.maker)}` : ''}${d.ip ? ` · ${esc(d.ip)}` : ''}</small></div></div><div class="alert-btns">${d.guardBlocked ? `<button class="mini-btn mint" type="button" data-ack-allow="${d.id}">${esc(t(['Επίτρεψε & Άνοιξε', 'Allow & Unblock']))}</button>` : (whole && usable(d) ? `<button class="mini-btn brick" type="button" data-new-cut="${d.id}">${esc(t(['Κλείσε τώρα', 'Block now']))}</button>` : '')}<button class="mini-btn" type="button" data-card="${d.id}">${esc(t(['Ονόμασέ την', 'Name it']))}</button>${d.guardBlocked ? '' : `<button class="mini-btn mint" type="button" data-ack="${d.id}">${esc(t(['Εμπιστεύομαι', 'Trust']))}</button>`}</div></div>`),
    nat && whole ? `<div class="alert-card" id="away"><div class="alert-head"><span class="alert-ico">${I.wifi}</span><div><b>${esc(t(['Ο υπολογιστής είναι σε άλλο Wi-Fi', 'This computer is on another Wi-Fi']))}</b><small>${esc(t([`Από εδώ δεν βλέπω ούτε κλείνω τις ${nat.hiddenCount > 1 ? nat.hiddenCount + ' ' : ''}συσκευές του Deco. Χρειάζεται το Wi-Fi του Deco.`, `From here I cannot see or close the ${nat.hiddenCount > 1 ? nat.hiddenCount + ' ' : ''}devices of the Deco. It needs the Wi-Fi of the Deco.`]))}</small></div></div>${v.local && nat.back?.length ? `<div class="alert-btns">${nat.back.map(n => `<button class="btn" type="button" data-join="${esc(n)}">${esc(t([`Σύνδεση στο «${n}»`, `Join “${n}”`]))}</button>`).join('')}</div>` : ''}${nat.mac ? `<details class="away"><summary>${esc(t(nat.blocked ? ['Το Deco είναι κλειστό', 'The Deco is closed'] : ['Ή κλείσε ολόκληρο το Deco από εδώ', 'Or close the whole Deco from here']))}</summary><div class="alert-btns">${nat.blocked ? `<button class="mini-btn mint" type="button" data-mesh-gw="1">${esc(t(['Άνοιξε το Deco', 'Open the Deco']))}</button>` : `<button class="mini-btn" type="button" data-mesh-gw-m="60">${esc(t(['Για 1 ώρα', 'For 1 hour']))}</button><button class="mini-btn brick" type="button" data-mesh-gw="0">${esc(t(['Μέχρι να το ανοίξω', 'Until I open it']))}</button>`}</div></details>` : ''}</div>` : '',
    timedDevs.length ? `<div class="alert-card"><div class="alert-head"><span class="alert-ico">${I.clock}</span><div><b>${esc(t(timedDevs.length === 1 ? ['1 ενεργός χρονοδιακόπτης', '1 active timer'] : [`${timedDevs.length} ενεργοί χρονοδιακόπτες`, `${timedDevs.length} active timers`]))}</b><small>${esc(t(['Θα ανοίξουν αυτόματα στην ώρα τους', 'Will reconnect automatically']))}</small></div></div>${timedDevs.slice(0, 4).map(d => `<div class="timer-row"><div class="timer-info"><b>${esc(t(d.name))}</b><span data-cd="${d.until}">${esc(clock(d.until))} · ${esc(remText(d.until))}</span></div><div class="timer-acts"><button class="mini-btn" type="button" data-ext="${d.id}" data-add="30">+30${L ? 'm' : 'λ'}</button><button class="mini-btn mint" type="button" data-open-now="${d.id}">${esc(t(['Άνοιξε', 'Open']))}</button></div></div>`).join('')}</div>` : '',
  ].filter(Boolean).join('');
  put1($('#alerts'), alertsHtml ? `<div class="alert-stack">${alertsHtml}</div>` : '');

  // Hero Master Control Card
  const k = on.length, c = cut.length, quiet = can.length && !k && c;
  const headline = v.starting && !ready() ? t(['Συνδέομαι με το router…', 'Connecting to the router…']) : !dev.length || (v.scanning && near.length < 2) ? t(T.look)
    : !whole ? t([`Βρήκα ${near.length} συσκευές στο σπίτι`, `Found ${near.length} devices at home`])
    : quiet ? t(['Το σπίτι ησύχασε', 'The house is quiet'])
    : t(lit === 1 ? ['1 συσκευή έχει ίντερνετ', '1 device is online'] : [`${lit} συσκευές έχουν ίντερνετ`, `${lit} devices are online`]);
  const subParts = whole
    ? [c ? t(c === 1 ? ['1 κλειστή', '1 closed'] : [`${c} κλειστές`, `${c} closed`]) : hidden ? '' : t(['Όλες ελεύθερες', 'All open']),
      hidden ? t(hidden === 1 ? ['1 ακόμα περιμένει το Deco', '1 more waits for the Deco'] : [`${hidden} ακόμα περιμένουν το Deco`, `${hidden} more wait for the Deco`]) : '',
      protCount ? t([`${protCount} προστατευμένες`, `${protCount} protected`]) : '',
      v.down + v.up >= 1 ? speed(v.down + v.up) : ''].filter(Boolean).join(' · ')
    : dev.length ? t(['Πάτησε μία συσκευή στο σπίτι ή στη λίστα.', 'Tap any device in the house or list.']) : '';

  put1($('#master'), `<div class="master-card ${quiet ? 'is-quiet' : ''}"><div class="master-top"><div><div class="master-kicker">${I.wifi} ${esc(t(T.all))}</div><h1 id="headline">${esc(headline)}</h1><p class="master-sub">${esc(subParts)}</p></div>${whole && can.length ? `<button class="rocker" type="button" role="switch" aria-checked="${!!k}" aria-label="${esc(t(T.all))}" data-all><i></i></button>` : ''}</div>${whole && can.length && k ? `<div class="master-timers"><span>${esc(t(['Μόνο για λίγο:', 'Just for a while:']))}</span><button class="mt-pill" type="button" data-all-m="30">30${L ? 'm' : 'λ'}</button><button class="mt-pill" type="button" data-all-m="60">1${L ? 'h' : 'ω'}</button><button class="mt-pill" type="button" data-all-m="120">2${L ? 'h' : 'ω'}</button><button class="mt-pill" type="button" data-all-m="morning">${esc(t(['Ως 07:00', 'Until 07:00']))}</button></div>` : ''}</div>`);

  put1($('#guide'), guide.card(whole)); guide.live();
  fam.paint(whole);

  // Rooms: the switch of a room closes everyone in it, also those who are out right now, until it is opened again.
  const RS = ['living', 'bedroom', 'kids', 'office', 'kitchen', 'hall'].map(roomState).filter(R => R.can.length || R.locked);
  put1($('#rooms'), ready() && RS.length ? `<div class="sec-head"><h2>${esc(t(['Δωμάτια', 'Rooms']))}</h2></div><div class="rooms-grid">${RS.map(R => {
    const n = t(ROOM[R.r]), shut = R.can.length && !R.open;
    return `<div class="rm-card ${shut ? 'is-cut' : ''} ${R.here ? 'is-on' : ''}"><button class="rm-open" type="button" data-room-focus="${R.r}"><b>${esc(n)}</b><span>${esc(R.can.length ? t(roomText(R)) : t(R.locked === 1 ? ['1 συσκευή στο Deco', '1 device on the Deco'] : [`${R.locked} συσκευές στο Deco`, `${R.locked} devices on the Deco`]))}</span></button>${R.can.length && whole ? `<button class="sw big ${R.busy ? 'busy' : ''}" type="button" role="switch" aria-checked="${!!R.open}" data-roomcut="${R.r}" aria-label="${esc(t(['Ίντερνετ στο δωμάτιο: ', 'Internet in the room: ']) + n)}"></button>` : lockBtn(n)}</div>`;
  }).join('')}</div>` : '');

  // One-tap scenes
  const scenes = v.scenes || [];
  const guardOn = !!v.prefs?.guardNewDevices;
  put1($('#scenes'), whole && scenes.length ? `<div class="sec-head"><h2>${esc(t(['Με ένα πάτημα', 'One-tap scenes']))}</h2><button class="sec-add" type="button" data-scene-new>${I.plus} ${esc(t(['Νέο κουμπί', 'New button']))}</button></div><div class="scenes-grid">${scenes.map(sc => `<div class="scene-btn sc-${esc(sc.color || 'brick')} ${v.activeScene === sc.id ? 'is-active' : ''}" role="button" tabindex="0" data-scene="${esc(sc.id)}"><span class="sc-ico">${ico(sc.icon)}</span><span><b>${esc(t(sc.name))}</b><small>${esc(sc.desc ? t(sc.desc) : (sc.mode === 'open' ? t(['Ανοίγει συσκευές', 'Opens devices']) : sc.untilHour != null ? t([`Ως τις 0${sc.untilHour}:00`, `Until 0${sc.untilHour}:00`]) : sc.minutes ? `${sc.minutes}${L ? 'm' : 'λ'}` : t(['Χειροκίνητο', 'Manual'])))}</small></span><button class="sc-edit" type="button" data-scene-edit="${esc(sc.id)}" aria-label="${esc(t(['Επεξεργασία', 'Edit']))}">${I.edit}</button></div>`).join('')}</div>` : '');
  paint.guard = `<div class="guard-bar ${guardOn ? 'is-on' : ''}"><span class="guard-ico">${I.shield}</span><div><b>${esc(t(['Κλείδωσε έξω άγνωστες συσκευές', 'Lock unknown devices out']))}</b><small>${esc(t(guardOn ? ['Όποια καινούρια συσκευή μπει στο Wi-Fi μένει χωρίς ίντερνετ μέχρι να την εγκρίνεις.', 'Any new device on the Wi-Fi stays without internet until you approve it.'] : ['Μια κλειστή συσκευή μπορεί να ξαναμπεί σαν «καινούρια». Με αυτό δεν περνάει.', 'A closed device can come back pretending to be new. This stops it.']))}</small></div><button class="sw" type="button" role="switch" aria-checked="${guardOn}" data-guard aria-label="${esc(t(['Κλείδωσε έξω άγνωστες συσκευές', 'Lock unknown devices out']))}"></button></div>`;

  // Quick Category Switches
  const G = [
    ['tvs', d => d.kind === 'tv' || d.kind === 'box', 'tv'],
    ['phones', d => d.kind === 'phone' || d.kind === 'tablet', 'phone'],
    ['games', d => d.kind === 'console', 'console'],
    ['computers', d => d.kind === 'computer', 'computer'],
    ['smart', d => d.kind === 'speaker' || d.kind === 'thing' || d.kind === 'camera', 'speaker'],
  ].map(([id, f, a]) => ({ id, a, l: can.filter(d => !d.protected && f(d) && lives(d)) })).filter(g => g.l.length);
  paint.groups = G;
  put1($('#groups'), whole && G.length ? G.map(g => {
    const o = g.l.filter(isOn).length, w = g.l.some(d => busy.has(d.id));
    return `<button class="group ${o ? 'is-on' : ''}" type="button" aria-pressed="${!!o}" data-group="${g.id}"><span class="${o ? 'on' : 'cut'} k-${g.a}">${art(g.l[0]?.art || g.a)}</span><b>${esc(t(T[g.id]))}</b><span>${esc(w ? '…' : t(o ? (o === g.l.length ? ['Ανοιχτά', 'Open'] : [`${o} από ${g.l.length} ανοιχτά`, `${o} of ${g.l.length} open`]) : ['Κλειστά', 'Closed']))}</span></button>`;
  }).join('') : '');

  // Mobile Bottom Thumb Dock
  const dock = $('#dock');
  dock.hidden = !(whole && can.length);
  put1(dock, dock.hidden ? '' : `<button type="button" data-all role="switch" aria-checked="${!!k}"><span class="mini"></span><b>${esc(t(['Όλα', 'All']))}</b></button>` + G.slice(0, 3).map(g => {
    const o = g.l.some(isOn);
    return `<button type="button" data-group="${g.id}" aria-pressed="${o}"><span class="${o ? 'on' : 'cut'} k-${g.a}">${art(g.l[0]?.art || g.a)}</span><b>${esc(t(T[g.id]))}</b></button>`;
  }).join(''));

  // Device identification prompt (when unnamed phones exist)
  const dumb = near.filter(d => d.guess && usable(d)), mine = !v.local && dumb.find(d => d.id === v.mine);
  put1($('#who'), mine
    ? `<div class="ask"><div><h2>${esc(t(['Πώς το λένε αυτό το κινητό;', 'What is this phone called?']))}</h2><p>${esc(t(['Γράψ’ το μία φορά και θα το βλέπουν όλοι.', 'Name it once and everyone sees it.']))}</p></div><button class="btn" type="button" data-card="${mine.id}">${esc(t(['Δώσε όνομα', 'Name it']))}</button></div>`
    : whole && dumb.length && activeTab === 'devices' && !$('#guide').firstChild
      ? `<div class="ask"><div><h2>${esc(t(dumb.length === 1 ? ['1 άγνωστη συσκευή στο Wi-Fi', '1 unnamed device on Wi-Fi'] : [`${dumb.length} άγνωστες συσκευές στο Wi-Fi`, `${dumb.length} unnamed devices on Wi-Fi`]))}</h2><p>${esc(t(['Τα κινητά κρύβουν το όνομά τους. Τα βρίσκουμε μαζί σε 1 λεπτό.', 'Phones hide their name. Identify them one by one in a minute.']))}</p></div><button class="btn quiet" type="button" data-do="find">${esc(t(['Βρες ποιο είναι ποιο', 'Find which is which']))}</button></div>`
      : '');

  // 3-Tab Navigation
  const activeSchedCount = (v.schedules || []).filter(s => s.enabled).length;
  put1($('#nav'), [
    ['devices', I.devices, T.tabDevices, near.length],
    ['schedules', I.cal, T.tabSchedules, activeSchedCount],
    ['router', I.router, T.tabRouter, 0],
  ].map(([id, ic, lbl, cnt]) => `<button type="button" data-tab="${id}" ${activeTab === id ? 'aria-current="page"' : ''}>${ic}<span>${esc(t(lbl))}</span>${cnt ? `<span class="nav-badge">${cnt}</span>` : ''}</button>`).join(''));

  // Active Tab Workspace
  paintWorkspace(v, dev, can, near, far, whole);

  // Footer
  put1($('#foot'), `<p>${esc(v.demo ? t(['Δοκιμαστικό σπίτι με φανταστικές συσκευές — όλα τα κουμπιά, σενάρια και προγράμματα δουλεύουν κανονικά.', 'Sample house with invented devices — every switch, scene, and schedule works live.']) : t([`${v.router.name || 'Διακόπτης'} · ${v.push?.on ? 'Κωδικοί και ονόματα μένουν στο σπίτι σου. Έξω βγαίνουν μόνο τα μηνύματα για το κινητό, χωρίς ονόματα.' : 'Όλα μένουν στο σπίτι σου, τίποτα δεν φεύγει στο ίντερνετ.'}`, `${v.router.name || 'Homeswitch'} · ${v.push?.on ? 'Passwords and names stay at home. Only the phone messages go out, without names.' : 'Everything stays at home, nothing goes to the internet.'}`]))}</p><p>${esc(t(['Τα κινητά χάνουν το Wi-Fi του σπιτιού (τα δεδομένα κινητής μένουν).', 'Phones lose home Wi-Fi (cellular mobile data stays).']))}</p>`);

  if (openId) cardLive();
  if (!pop.hidden) renderPop();
}

// Where the internet comes from and how it reaches the devices, in one look.
function paintNet(v, count) {
  const r = v.router, m = v.mesh || {}, h = v.health, wait = v.starting && !r.found;
  const short = n => String(n || '').replace(/^(Cosmote|TP-Link) /i, '').replace(/^decoMesh-?/i, 'Deco ');
  const nodes = (m.nodes || []).filter(n => n.online || !n.known), live = nodes.filter(n => n.online).length, broken = nodes.length - live;
  const spots = nodes.length || Math.max(0, v.devices.filter(d => d.kind === 'router' && !d.main && !d.twin && /deco/i.test(d.name.join())).length);
  const main = [r.name && short(r.name) || r.detected || t(wait ? ['Ψάχνω…', 'Looking…'] : ['Router', 'Router']), r.primaryReady ? (down || r.error ? ['warn', ['Δεν απαντά', 'No answer']] : ['ok', ['Συνδεδεμένο', 'Connected']]) : wait ? ['wait', ['Ένα λεπτό', 'One moment']] : r.found ? ['lock', ['Θέλει κωδικό', 'Needs password']] : ['warn', ['Μόνο βλέπω', 'View only']]];
  const step = (ico, name, state, line, attr) => `<button class="hop is-${state}" type="button" ${attr}><span class="hop-ico">${ico}</span><b>${esc(name)}</b><small>${esc(line)}</small></button>`;
  put1($('#net'), `<div class="chain">${[
    step(I.globe, t(['Ίντερνετ', 'Internet']), !h ? 'wait' : h.wanOk ? 'ok' : 'bad', !h ? '…' : h.wanOk ? t(['Λειτουργεί', 'Working']) : t(['Έπεσε', 'Down']), 'data-do="health"'),
    step(I.router, main[0], main[1][0], t(main[1][1]), main[1][0] === 'lock' ? 'data-unlock' : 'data-tab="router" data-jump'),
    m.found || m.natDetected ? step(m.ready || !m.found ? I.wifi : I.lock, short(m.name || m.natDetected?.name || 'Deco'), m.ready ? (m.error || broken ? 'warn' : 'ok') : m.found ? 'lock' : 'warn', m.ready ? (m.error ? t(['Δεν απαντά', 'No answer']) : broken ? t([`${live} από ${nodes.length} σημεία`, `${live} of ${nodes.length} points`]) : spots > 1 ? t([`${spots} σημεία Wi-Fi`, `${spots} Wi-Fi points`]) : t(['Συνδεδεμένο', 'Connected'])) : m.found ? t(['Θέλει κωδικό', 'Needs password']) : t(['Δεν φαίνεται από εδώ', 'Out of sight']), m.ready ? 'data-tab="router" data-jump' : m.found ? 'data-unlock' : 'data-away') : '',
    step(I.devices, String(count), count ? 'ok' : 'wait', t(count === 1 ? ['συσκευή τώρα', 'device now'] : ['συσκευές τώρα', 'devices now']), 'data-tab="devices" data-jump'),
  ].filter(Boolean).join('<i class="wire"></i>')}</div>`);
}

function paintWorkspace(v, dev, can, near, far, whole) {
  const ws = $('#workspace');
  if (activeTab === 'devices') {
    // Preserve search input DOM cleanly without ever losing typing focus!
    if (ws.__tab !== 'devices') {
      ws.__tab = 'devices';
      ws.__h = null;
      ws.innerHTML = `<div class="toolbar"><div class="search-box">${I.search}<input id="searchIn" type="search" autocomplete="off" spellcheck="false"><button class="search-clear" id="searchClr" type="button" hidden>${I.x}</button></div><div class="filter-row" id="filters"></div></div><div id="list"></div>`;
      const sin = $('#searchIn');
      sin.value = searchTerm;
      sin.oninput = () => { searchTerm = sin.value; $('#searchClr').hidden = !searchTerm; paint(); };
      $('#searchClr').onclick = () => { searchTerm = ''; sin.value = ''; $('#searchClr').hidden = true; sin.focus(); paint(); };
    }
    const sin = $('#searchIn');
    if (sin) {
      sin.placeholder = t(['Αναζήτηση συσκευής, δωματίου, IP… (πάτα /)', 'Search device, room, IP… (press /)']);
      $('#searchClr').hidden = !searchTerm;
    }

    // Filters + group-by pills
    const cutCnt = near.filter(d => !isOn(d)).length, onCnt = near.filter(d => isOn(d) && d.online).length;
    const grpOpts = [['room', T.byRoom], ...(v.people?.length ? [['people', T.byPeople]] : []), ...(flow() ? [['use', T.byUse]] : [])];
    if (!grpOpts.some(x => x[0] === by)) by = 'room';
    put1($('#filters'), [
      ['all', t(['Όλες', 'All']) + ` (${near.length})`],
      ['on', t(['Ανοιχτές', 'Online']) + ` (${onCnt})`],
      ['cut', t(['Κλειστές', 'Closed']) + ` (${cutCnt})`],
    ].map(([id, lbl]) => `<button class="fpill" type="button" data-filt="${id}" aria-pressed="${filterStatus === id}">${esc(lbl)}</button>`).join('') +
      `<span class="fpill-sep"></span>` +
      grpOpts.map(([id, lbl]) => `<button class="fpill" type="button" data-by="${id}" aria-pressed="${by === id}">${esc(t(lbl))}</button>`).join(''));

    const people = v.people || [];
    // Apply search + status filter
    const needle = searchTerm.trim().toLowerCase();
    const matches = d => {
      if (filterStatus === 'on' && (!isOn(d) || !d.online)) return false;
      if (filterStatus === 'cut' && isOn(d)) return false;
      if (!needle) return true;
      const own = d.owner && personOf(d.owner)?.name || '';
      const hay = `${t(d.name)} ${d.name.join(' ')} ${d.maker} ${d.model} ${d.ip} ${d.id} ${t(ROOM[d.room] || '')} ${own} ${d.note || ''}`.toLowerCase();
      return hay.includes(needle);
    };
    const visNear = near.filter(matches), visFar = far.filter(matches);

    const g = [];
    if (use()) {
      const l = [...visNear].sort((a, b) => b.today - a.today);
      if (l.length) g.push({ key: 'use', head: '', list: l, max: l[0]?.today || 0 });
    } else if (by === 'people' && people.length) {
      for (const p of people) {
        const l = visNear.filter(d => d.owner === p.id);
        if (!l.length) continue;
        const u = l.filter(d => usable(d) && !d.protected), o = u.some(isOn);
        g.push({ key: 'per-' + p.id, list: l, head: `<span class="p-av p-${esc(p.color || 'gold')}" style="width:24px;height:24px;font-size:12px">${esc(p.name.slice(0, 1).toUpperCase())}</span><span>${esc(p.name)}</span><span class="rm-cnt">${l.filter(isOn).length}/${l.length}</span><span class="sp"></span>${whole && u.length ? `<button type="button" data-pcut="${esc(p.id)}">${esc(t(o ? T.cutRoom : T.openRoom))}</button>` : ''}` });
      }
      const rest = visNear.filter(d => !d.owner || !people.some(p => p.id === d.owner));
      if (rest.length) g.push({ key: 'per-other', list: rest, head: `<span>${esc(t(['Κοινές συσκευές', 'Shared devices']))}</span><span class="rm-cnt">${rest.length}</span><span class="sp"></span>` });
    } else {
      for (const r of ['living', 'bedroom', 'kids', 'office', 'kitchen', 'hall']) {
        const l = visNear.filter(d => (ROOM_ORDER.includes(d.room) ? d.room : 'hall') === r);
        if (!l.length) continue;
        const u = l.filter(d => usable(d) && !d.protected), o = u.some(isOn);
        g.push({ key: r, list: l, head: `<span>${esc(t(ROOM[r]))}</span><span class="rm-cnt">${l.filter(isOn).length}/${l.length}</span><span class="sp"></span>${whole && u.length > 0 && l.length > 1 ? `<button type="button" data-roomcut="${r}">${esc(t(o ? T.cutRoom : T.openRoom))}</button>` : ''}` });
      }
    }
    if (visFar.length) g.push({ key: 'far', fold: true, head: esc(t(T.away)) + `&nbsp;(${visFar.length})`, list: visFar });

    const li = $('#list');
    if (li) {
      li.classList.toggle('by-use', !!use());
      if (!g.length) {
        li.__k = null;
        put1(li, `<div class="empty-state"><b>${esc(t(['Δεν βρέθηκαν συσκευές', 'No matching devices']))}</b><span>${esc(t(['Δοκίμασε άλλο φίλτρο ή αναζήτηση.', 'Try another filter or search term.']))}</span></div>`);
      } else {
        rows(li, g);
      }
    }
    return;
  }

  if (activeTab === 'schedules') {
    ws.__tab = 'schedules';
    const scheds = v.schedules || [];
    const describeTarget = tg => {
      if (!tg || tg.all) return t(['Όλο το σπίτι (εκτός προστατευμένων)', 'Whole house (except protected)']);
      const parts = [];
      if (tg.kinds?.length) parts.push(tg.kinds.map(k => t(KIND[k] || [k, k])).join(', '));
      if (tg.rooms?.length) parts.push(tg.rooms.map(r => t(ROOM[r] || [r, r])).join(', '));
      if (tg.people?.length) parts.push(tg.people.map(id => personOf(id)?.name || id).join(', '));
      return parts.join(' · ') || t(['Επιλεγμένες συσκευές', 'Selected devices']);
    };
    const templates = [
      { id: 'tpl-kids', name: t(['Ύπνος παιδιών', 'Kids bedtime']), start: '22:00', end: '07:00', days: [0, 1, 2, 3, 4], target: { kinds: ['console', 'tablet', 'tv', 'box'] }, shutTvs: true },
      { id: 'tpl-study', name: t(['Ώρα διαβάσματος', 'Study hours']), start: '16:00', end: '18:00', days: [1, 2, 3, 4, 5], target: { kinds: ['console', 'tv', 'box'] }, shutTvs: true },
      { id: 'tpl-night', name: t(['Καληνύχτα όλο το σπίτι', 'Whole house sleep']), start: '23:30', end: '07:00', days: [0, 1, 2, 3, 4, 5, 6], target: { all: true }, shutTvs: true },
    ];
    paintWorkspace.templates = templates;
    put1(ws, `<div class="sec-head"><h2>${esc(t(['Αυτόματα προγράμματα', 'Automatic schedules']))}</h2><button class="sec-add" type="button" data-sched-new>${I.plus} ${esc(t(['Νέο πρόγραμμα', 'New schedule']))}</button></div>
      <div class="sched-list">${scheds.length ? scheds.map(s => `<div class="sched-card ${s.activeNow ? 'is-live' : ''}"><div class="sched-top"><div><b>${esc(s.name)} ${s.activeNow ? `<span class="bdg b-tm">${esc(t(['ΕΝΕΡΓΟ ΤΩΡΑ', 'ACTIVE NOW']))}</span>` : ''}</b><div class="sched-time">${esc(s.start)} – ${esc(s.end)}</div></div><button class="sw" type="button" role="switch" aria-checked="${!!s.enabled}" data-sched-tog="${esc(s.id)}" aria-label="${esc(s.name)}"></button></div><div class="sched-meta"><span>${esc(describeTarget(s.target))}${s.shutTvs ? ` · ${esc(t(['Κλείνει και TV', 'Turns TVs off']))}` : ''}</span></div><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><div class="day-pills">${DAY_ORDER.map(d => `<span class="${(s.days || []).includes(d) ? 'on' : ''}">${esc(t(DAYS[d]))}</span>`).join('')}</div><div style="display:flex;gap:6px"><button class="mini-btn" type="button" data-sched-edit="${esc(s.id)}">${I.edit} ${esc(t(['Αλλαγή', 'Edit']))}</button><button class="mini-btn" type="button" data-sched-del="${esc(s.id)}">${I.trash}</button></div></div></div>`).join('') : `<div class="empty-state"><b>${esc(t(['Κανένα πρόγραμμα ακόμα', 'No schedules yet']))}</b><span>${esc(t(['Φτιάξε αυτόματο ωράριο ή διάλεξε ένα έτοιμο παρακάτω.', 'Create a custom rule or pick a quick template below.']))}</span></div>`}</div>
      <div class="sec-head" style="margin-top:18px"><h2>${esc(t(['Έτοιμα πρότυπα (1 πάτημα)', 'One-tap templates']))}</h2></div>
      <div class="tpl-grid">${templates.map(tp => `<button class="tpl-btn" type="button" data-sched-tpl="${tp.id}"><div><b>${esc(tp.name)}</b><small>${esc(tp.start)} – ${esc(tp.end)} · ${esc(describeTarget(tp.target))}</small></div><span class="sec-add">${I.plus}</span></button>`).join('')}</div>`);
    return;
  }

  if (activeTab === 'router') {
    ws.__tab = 'router';
    const r = v.router, m = v.mesh || {}, h = v.health;
    const onlineDevs = dev.filter(d => d.online && !d.blocked);
    const b5 = onlineDevs.filter(d => d.band === '5g' || d.band === '6g').length;
    const b2 = onlineDevs.filter(d => d.band === '2.4g').length;
    const bw = onlineDevs.filter(d => d.wired || d.band === 'wired').length;
    const nodes = r.nodes || [];
    const logs = v.log || [];
    put1(ws, `<div class="hub-grid">
      <div class="hub-card">
        <h3><span>${esc(r.dualActive ? t(['Τα routers του σπιτιού', 'The routers of the house']) : (r.name || r.detected || t(['Κεντρικό router', 'Main router'])))}</span><button class="mini-btn" type="button" data-do="health">${I.activity} ${esc(t(['Έλεγχος τώρα', 'Check now']))}</button></h3>
        <div class="dual-row">
          <div class="dual-box ${r.primaryReady ? 'is-ok' : ''}"><b><span class="dot ${r.primaryReady ? '' : r.found ? 'warn' : 'bad'}"></span>${esc(r.name || t(['Κεντρικό router', 'Main router']))}</b><small>${esc(r.host || '—')} · ${r.primaryReady ? esc(t(['Συνδεδεμένο', 'Connected'])) + (h?.routerMs ? ` (${h.routerMs}ms)` : '') : esc(t(['Εκτός σύνδεσης', 'Not connected']))}</small></div>
          <div class="dual-box ${m.ready ? 'is-ok' : ''}"><b><span class="dot ${m.ready ? '' : m.found || m.natDetected ? 'warn' : 'bad'}"></span>${esc(m.name || m.natDetected?.name || 'TP-Link Deco Mesh')}</b><small>${esc(m.host || m.natDetected?.ip || '—')} · ${m.ready ? esc(t(['Συνδεδεμένο', 'Connected'])) + (h?.meshMs ? ` (${h.meshMs}ms)` : '') : m.natDetected ? esc(t(['Δεν φαίνεται από εδώ', 'Not visible from here'])) : m.found ? esc(t(['Θέλει κωδικό', 'Needs password'])) : esc(t(['Δεν βρέθηκε', 'Not detected']))}</small></div>
        </div>
        <div class="stats-grid">
          <div class="stat-box ${h?.routerOk === false ? 'bad' : 'ok'}"><small>Router</small><strong>${h?.routerMs != null ? `${h.routerMs} ms` : (r.ms != null ? `${r.ms} ms` : (ready() ? 'OK' : '—'))}</strong></div>
          <div class="stat-box ${h ? (h.wanOk ? 'ok' : 'bad') : ''}"><small>Internet</small><strong>${h ? (h.wanOk ? `${h.wanMs} ms` : t(['Εκτός', 'Down'])) : '—'}</strong></div>
          <div class="stat-box"><small>${esc(t(['Συνδεδεμένες', 'Connected']))}</small><strong>${onlineDevs.length} / ${dev.length}</strong></div>
        </div>
        <div class="small">${esc(t([`Ζώνες δικτύου: ${b5} σε 5 GHz · ${b2} σε 2.4 GHz · ${bw} με καλώδιο`, `Bands: ${b5} on 5 GHz · ${b2} on 2.4 GHz · ${bw} wired`]))}</div>
        ${nodes.length ? `<div><div class="small" style="font-weight:750;margin-bottom:6px">${esc(t(['Σημεία Wi-Fi του Deco', 'Deco Wi-Fi points']))}</div>${nodes.map(n => `<div class="line" style="margin-bottom:6px"><div><b>${esc(n.name || n.model || 'Deco')} ${n.main ? esc(t(['(κύριο)', '(main)'])) : ''}</b><span>${n.online ? '' : `${esc(t(['Δεν λειτουργεί', 'Not working']))} · `}${esc(n.ip || n.mac)}${n.model ? ` · ${esc(n.model)}` : ''}</span></div><span class="dot ${n.online ? '' : 'bad'}"></span></div>`).join('')}</div>` : ''}
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          ${r.page ? `<a class="mini-btn" href="${esc(r.page)}" target="_blank" rel="noreferrer">${I.router} ${esc(t(['Σελίδα router', 'Router admin']))}</a>` : ''}
          ${m.page ? `<a class="mini-btn" href="${esc(m.page)}" target="_blank" rel="noreferrer">${I.wifi} ${esc(t(['Σελίδα Deco', 'Deco admin']))}</a>` : ''}
          ${v.local && !v.demo ? `<button class="mini-btn" type="button" data-do="router-ip">${I.edit} ${esc(t(['Διεύθυνση router', 'Router address']))}</button>` : ''}
          ${r.primaryReady && v.local && !v.demo ? `<button class="mini-btn" type="button" data-do="forget">${esc(t(['Ξέχασε κωδικό Router', 'Forget Router pw']))}</button>` : ''}
          ${m.ready && v.local && !v.demo ? `<button class="mini-btn" type="button" data-do="forget-mesh">${esc(t(['Ξέχασε κωδικό Deco', 'Forget Deco pw']))}</button>` : ''}
        </div>
      </div>

      <div class="hub-card">
        <h3><span>${esc(t(['Εργαλεία & Ρυθμίσεις', 'Tools & Settings']))}</span></h3>
        ${ready() ? paint.guard : ''}
        ${v.local && !v.demo && typeof v.autostart === 'boolean' ? `<div class="guard-bar ${v.autostart ? 'is-on' : ''}"><span class="guard-ico">${I.power}</span><div><b>${esc(t(['Ξεκίνα μαζί με τα Windows', 'Start with Windows']))}</b><small>${esc(t(['Ό,τι έκλεισες μένει κλειστό και χωρίς αυτό. Χρειάζεται για προγράμματα και χρονοδιακόπτες.', 'What you closed stays closed without it. Schedules and timers need it.']))}</small></div><button class="sw" type="button" role="switch" aria-checked="${v.autostart}" data-autostart aria-label="${esc(t(['Ξεκίνα μαζί με τα Windows', 'Start with Windows']))}"></button></div>` : ''}
        ${v.local && !v.demo ? `<div class="guard-bar ${v.prefs?.pcNotes !== false ? 'is-on' : ''}"><span class="guard-ico">${I.bell}</span><div><b>${esc(t(['Μηνύματα στον υπολογιστή', 'Messages on this computer']))}</b><small>${esc(t(['Όταν ένα παιδί ζητάει χρόνο, σβήνει ένα Deco ή πέφτει το ίντερνετ.', 'When a child asks for time, a Deco goes off or the internet goes down.']))}</small></div><button class="sw" type="button" role="switch" aria-checked="${v.prefs?.pcNotes !== false}" data-pcnotes aria-label="${esc(t(['Μηνύματα στον υπολογιστή', 'Messages on this computer']))}"></button></div>` : ''}
        <div class="tools-grid">
          <button class="tool-btn" type="button" data-guide="people">${I.check}<span>${esc(t(['Οδηγός: ποιανού είναι τι', 'Guide: whose is what']))}</span></button>
          ${v.local && !v.demo ? `<button class="tool-btn" type="button" data-do="push">${I.bell}<span>${esc(t(v.push?.on ? ['Μηνύματα στο κινητό: ναι', 'Phone messages: on'] : ['Μηνύματα στο κινητό', 'Messages on the phone']))}</span></button>` : ''}
          <button class="tool-btn" type="button" data-do="look">${I.refresh}<span>${esc(t(['Βαθιά σάρωση Wi-Fi', 'Deep Wi-Fi scan']))}</span></button>
          <button class="tool-btn" type="button" data-do="find">${I.search}<span>${esc(t(['Ποιο κινητό είναι ποιο;', 'Find unknown phone']))}</span></button>
          ${v.local && !v.demo ? `<button class="tool-btn" type="button" data-do="phone">${I.phone}<span>${esc(t(['Τηλεχειριστήριο στο κινητό', 'Phone remote QR']))}</span></button>` : ''}
          <button class="tool-btn" type="button" data-person-manage>${I.users}<span>${esc(t(['Μέλη οικογένειας', 'Family profiles']))}</span></button>
          ${v.local ? `<button class="tool-btn" type="button" data-do="export">${I.download}<span>${esc(t(['Εξαγωγή ρυθμίσεων', 'Export backup']))}</span></button>` : ''}
          ${v.local ? `<button class="tool-btn" type="button" data-do="import">${I.upload}<span>${esc(t(['Εισαγωγή ρυθμίσεων', 'Import backup']))}</span></button>` : ''}
        </div>
      </div>

      <div class="hub-card">
        <h3><span>${esc(t(['Ιστορικό κινήσεων', 'Activity log']))}</span></h3>
        ${logs.length ? `<ul class="log-list">${logs.map(e => `<li><time>${esc(new Date(e.at).toDateString() === new Date().toDateString() ? clock(e.at) : new Date(e.at).toLocaleDateString(L ? 'en-GB' : 'el-GR', { day: 'numeric', month: 'numeric' }) + ' ' + clock(e.at))}</time><span>${esc(t(e.text))}</span></li>`).join('')}</ul>` : `<p class="small">${esc(t(['Δεν υπάρχουν κινήσεις ακόμα.', 'No activity yet.']))}</p>`}
      </div>
    </div>`);
  }
}

const whyWrong = (target = 'primary') => `<h3>${esc(t(['Είσαι σίγουρος ότι είναι σωστός; Τότε φταίει ένα από αυτά:', 'Sure it is right? Check these:']))}</h3><ol class="why">${target !== 'mesh' && view.router.kind === 'speedport' ? `<li><b>${esc(t(['Είναι ο κωδικός του Wi-Fi.', 'It is the Wi-Fi password.']))}</b> ${esc(t(['Το αυτοκόλλητο έχει δύο: ένας είναι για το Wi-Fi, άλλος για τη σελίδα του router.', 'The sticker has two: one for Wi-Fi, another for the router page.']))}</li><li><b>${esc(t(['Τον έχεις αλλάξει κάποτε.', 'You changed it before.']))}</b> ${esc(t(['Τότε του αυτοκόλλητου δεν ισχύει πια.', 'Then the sticker password no longer applies.']))}</li>` : `<li><b>${esc(t(['Τον έχεις αλλάξει κάποτε.', 'You changed it before.']))}</b> ${esc(t(['Το Deco κρατάει δικό του αντίγραφο και μπορεί να έχει μείνει στον παλιό κωδικό TP-Link.', 'Deco may still hold your previous TP-Link account password.']))}</li><li><b>${esc(t(['Είναι ο κωδικός του Wi-Fi.', 'It is the Wi-Fi password.']))}</b> ${esc(t(['Το Deco ζητάει τον κωδικό του TP-Link λογαριασμού σου, όχι του Wi-Fi.', 'Deco asks for your TP-Link account password, not the Wi-Fi password.']))}</li>${view.router.kind === 'speedport' ? `<li><b>${esc(t(['Δεν τον θυμάσαι;', 'Forgot it?']))}</b> ${esc(t(['Αποσυνδέσου από την εφαρμογή Deco, πάτα «Ξέχασα τον κωδικό» και βάλε καινούριο. Το Wi-Fi και ο κωδικός του δεν αλλάζουν, κανείς στο σπίτι δεν αποσυνδέεται.', 'Sign out of the Deco app, tap “Forgot password” and set a new one. The Wi-Fi and its password stay the same, nobody at home is disconnected.']))}</li><li><b>${esc(t(['Γίνεται και χωρίς κωδικό.', 'It also works without one.']))}</b> ${esc(t(['Στην εφαρμογή Deco: More → Advanced → Operation Mode → Access Point. Τότε όλες οι συσκευές φαίνονται στο κεντρικό router. Το Wi-Fi κόβεται για λίγα λεπτά όσο αλλάζει.', 'In the Deco app: More → Advanced → Operation Mode → Access Point. Then the main router sees every device. The Wi-Fi drops for a few minutes while it changes.']))}</li>` : ''}`}</ol>${(target === 'mesh' ? view.mesh?.page : view.router.page) ? `<a class="btn quiet" href="${esc(target === 'mesh' ? view.mesh.page : view.router.page)}" target="_blank" rel="noreferrer">${esc(t(['Δοκίμασέ τον στη σελίδα του router', 'Try it on the router page']))}</a>` : ''}`;

/* ---- modal sheet & editors ---- */
const sheet = $('#sheet'), shut = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('close', () => {
  if (sheet.__pair) { wire.act('pairStop', { id: sheet.__pair }).catch(() => {}); sheet.__pair = null; }
  openId = null; hunt = null; house.pick(null); fam.closed(); guide.closed();
});
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-x]')) shut(); });
const show = html => { closePop(); fam.closed(); sheet.innerHTML = `<div class="sheet">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const xBtn = () => `<button class="x" type="button" data-x aria-label="${esc(t(T.close))}">${I.x}</button>`;
const tools = { t, esc, I, art, ROOM, KIND, show: h => show(h), xBtn, say, toast, wrong, toggle, put1, usable, isOn, lives, clock, status, view: () => view, wire: () => wire };
const fam = makeFamily(tools), guide = makeGuide(tools);

const QUICK = [
  [['Το κινητό μου', 'My phone'], 'phone'], [['Κινητό της μαμάς', 'Mum’s phone'], 'phone'],
  [['Κινητό του μπαμπά', 'Dad’s phone'], 'phone'], [['Κινητό παιδιού', 'Child’s phone'], 'phone'],
  [['Τάμπλετ', 'Tablet'], 'tablet'], [['Φορητός υπολογιστής', 'Laptop'], 'computer'],
  [['Κινητό καλεσμένου', 'Guest’s phone'], 'phone'],
];
const quick = () => `<div class="picks" style="margin-top:8px">${QUICK.map(([n], i) => `<button type="button" data-quick="${i}">${esc(t(n))}</button>`).join('')}</div>`;

/* ---- device finder wizard ---- */
let hunt = null;
const huntHead = h => `<header class="plain"><div><h2>${esc(t(h))}</h2></div>${xBtn()}</header>`;
function find() {
  openId = null; const not = hunt?.not || new Set();
  show(huntHead(['Ποιο είναι ποιο;', 'Which is which?']) + `<ol class="steps"><li>${esc(t(['Πιάσε το κινητό που θέλεις να βρεις.', 'Pick up the phone you want to find.']))}</li><li>${esc(t(['Κλείσε του το Wi-Fi.', 'Switch its Wi-Fi off.']))}</li></ol><p class="waiting" role="status">${esc(t(['Περιμένω να δω ποιο θα φύγει. Μπορεί να πάρει ένα λεπτό.', 'Waiting to see which one leaves. This can take a minute.']))}</p>`);
  hunt = { not, from: new Set(view.devices.filter(d => usable(d) && d.online && !d.blocked).map(d => d.id)) };
}
function hunting() {
  if (!hunt || hunt.done || !sheet.open) return;
  const gone = view.devices.filter(d => hunt.from.has(d.id) && !hunt.not.has(d.id) && !d.online && !d.blocked).sort((a, b) => b.guess - a.guess), d = gone[0];
  if (!d) return;
  hunt.done = true; if (navigator.vibrate) navigator.vibrate([20, 60, 20]);
  show(huntHead(['Το βρήκα!', 'Found it!']) + `<div class="line"><div><b>${esc(t(d.name))}</b><span>${esc(t(['Μόλις έφυγε από το Wi-Fi.', 'It just left the Wi-Fi.']))}</span></div><span class="k-${d.kind}">${art(d.art || d.kind)}</span></div><form id="hEdit"><h3>${esc(t(['Πώς το λες εσύ;', 'What do you call it?']))}</h3><div class="field"><input id="eName" maxlength="40" required value="${esc(d.guess ? '' : t(d.name))}"></div>${quick()}<button class="btn" style="width:100%;margin-top:12px">${esc(t(['Αποθήκευση', 'Save']))}</button></form><button class="btn quiet" type="button" id="hNot">${esc(t(['Δεν είναι αυτό, συνέχισε', 'Not this one, keep looking']))}</button>`);
  sheet.querySelector('#hNot').onclick = () => { hunt.not.add(d.id); find(); };
  sheet.querySelector('#hEdit').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = { id: d.id, name: f.querySelector('#eName').value.trim() }; if (!b.name) return; if (f.dataset.kind) b.kind = f.dataset.kind;
    try { await wire.act('edit', b); } catch (x) { return say(wrong(x)); }
    const more = view.devices.filter(x => x.guess && usable(x) && x.online && x.id !== d.id).length;
    show(huntHead([`Έτοιμο: ${b.name}`, `Done: ${b.name}`]) + `<p>${esc(t(['Άνοιξέ του ξανά το Wi-Fi.', 'Switch its Wi-Fi back on.']))}</p>` + (more ? `<button class="btn" type="button" id="hNext">${esc(t(more === 1 ? ['Βρες και το τελευταίο', 'Find the last one'] : [`Βρες το επόμενο (${more})`, `Find next (${more} left)`]))}</button>` : `<button class="btn" type="button" data-x>${esc(t(['Τέλος', 'Done']))}</button>`));
    const n = sheet.querySelector('#hNext'); if (n) n.onclick = () => find();
  };
}

/* ---- device detail sheet ---- */
function card(id) {
  const d = view.devices.find(x => x.id === id); if (!d) return;
  openId = id; house.pick(id); tip.hidden = true;
  const people = view.people || [];
  show(`<header><span id="cArt"></span><div><h2 id="cName"></h2><p id="cSt"></p></div>${xBtn()}</header>
    <div id="cNet"></div>
    <div id="cPow"></div>
    <div id="cLater"></div>
    <div class="flow" id="cFlow"></div>
    ${usable(d) ? `<div class="line"><div><b>${esc(t(['Προστατευμένη συσκευή', 'Protected device']))}</b><span>${esc(t(['Δεν κλείνει με «Όλο το σπίτι», «Καληνύχτα» ή προγράμματα.', 'Stays on with Whole House, Goodnight, and schedules.']))}</span></div><button class="sw" id="cProt" type="button" role="switch" aria-checked="${!!d.protected}" data-prot="${d.id}" aria-label="${esc(t(['Προστατευμένη', 'Protected']))}"></button></div>` : ''}
    ${!d.self && !d.still && ['computer', 'tv', 'console', 'box'].includes(d.kind) ? `<button class="btn quiet" type="button" data-wake="${d.id}">${I.zap} ${esc(t(['Άναψε τη συσκευή από μακριά', 'Wake this device']))}</button>` : ''}
    ${d.self || d.still ? '' : `<form id="cEdit">
      <h3>${esc(t(['Ρυθμίσεις συσκευής', 'Device settings']))}</h3>
      <div class="field"><label for="eName">${esc(t(['Όνομα', 'Name']))}</label><input id="eName" maxlength="40" value="${esc(d.guess ? '' : t(d.name))}" ${d.guess ? `placeholder="${esc(t(d.name))}"` : ''}></div>
      ${d.guess ? quick() : ''}
      ${d.kind === 'router' ? '' : `<div class="two" style="margin-top:10px">
        <label class="field">${esc(t(['Τύπος', 'Type']))}<select id="eKind">${Object.entries(KIND).filter(([k]) => k !== 'router').map(([k, n]) => `<option value="${k}" ${k === d.kind ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>
        <label class="field">${esc(t(['Δωμάτιο', 'Room']))}<select id="eRoom">${Object.entries(ROOM).map(([k, n]) => `<option value="${k}" ${k === d.room ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>
      </div>
      <div class="two" style="margin-top:10px">
        <label class="field">${esc(t(['Μέλος οικογένειας', 'Family member']))}<select id="eOwner"><option value="">${esc(t(['— Κανένα / Κοινή —', '— Shared —']))}</option>${people.map(p => `<option value="${esc(p.id)}" ${p.id === d.owner ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label class="field">${esc(t(['Σημείωση', 'Note']))}<input id="eNote" maxlength="100" value="${esc(d.note || '')}" placeholder="${esc(t(['προαιρετικά', 'optional']))}"></label>
      </div>`}
      <button class="btn" style="width:100%;margin-top:12px">${esc(t(['Αποθήκευση', 'Save']))}</button>
    </form>`}
    ${!d.online && !d.blocked && !d.fixed && !d.still ? `<button class="btn danger" type="button" data-forget-dev="${d.id}">${I.trash} ${esc(t(['Διαγραφή από τη λίστα', 'Remove from list']))}</button>` : ''}
    <p class="small" id="cMore"></p>`);

  sheet.querySelector('#cEdit')?.addEventListener('submit', async e => {
    e.preventDefault();
    const b = { id };
    const n = sheet.querySelector('#eName').value.trim(); if (n && n !== t(d.name)) b.name = n;
    const k = sheet.querySelector('#eKind')?.value, r = sheet.querySelector('#eRoom')?.value;
    const o = sheet.querySelector('#eOwner')?.value, nt = sheet.querySelector('#eNote')?.value;
    if (k && k !== d.kind) b.kind = k;
    if (r && r !== d.room) b.room = r;
    if (o !== undefined && o !== (d.owner || '')) b.owner = o;
    if (nt !== undefined && nt !== (d.note || '')) b.note = nt;
    try { await wire.act('edit', b); shut(); say(t(['Αποθηκεύτηκε.', 'Saved.'])); } catch (x) { say(wrong(x)); }
  });
  cardLive();
}

function cardLive() {
  const d = view.devices.find(x => x.id === openId);
  if (!d || !sheet.querySelector('#cName')) return;
  const s = i => sheet.querySelector('#' + i);
  const on = d.online && !d.blocked && d.power?.state !== 'off';
  const a = `<span class="${on ? 'on' : ''} ${d.blocked ? 'cut' : ''} k-${d.kind}">${art(d.art || d.kind)}</span>`, key = on + d.kind + d.blocked;
  if (s('cArt').__k !== key) { s('cArt').__k = key; s('cArt').innerHTML = a; }
  s('cName').textContent = t(d.name);
  s('cSt').textContent = status(d);
  const cp = s('cProt'); if (cp) cp.setAttribute('aria-checked', String(!!d.protected));

  put1(s('cNet'), usable(d)
    ? `<div class="line"><div><b>${esc(t(T.net))}</b><span>${esc(isOn(d) ? t(['Ανοιχτό. Πάτησε για να το κλείσεις.', 'On. Press to close it.']) : t(['Κλειστό μέχρι να το ανοίξεις.', 'Closed until you open it.']))}</span></div>${toggle(d)}</div>`
    : `<p class="small">${esc(wrong({ error: d.behind ? 'behind' : 'self' }))}</p>${d.behind ? `<button class="btn" type="button" data-unlock>${I.lock} ${esc(t(['Σύνδεσε το Deco', 'Connect the Deco']))}</button>` : ''}`);

  put1(s('cPow'), d.power
    ? `<div class="line"><div><b>${esc(t(d.kind === 'tv' ? T.tvPower : T.boxPower))}</b><span>${esc(!d.power.paired ? t(['Θέλει μία φορά κωδικό από την οθόνη της.', 'Needs a one-time code from its screen.']) : d.power.state === 'on' ? t(['Αναμμένη. Πάτησε για να κλείσει.', 'On. Press to turn off.']) : d.power.state === 'off' ? t(['Κλειστή. Πάτησε για να ανάψει.', 'Off. Press to turn on.']) : t(['Δεν απαντά τώρα.', 'Not answering right now.']))}</span></div>${d.power.paired ? pwBtn(d) : `<button class="btn" type="button" data-pw="${d.id}">${esc(t(['Σύνδεση', 'Connect']))}</button>`}</div>`
    : '');

  put1(s('cLater'), usable(d) && ready()
    ? `<h3>${esc(t(d.blocked ? ['Χρονοδιακόπτης ανοίγματος', 'Auto-open timer'] : ['Κλείσε μόνο για', 'Close only for']))}</h3><div class="picks">${[
      [['15λ', '15m'], 15], [['30λ', '30m'], 30], [['1 ώρα', '1h'], 60], [['2 ώρες', '2h'], 120], [['Ως 07:00', 'Until 07:00'], 'morning'],
    ].map(([n, m]) => `<button type="button" data-cut="${d.id}" data-m="${m}">${esc(t(n))}</button>`).join('')}${d.blocked && d.until ? `<button type="button" data-ext="${d.id}" data-add="30">+30${L ? 'm' : 'λ'}</button><button type="button" data-ext="${d.id}" data-add="0">${esc(t(['Χωρίς όριο', 'Clear timer']))}</button>` : ''}</div>`
    : '');

  const h = past.get(d.id) || [], top = Math.max(40, ...h);
  const pts = h.map((v, i) => [i / Math.max(1, h.length - 1) * 300, 55 - v / top * 50]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  s('cFlow').hidden = !flow() || d.kind === 'router';
  s('cFlow').innerHTML = `<dl><div><dt>${esc(t(['Τώρα', 'Right now']))}</dt><dd>${esc(speed(d.down + d.up) || '0 KB/s')}</dd></div><div><dt>${esc(t(['Σήμερα', 'Today']))}</dt><dd>${esc(amount(d.today))}</dd></div></dl>${pts.length > 2 ? `<svg viewBox="0 0 300 58" preserveAspectRatio="none"><path class="a" d="${line}L300 58L0 58z"/><path class="l" d="${line}"/></svg>` : ''}`;

  s('cMore').textContent = [
    d.dropMode === 'dual' && t(['Κλειστή και στα δύο routers', 'Closed on both routers']),
    d.meshNode && t([`Κόμβος Mesh: ${d.meshNode}`, `Mesh node: ${d.meshNode}`]),
    d.maker && t([`Κατασκευαστής: ${d.maker}`, `Maker: ${d.maker}`]),
    d.model && t([`Μοντέλο: ${d.model}`, `Model: ${d.model}`]),
    bandLabel(d) && t([`Σύνδεση: ${bandLabel(d)}`, `Link: ${bandLabel(d)}`]),
    d.said && t([`Όνομα στο router: ${d.said}`, `Router name: ${d.said}`]),
    d.ip && `IP ${d.ip}`,
    /:/.test(d.id) && d.id,
  ].filter(Boolean).join(' · ');
}

/* ---- Scene Editor Modal ---- */
function sceneModal(id) {
  openId = null;
  const ex = id ? view.scenes.find(s => s.id === id) : null;
  const tg = ex?.target || { kinds: ['tv', 'console'] };
  const targetType = tg.all ? 'all' : tg.rooms?.length ? 'rooms' : tg.people?.length ? 'people' : 'kinds';
  const people = view.people || [];
  show(`<header class="plain"><div><h2>${esc(t(ex ? ['Επεξεργασία κουμπιού', 'Edit one-tap button'] : ['Νέο γρήγορο κουμπί', 'New one-tap button']))}</h2></div>${xBtn()}</header>
    <form id="scForm" class="sheet" style="padding:0">
      <div class="field"><label for="scName">${esc(t(['Όνομα κουμπιού', 'Button name']))}</label><input id="scName" maxlength="36" required value="${esc(ex ? t(ex.name) : '')}" placeholder="${esc(t(['π.χ. Κλείσε Σαλόνι', 'e.g. Kids pause']))}"></div>
      <div class="two">
        <label class="field">${esc(t(['Ενέργεια', 'Action']))}<select id="scMode"><option value="cut" ${ex?.mode !== 'open' ? 'selected' : ''}>${esc(t(['Κλείσε το ίντερνετ', 'Cut internet']))}</option><option value="open" ${ex?.mode === 'open' ? 'selected' : ''}>${esc(t(['Άνοιξε το ίντερνετ', 'Open internet']))}</option></select></label>
        <label class="field">${esc(t(['Διάρκεια', 'Duration']))}<select id="scDur"><option value="0" ${!ex?.minutes && ex?.untilHour == null ? 'selected' : ''}>${esc(t(['Μόνιμα (χειροκίνητα)', 'Until opened manually']))}</option><option value="30" ${ex?.minutes === 30 ? 'selected' : ''}>30 ${esc(t(['λεπτά', 'minutes']))}</option><option value="60" ${ex?.minutes === 60 ? 'selected' : ''}>1 ${esc(t(['ώρα', 'hour']))}</option><option value="120" ${ex?.minutes === 120 ? 'selected' : ''}>2 ${esc(t(['ώρες', 'hours']))}</option><option value="morning" ${ex?.untilHour != null ? 'selected' : ''}>${esc(t(['Ως τις 07:00', 'Until 07:00']))}</option></select></label>
      </div>
      <div class="two">
        <label class="field">${esc(t(['Εικονίδιο', 'Icon']))}<select id="scIcon">${[['zap', '⚡'], ['moon', '🌙'], ['book', '📚'], ['utensils', '🍽'], ['sun', '☀️'], ['shield', '🛡']].map(([v, e]) => `<option value="${v}" ${(ex?.icon || 'zap') === v ? 'selected' : ''}>${e} ${v}</option>`).join('')}</select></label>
        <label class="field">${esc(t(['Χρώμα', 'Color']))}<select id="scColor">${[['brick', ['Κόκκινο', 'Terracotta']], ['gold', ['Χρυσό', 'Gold']], ['sea', ['Θαλασσί', 'Sea']], ['indigo', ['Νυχτερινό', 'Indigo']], ['mint', ['Πράσινο', 'Mint']]].map(([v, n]) => `<option value="${v}" ${(ex?.color || 'brick') === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>
      </div>
      <div class="field"><label for="scScope">${esc(t(['Σε ποιες συσκευές;', 'Which devices?']))}</label><select id="scScope"><option value="all" ${targetType === 'all' ? 'selected' : ''}>${esc(t(['Όλο το σπίτι (εκτός προστατευμένων)', 'Whole house (except protected)']))}</option><option value="kinds" ${targetType === 'kinds' ? 'selected' : ''}>${esc(t(['Ανά κατηγορία (TV, Κινητά, Παιχνίδια…)', 'By category (TVs, Phones, Games…)']))}</option><option value="rooms" ${targetType === 'rooms' ? 'selected' : ''}>${esc(t(['Ανά δωμάτιο', 'By room']))}</option>${people.length ? `<option value="people" ${targetType === 'people' ? 'selected' : ''}>${esc(t(['Ανά μέλος οικογένειας', 'By family member']))}</option>` : ''}</select></div>
      <div id="scPick"></div>
      <label class="check"><input type="checkbox" id="scTv" ${ex ? (ex.shutTvs ? 'checked' : '') : 'checked'}>${esc(t(['Κλείσε και τις συνδεδεμένες τηλεοράσεις', 'Also switch paired TVs off']))}</label>
      <button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button>
      ${ex && !ex.builtin ? `<button class="btn danger" type="button" id="scDel">${I.trash} ${esc(t(['Διαγραφή κουμπιού', 'Delete button']))}</button>` : ''}
    </form>`);

  const drawPick = () => {
    const sc = $('#scScope').value, el = $('#scPick');
    if (sc === 'all') { el.innerHTML = ''; return; }
    if (sc === 'kinds') {
      const sel = new Set(tg.kinds || []);
      el.innerHTML = `<div class="chk-grid">${['tv', 'box', 'console', 'phone', 'tablet', 'computer', 'speaker', 'thing'].map(k => `<label class="chk-pill"><input type="checkbox" name="pk" value="${k}" ${sel.has(k) ? 'checked' : ''}>${esc(t(KIND[k]))}</label>`).join('')}</div>`;
    } else if (sc === 'rooms') {
      const sel = new Set(tg.rooms || []);
      el.innerHTML = `<div class="chk-grid">${Object.entries(ROOM).map(([k, n]) => `<label class="chk-pill"><input type="checkbox" name="pk" value="${k}" ${sel.has(k) ? 'checked' : ''}>${esc(t(n))}</label>`).join('')}</div>`;
    } else if (sc === 'people') {
      const sel = new Set(tg.people || []);
      el.innerHTML = `<div class="chk-grid">${people.map(p => `<label class="chk-pill"><input type="checkbox" name="pk" value="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div>`;
    }
  };
  $('#scScope').onchange = drawPick; drawPick();
  const syncMode = () => { const op = $('#scMode').value === 'open'; $('#scDur').disabled = op; $('#scTv').disabled = op; };
  $('#scMode').onchange = syncMode; syncMode();

  sheet.querySelector('#scDel')?.addEventListener('click', async () => {
    await wire.act('deleteScene', { id: ex.id }).catch(x => say(wrong(x)));
    shut(); say(t(['Διαγράφηκε.', 'Deleted.']));
  });
  sheet.querySelector('#scForm').onsubmit = async e => {
    e.preventDefault();
    const scope = $('#scScope').value, vals = [...sheet.querySelectorAll('input[name=pk]:checked')].map(i => i.value);
    const target = scope === 'all' ? { all: true } : { [scope]: vals };
    if (scope !== 'all' && !vals.length) return say(t(['Διάλεξε τουλάχιστον ένα.', 'Pick at least one.']));
    const dur = $('#scDur').value;
    const scene = {
      id: ex?.id, builtin: ex?.builtin,
      name: $('#scName').value.trim(),
      icon: $('#scIcon').value, color: $('#scColor').value,
      mode: $('#scMode').value, target,
      minutes: dur === 'morning' ? 0 : Number(dur) || 0,
      untilHour: dur === 'morning' ? 7 : undefined,
      shutTvs: $('#scTv').checked,
    };
    try { await wire.act('saveScene', { scene }); shut(); say(t(['Το κουμπί αποθηκεύτηκε!', 'Button saved!'])); } catch (x) { say(wrong(x)); }
  };
}

/* ---- Schedule Editor Modal ---- */
function scheduleModal(id) {
  openId = null;
  const ex = id ? view.schedules.find(s => s.id === id) : null;
  const tg = ex?.target || { kinds: ['console', 'tablet', 'tv', 'box'] };
  const targetType = tg.all ? 'all' : tg.rooms?.length ? 'rooms' : tg.people?.length ? 'people' : 'kinds';
  const people = view.people || [];
  const days = new Set(ex?.days || [0, 1, 2, 3, 4]);
  show(`<header class="plain"><div><h2>${esc(t(ex ? ['Αλλαγή προγράμματος', 'Edit schedule'] : ['Νέο αυτόματο πρόγραμμα', 'New schedule']))}</h2></div>${xBtn()}</header>
    <form id="schForm" class="sheet" style="padding:0">
      <div class="field"><label for="schName">${esc(t(['Όνομα', 'Name']))}</label><input id="schName" maxlength="40" required value="${esc(ex?.name || '')}" placeholder="${esc(t(['π.χ. Ύπνος παιδιών', 'e.g. Kids bedtime']))}"></div>
      <div class="two">
        <label class="field">${esc(t(['Κλείνει στις', 'Cut at']))}<input id="schStart" type="time" required value="${esc(ex?.start || '22:00')}"></label>
        <label class="field">${esc(t(['Άνοιγμα στις', 'Open at']))}<input id="schEnd" type="time" required value="${esc(ex?.end || '07:00')}"></label>
      </div>
      <div class="field"><span>${esc(t(['Μέρες εβδομάδας', 'Days of week']))}</span><div class="chk-grid">${DAY_ORDER.map(d => `<label class="chk-pill"><input type="checkbox" name="dy" value="${d}" ${days.has(d) ? 'checked' : ''}>${esc(t(DAYS[d]))}</label>`).join('')}</div></div>
      <div class="field"><label for="schScope">${esc(t(['Συσκευές', 'Target devices']))}</label><select id="schScope"><option value="all" ${targetType === 'all' ? 'selected' : ''}>${esc(t(['Όλο το σπίτι (εκτός προστατευμένων)', 'Whole house (except protected)']))}</option><option value="kinds" ${targetType === 'kinds' ? 'selected' : ''}>${esc(t(['Ανά κατηγορία', 'By category']))}</option><option value="rooms" ${targetType === 'rooms' ? 'selected' : ''}>${esc(t(['Ανά δωμάτιο', 'By room']))}</option>${people.length ? `<option value="people" ${targetType === 'people' ? 'selected' : ''}>${esc(t(['Ανά μέλος οικογένειας', 'By family member']))}</option>` : ''}</select></div>
      <div id="schPick"></div>
      <label class="check"><input type="checkbox" id="schTv" ${ex ? (ex.shutTvs ? 'checked' : '') : 'checked'}>${esc(t(['Κλείσε και τις τηλεοράσεις', 'Also switch TVs off']))}</label>
      <button class="btn">${esc(t(['Αποθήκευση προγράμματος', 'Save schedule']))}</button>
    </form>`);

  const drawPick = () => {
    const sc = $('#schScope').value, el = $('#schPick');
    if (sc === 'all') { el.innerHTML = ''; return; }
    if (sc === 'kinds') {
      const sel = new Set(tg.kinds || []);
      el.innerHTML = `<div class="chk-grid">${['tv', 'box', 'console', 'phone', 'tablet', 'computer'].map(k => `<label class="chk-pill"><input type="checkbox" name="spk" value="${k}" ${sel.has(k) ? 'checked' : ''}>${esc(t(KIND[k]))}</label>`).join('')}</div>`;
    } else if (sc === 'rooms') {
      const sel = new Set(tg.rooms || []);
      el.innerHTML = `<div class="chk-grid">${Object.entries(ROOM).map(([k, n]) => `<label class="chk-pill"><input type="checkbox" name="spk" value="${k}" ${sel.has(k) ? 'checked' : ''}>${esc(t(n))}</label>`).join('')}</div>`;
    } else if (sc === 'people') {
      const sel = new Set(tg.people || []);
      el.innerHTML = `<div class="chk-grid">${people.map(p => `<label class="chk-pill"><input type="checkbox" name="spk" value="${esc(p.id)}" ${sel.has(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div>`;
    }
  };
  $('#schScope').onchange = drawPick; drawPick();

  sheet.querySelector('#schForm').onsubmit = async e => {
    e.preventDefault();
    const selDays = [...sheet.querySelectorAll('input[name=dy]:checked')].map(i => +i.value);
    const scope = $('#schScope').value, vals = [...sheet.querySelectorAll('input[name=spk]:checked')].map(i => i.value);
    if (!selDays.length) return say(t(['Διάλεξε τουλάχιστον μία μέρα.', 'Pick at least one day.']));
    if (scope !== 'all' && !vals.length) return say(t(['Διάλεξε τουλάχιστον μία ομάδα.', 'Pick at least one target.']));
    const schedule = {
      id: ex?.id, name: $('#schName').value.trim(), enabled: ex ? ex.enabled : true,
      days: selDays, start: $('#schStart').value, end: $('#schEnd').value,
      target: scope === 'all' ? { all: true } : { [scope]: vals },
      shutTvs: $('#schTv').checked,
    };
    try { await wire.act('saveSchedule', { schedule }); shut(); say(t(['Το πρόγραμμα ενεργοποιήθηκε!', 'Schedule saved!'])); } catch (x) { say(wrong(x)); }
  };
}

/* ---- People Manager & Editor Modal ---- */
function personModal(id) {
  openId = null;
  const ex = id ? view.people.find(p => p.id === id) : null;
  const devs = view.devices.filter(d => usable(d) && !d.twin && (lives(d) || ex && d.owner === ex.id)).sort((a, b) => (ex && b.owner === ex.id) - (ex && a.owner === ex.id) || !!a.owner - !!b.owner);
  const mineColor = ex?.color || (COLORS.find(([c]) => !view.people.some(p => p.color === c)) || COLORS[0])[0];
  show(`<header class="plain"><div><h2>${esc(t(ex ? ['Επεξεργασία μέλους', 'Edit family member'] : ['Νέο μέλος οικογένειας', 'New family member']))}</h2></div>${xBtn()}</header>
    <form id="pForm" class="sheet" style="padding:0">
      <div class="two">
        <div class="field"><label for="pName">${esc(t(['Όνομα', 'Name']))}</label><input id="pName" maxlength="30" required value="${esc(ex?.name || '')}" placeholder="${esc(t(['π.χ. Νίκος', 'e.g. Nick']))}"></div>
        <fieldset class="field dots"><legend>${esc(t(['Χρώμα', 'Color']))}</legend><div>${COLORS.map(([v, n]) => `<label class="p-${v}"><input type="radio" name="pcol" value="${v}" ${mineColor === v ? 'checked' : ''} aria-label="${esc(t(n))}"><i></i></label>`).join('')}</div></fieldset>
      </div>
      <label class="check"><input type="checkbox" id="pKid" ${ex?.kid ? 'checked' : ''}>${esc(t(['Είναι παιδί (χρόνος τη μέρα, δική του σελίδα)', 'A child (daily time, a page of their own)']))}</label>
      <div class="field"><span>${esc(t(['Συσκευές που ανήκουν σε αυτό το μέλος', 'Devices belonging to this person']))}</span><div class="chk-grid">${devs.map(d => `<label class="chk-pill"><input type="checkbox" name="pd" value="${esc(d.id)}" ${ex && d.owner === ex.id ? 'checked' : ''}>${esc(t(d.name))}</label>`).join('')}</div></div>
      <button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button>
      ${ex ? `<button class="btn danger" type="button" id="pDel">${I.trash} ${esc(t(['Διαγραφή μέλους', 'Delete member']))}</button>` : ''}
    </form>`);
  sheet.querySelector('#pDel')?.addEventListener('click', async () => {
    await wire.act('deletePerson', { id: ex.id }).catch(x => say(wrong(x)));
    shut(); say(t(['Διαγράφηκε.', 'Deleted.']));
  });
  sheet.querySelector('#pForm').onsubmit = async e => {
    e.preventDefault();
    const deviceIds = [...sheet.querySelectorAll('input[name=pd]:checked')].map(i => i.value);
    const person = { id: ex?.id, name: $('#pName').value.trim(), color: sheet.querySelector('input[name=pcol]:checked')?.value || 'gold', kid: $('#pKid').checked, deviceIds };
    try { const r = await wire.act('savePerson', { person }); for (let i = 0; i < 20 && !personOf(r.id); i++) await new Promise(z => setTimeout(z, 50)); if (person.kid && personOf(r.id)) fam.person(r.id); else shut(); say(t(['Αποθηκεύτηκε!', 'Saved!'])); } catch (x) { say(wrong(x)); }
  };
}

function peopleManager() {
  openId = null;
  const people = view.people || [];
  show(`<header class="plain"><div><h2>${esc(t(['Μέλη οικογένειας', 'Family profiles']))}</h2><p>${esc(t(['Ομαδοποίησε συσκευές ανά άτομο για να τις κλείνεις με ένα πάτημα.', 'Group devices by person for 1-tap control.']))}</p></div>${xBtn()}</header>
    ${people.length ? people.map(p => {
      const cnt = view.devices.filter(d => d.owner === p.id).length;
      return `<div class="line"><div style="display:flex;align-items:center;gap:10px"><span class="p-av p-${esc(p.color || 'gold')}">${esc(p.name.slice(0, 1).toUpperCase())}</span><div><b>${esc(p.name)}</b><span>${esc(t([`${cnt} συσκευές`, `${cnt} devices`]))}</span></div></div><button class="mini-btn" type="button" data-person-edit="${esc(p.id)}">${I.edit} ${esc(t(['Αλλαγή', 'Edit']))}</button></div>`;
    }).join('') : `<p class="small">${esc(t(['Δεν έχεις προσθέσει μέλη ακόμα.', 'No family profiles yet.']))}</p>`}
    <button class="btn" type="button" data-person-new>${I.plus} ${esc(t(['Προσθήκη μέλους', 'Add person']))}</button>`);
}

/* ---- Router & Mesh IP Config Modal ---- */
function routerIpModal() {
  openId = null;
  show(`<header class="plain"><div><h2>${esc(t(['Διευθύνσεις Router & Deco Mesh', 'Router & Deco Mesh IP addresses']))}</h2><p>${esc(t(['Άφησέ τα κενά για αυτόματο εντοπισμό.', 'Leave empty for automatic discovery.']))}</p></div>${xBtn()}</header>
    <form id="ripForm" class="sheet" style="padding:0">
      <div class="field"><label for="ripIn">${esc(t(['Κεντρικό Router IP (π.χ. Speedport)', 'Main Router IP (e.g. Speedport)']))}</label><input id="ripIn" value="${esc(view.prefs?.manualRouter || '')}" placeholder="192.168.1.1"></div>
      <div class="field"><label for="mipIn">${esc(t(['Δεύτερο / Mesh Router IP (π.χ. TP-Link Deco)', 'Secondary / Mesh Router IP (e.g. TP-Link Deco)']))}</label><input id="mipIn" value="${esc(view.prefs?.manualMesh || '')}" placeholder="192.168.68.1"></div>
      <button class="btn">${esc(t(['Αποθήκευση & Σύνδεση', 'Save & Connect']))}</button>
    </form>`);
  sheet.querySelector('#ripForm').onsubmit = async e => {
    e.preventDefault();
    try { await wire.act('prefs', { manualRouter: $('#ripIn').value.trim(), manualMesh: $('#mipIn').value.trim() }); shut(); say(t(['Έλεγχος routers…', 'Probing routers…'])); } catch (x) { say(wrong(x)); }
  };
}

/* ---- TV pairing ---- */
async function pair(id) {
  const d = view.devices.find(x => x.id === id); if (!d) return;
  const head = `<header class="plain"><div><h2>${esc(t(d.name))}</h2><p>${esc(t(['Σύνδεση, μία φορά μόνο', 'Connecting, just once']))}</p></div>${xBtn()}</header>`;
  openId = null;
  show(head + `<p>${esc(t(['Ζητάω από την τηλεόραση να δείξει έναν κωδικό…', 'Asking the TV to show a code…']))}</p>`);
  sheet.__pair = id;
  let r;
  try { r = await wire.act('pairStart', { id }); } catch (e) {
    sheet.__pair = null;
    show(head + `<p class="err">${esc(wrong(e))}</p><p>${esc(t(['Άναψε την τηλεόραση και δοκίμασε ξανά.', 'Switch the TV on and try again.']))}</p><button class="btn" type="button" id="again">${esc(t(['Δοκίμασε ξανά', 'Try again']))}</button>`);
    sheet.querySelector('#again').onclick = () => pair(id); return;
  }
  if (!sheet.open) { wire.act('pairStop', { id }).catch(() => {}); return; }
  show(head + `<form class="sheet" style="padding:0"><div class="field"><label for="code">${esc(t([`Γράψε τα ${r.length} ψηφία που βλέπεις στην τηλεόραση`, `Type the ${r.length} characters on the TV screen`]))}</label><input class="code" id="code" maxlength="${r.length}" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="${r.length === 4 ? 'numeric' : 'text'}" required></div><p class="err" id="codeErr" role="alert"></p><button class="btn">${esc(t(['Εντάξει', 'OK']))}</button><button class="btn quiet" type="button" id="again">${esc(t(['Δείξε νέο κωδικό', 'Show code again']))}</button></form>`);
  sheet.__pair = id; const c = sheet.querySelector('#code'); c.focus();
  sheet.querySelector('#again').onclick = () => pair(id);
  sheet.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('.btn'); b.disabled = true;
    try { await wire.act('pairCode', { id, code: c.value }); sheet.__pair = null; shut(); say(t([`Έτοιμο! ${t(d.name)} κλείνει πλέον από εδώ.`, `Done! ${t(d.name)} can now be controlled here.`])); }
    catch (x) { const er = sheet.querySelector('#codeErr'); if (er) er.textContent = wrong(x); c.select(); b.disabled = false; }
  };
}

/* ---- Phone Remote QR ---- */
async function phone() {
  const p = view.phone || {};
  const head = `<header class="plain"><div><h2>${esc(t(['Άνοιξέ το στο κινητό', 'Open on your phone']))}</h2></div>${xBtn()}</header>`;
  openId = null;
  if (!p.on || !p.link) {
    show(head + `<p>${esc(t(['Χειρίσου όλο το σπίτι από το κινητό σου όσο είσαι στο Wi-Fi του σπιτιού. Μπαίνει μόνο όποιος σκανάρει το μυστικό QR.', 'Control the whole house from your phone on home Wi-Fi. Only phones with your secret QR can connect.']))}</p><p class="err" role="alert"></p><button class="btn" type="button" id="go">${esc(t(['Επίτρεψέ το', 'Enable phone remote']))}</button>`);
    sheet.querySelector('#go').onclick = async () => {
      try { const r = await wire.act('phone', { on: true }); view.phone = { on: true, link: r.link }; phone(); }
      catch (e) { sheet.querySelector('.err').textContent = wrong(e); }
    };
    return;
  }
  const { qrcode } = await import('./qrcode.mjs'), c = qrcode(0, 'M'); c.addData(p.link); c.make();
  show(head + `<p>${esc(t(['Σκάναρέ το με την κάμερα του κινητού σου:', 'Scan with your phone camera:']))}</p><div class="qr">${c.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="ltr">${esc(p.link)}</p><div class="box"><b>${esc(t(['Και όταν λείπεις από το σπίτι', 'Also when you are away']))}</b>${view.far?.link ? `<span>${esc(t(['Το Tailscale είναι ενεργό. Σκάναρε αυτόν τον κωδικό και δουλεύει από παντού.', 'Tailscale is on. Scan this code and it works from anywhere.']))}</span><button class="btn quiet" type="button" id="far">${esc(t(['Δείξε τον κωδικό για έξω', 'Show the code for away']))}</button>` : `<span>${esc(t(['Βάλε το δωρεάν Tailscale και στους δύο, με τον ίδιο λογαριασμό: στον υπολογιστή και στο κινητό. Ο κωδικός για έξω θα εμφανιστεί εδώ μόνος του. Τίποτα δεν ανοίγει προς το ίντερνετ.', 'Install the free Tailscale on both, with the same account: this computer and your phone. The code for away will appear here by itself. Nothing is opened to the internet.']))}</span><a class="mini-btn" style="justify-self:start" href="https://tailscale.com/download" target="_blank" rel="noreferrer">${I.download} tailscale.com</a>`}</div><button class="btn quiet" type="button" id="fresh">${esc(t(['Νέος κωδικός (αποσύνδεση παλιών κινητών)', 'New code (sign old phones out)']))}</button><button class="btn danger" type="button" id="stop">${esc(t(['Κλείσε το για κινητά', 'Disable for phones']))}</button>`);
  const fb = sheet.querySelector('#far'); if (fb) fb.onclick = () => { const f = qrcode(0, 'M'); f.addData(view.far.link); f.make(); show(`<header class="plain"><div><h2>${esc(t(['Από παντού', 'From anywhere']))}</h2><p>${esc(t(['Με το Tailscale ανοιχτό στο κινητό.', 'With Tailscale on on the phone.']))}</p></div>${xBtn()}</header><div class="qr">${f.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="ltr">${esc(view.far.link)}</p>`); };
  sheet.querySelector('#fresh').onclick = async () => { const r = await wire.act('phone', { on: true, fresh: true }).catch(() => null); if (r) { view.phone.link = r.link; phone(); } };
  sheet.querySelector('#stop').onclick = async () => { await wire.act('phone', { on: false }).catch(() => {}); view.phone = { on: false }; shut(); };
}

/* ---- Messages to the phone, only if the owner wants them ---- */
async function pushModal() {
  const p = view.push || {}, head = `<header class="plain"><div><h2>${esc(t(['Μηνύματα στο κινητό', 'Messages on your phone']))}</h2><p>${esc(t(['Όπου κι αν είσαι.', 'Wherever you are.']))}</p></div>${xBtn()}</header>`; openId = null;
  if (!p.on) {
    show(head + `<p>${esc(t(['Μαθαίνεις αμέσως όταν ένα παιδί ζητάει χρόνο, μπαίνει νέα συσκευή, σβήνει ένα Deco ή πέφτει το ίντερνετ.', 'Know at once when a child asks for time, a new device joins, a Deco goes off or the internet goes down.']))}</p><div class="box"><b>${esc(t(['Τι φεύγει από το σπίτι', 'What leaves your home']))}</b><span>${esc(t(['Μόνο μια γενική πρόταση, όπως «Ένα παιδί ζητάει λίγο χρόνο ακόμα». Ποτέ ονόματα ή συσκευές. Περνάει από τη δωρεάν υπηρεσία ntfy.sh, σε ένα μυστικό κανάλι μόνο για εσένα.', 'Only a general sentence, such as “A child asks for a little more time”. Never names or devices. It goes through the free service ntfy.sh, on a secret channel just for you.']))}</span></div><button class="btn" type="button" id="pOn">${esc(t(['Εντάξει, βάλ’ τα', 'All right, turn on']))}</button>`);
    $('#pOn').onclick = async () => { try { view.push = await wire.act('push', { on: true }); pushModal(); } catch (e) { say(wrong(e)); } }; return;
  }
  const { qrcode } = await import('./qrcode.mjs'), c = qrcode(0, 'M'); c.addData(p.page); c.make();
  show(head + `<ol class="steps"><li>${esc(t(['Βάλε στο κινητό την εφαρμογή ntfy (App Store ή Google Play).', 'Install the ntfy app on your phone (App Store or Google Play).']))}</li><li>${esc(t(['Πάτα + και γράψε το κανάλι, ή σκάναρε:', 'Press + and type the channel, or scan:']))}</li></ol><div class="qr">${c.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div><p class="ltr">${esc(p.topic)}</p><button class="btn" type="button" id="pTry">${esc(t(['Στείλε μια δοκιμή', 'Send a test']))}</button><button class="btn quiet" type="button" id="pOff">${esc(t(['Σταμάτα τα', 'Turn off']))}</button>`);
  $('#pTry').onclick = () => wire.act('pushTest').then(() => say(t(['Στάλθηκε. Κοίτα το κινητό σου.', 'Sent. Look at your phone.']))).catch(e => say(wrong(e)));
  $('#pOff').onclick = async () => { await wire.act('push', { on: false }).catch(() => {}); view.push = { on: false }; shut(); say(t(['Σταμάτησαν.', 'Turned off.'])); };
}

/* ---- Backup Export / Import ---- */
async function exportBackup() {
  try {
    const data = await wire.act('exportBackup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `diakoptis-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
    say(t(['Αποθηκεύτηκε αντίγραφο ρυθμίσεων (χωρίς κωδικούς).', 'Backup downloaded (no passwords included).']));
  } catch (e) { say(wrong(e)); }
}
function importBackup() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      await wire.act('importBackup', { data });
      say(t(['Οι ρυθμίσεις επαναφέρθηκαν!', 'Settings restored!']));
    } catch (e) { say(wrong(e)); }
  };
  inp.click();
}

/* ---- Global event delegation ---- */
document.addEventListener('click', async e => {
  // Close house popover if clicking outside it and outside house devices/rooms
  if (!pop.hidden && !e.target.closest('#pop') && !e.target.closest('#house [data-id]') && !e.target.closest('#house [data-room-btn]')) {
    closePop();
  }

  // Scene card click (unless edit button clicked)
  const scEdit = e.target.closest('[data-scene-edit]');
  if (scEdit) { e.stopPropagation(); return sceneModal(scEdit.dataset.sceneEdit); }
  const scBtn = e.target.closest('[data-scene]');
  if (scBtn) return runScene(scBtn.dataset.scene);

  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const s = b.dataset;

  if (fam.click(s) || guide.click(s)) return;
  if ('pcnotes' in s) return wire.act('prefs', { pcNotes: view.prefs?.pcNotes === false }).catch(x => say(wrong(x)));
  if ('unlock' in s) { shut(); closePop(); return gate(); }
  if ('autostart' in s) { const on = !view.autostart; try { view.autostart = await wire.act('autostart', { on }); paint(); say(t(on ? ['Θα ξεκινάει μόνο του με τα Windows.', 'It will start with Windows.'] : ['Δεν θα ξεκινάει πια μόνο του.', 'It will no longer start by itself.'])); } catch (x) { say(wrong(x)); } return; }
  if ('popX' in s) return closePop();
  if (s.popNet) { const d = view.devices.find(x => x.id === s.popNet); closePop(); return put([s.popNet], !isOn(d), { force: true }); }
  if (s.popHour) { closePop(); return put([s.popHour], false, { minutes: 60, force: true }); }
  if (s.popExt) { closePop(); await wire.act('extendTimer', { ids: [s.popExt], minutes: 30 }).catch(x => say(wrong(x))); return say('+30' + (L ? 'm' : 'λ')); }
  if (s.roomFocus) { closePop(); activeTab = 'devices'; by = 'room'; filterStatus = 'all'; searchTerm = ''; paint(); document.querySelector(`[data-h="${s.roomFocus}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }

  if (s.net) return put([s.net], !isOn(view.devices.find(d => d.id === s.net)), { force: true });
  if (s.pw) { const d = view.devices.find(x => x.id === s.pw); return power(s.pw, d.blocked || d.power.state !== 'on'); }
  if (s.card) { closePop(); return card(s.card); }
  if (s.prot) {
    const d = view.devices.find(x => x.id === s.prot);
    await wire.act('edit', { id: s.prot, protected: !d.protected }).catch(x => say(wrong(x)));
    return say(t(!d.protected ? ['Προστατευμένη: δεν κλείνει μαζί με τις άλλες.', 'Protected: skipped by bulk switches.'] : ['Αφαιρέθηκε η προστασία.', 'Protection removed.']));
  }
  if (s.wake) { await wire.act('wake', { id: s.wake }).catch(x => say(wrong(x))); return say(t(['Στάλθηκε σήμα αφύπνισης!', 'Wake signal sent!'])); }
  if (s.forgetDev) {
    try { await wire.act('forgetDevice', { id: s.forgetDev }); shut(); say(t(['Αφαιρέθηκε από τη λίστα.', 'Removed from list.'])); } catch (x) { say(wrong(x)); }
    return;
  }
  if (s.ack) { await wire.act('ackNew', { id: s.ack }).catch(() => {}); return say(t(['Ορίστηκε ως έμπιστη.', 'Marked as trusted.'])); }
  if (s.ackAllow) { await wire.act('ackNew', { id: s.ackAllow, allow: true }).catch(x => say(wrong(x))); return say(t(['Επιτράπηκε και άνοιξε το ίντερνετ.', 'Allowed and unblocked.'])); }
  if (s.newCut) { await wire.act('ackNew', { id: s.newCut }).catch(() => {}); return put([s.newCut], false, { force: true }); }
  if ('guard' in s) {
    const next = !view.prefs?.guardNewDevices;
    await wire.act('prefs', { guardNewDevices: next }).catch(x => say(wrong(x)));
    return say(t(next ? ['Οι άγνωστες συσκευές μένουν πλέον έξω.', 'Unknown devices now stay out.'] : ['Οι άγνωστες συσκευές μπαίνουν ελεύθερα.', 'Unknown devices may join freely.']));
  }
  if ('away' in s) return $('#away')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (s.join) {
    b.disabled = true; b.textContent = t(['Συνδέομαι…', 'Connecting…']);
    try { await wire.act('joinWifi', { name: s.join }); say(t(['Έγινε. Σε λίγα δευτερόλεπτα θα δεις όλες τις συσκευές.', 'Done. You will see every device in a few seconds.'])); } catch (x) { say(wrong(x)); b.disabled = false; b.textContent = t(['Δοκίμασε ξανά', 'Try again']); }
    return;
  }
  if (s.meshGw !== undefined) {
    const on = s.meshGw === '1';
    try { await wire.act('cutMeshGateway', { on, minutes: 0 }); say(t(on ? ['Άνοιξε όλο το Deco Wi-Fi!', 'Restored entire Deco Wi-Fi!'] : ['Έκλεισε όλο το Deco Wi-Fi!', 'Cut entire Deco Wi-Fi!'])); } catch (x) { say(wrong(x)); }
    return;
  }
  if (s.meshGwM) {
    const m = Number(s.meshGwM) || 60;
    try { await wire.act('cutMeshGateway', { on: false, minutes: m }); say(t([`Το Deco Wi-Fi έκλεισε ως τις ${clock(Date.now() + m * 60000)}`, `Deco Wi-Fi paused until ${clock(Date.now() + m * 60000)}`])); } catch (x) { say(wrong(x)); }
    return;
  }
  if (s.openNow) return put([s.openNow], true, { force: true });
  if (s.ext) {
    const add = Number(s.add);
    await wire.act('extendTimer', { ids: [s.ext], minutes: add }).catch(x => say(wrong(x)));
    return say(add ? `+${add}${L ? 'm' : 'λ'}` : t(['Ο χρονοδιακόπτης αφαιρέθηκε.', 'Timer cleared.']));
  }

  if ('all' in s) {
    const c = view.devices.filter(d => usable(d) && lives(d));
    const on = !c.filter(d => !d.protected && d.online).some(isOn) && c.some(d => d.blocked);
    return put(c.map(d => d.id).filter(i => i !== view.mine || on), on, { shut: true });
  }
  if (s.allM) {
    const mins = s.allM === 'morning' ? minutesTo(7) : Number(s.allM);
    const c = view.devices.filter(d => usable(d) && !d.protected && lives(d) && d.id !== view.mine);
    return put(c.map(d => d.id), false, { minutes: mins, shut: true });
  }
  if (s.group) {
    const g = paint.groups.find(x => x.id === s.group), on = !g.l.some(isOn);
    return put(g.l.map(d => d.id).filter(i => i !== view.mine || on), on, { shut: true });
  }
  if (s.roomcut) {
    closePop();
    const l = roomState(s.roomcut).can, on = !l.some(isOn);
    return put(l.map(d => d.id).filter(i => i !== view.mine || on), on);
  }
  if (s.personToggle || s.pcut) {
    const pid = s.personToggle || s.pcut;
    const l = view.devices.filter(d => usable(d) && !d.protected && d.owner === pid && lives(d));
    if (!l.length) return personModal(pid);
    const on = !l.some(isOn);
    return put(l.map(d => d.id).filter(i => i !== view.mine || on), on, { shut: true });
  }
  if (s.cut) {
    const m = s.m === 'morning' ? minutesTo(7) : +s.m;
    if (await put([s.cut], false, { minutes: m, quiet: true, force: true })) {
      say(t([`Ανοίγει μόνη της στις ${clock(Date.now() + m * 60000)}`, `Opens automatically at ${clock(Date.now() + m * 60000)}`]));
    }
    return;
  }
  if (s.quick) {
    const [n, k] = QUICK[s.quick], f = b.closest('form'), i = f.querySelector('#eName'), o = f.querySelector('#eKind');
    i.value = t(n); if (o) o.value = k; else f.dataset.kind = k; i.focus(); return;
  }

  if (s.tab) { activeTab = s.tab; store.set('tab', activeTab); paint(); if ('jump' in s) $('#nav').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (s.filt) { filterStatus = s.filt; return paint(); }
  if (s.by) { by = s.by; store.set('by', by); return paint(); }
  if ('sceneNew' in s) return sceneModal(null);
  if ('personNew' in s) return personModal(null);
  if (s.personEdit) return personModal(s.personEdit);
  if ('personManage' in s) return peopleManager();
  if ('schedNew' in s) return scheduleModal(null);
  if (s.schedEdit) return scheduleModal(s.schedEdit);
  if (s.schedTog) {
    const sc = view.schedules.find(x => x.id === s.schedTog);
    await wire.act('toggleSchedule', { id: s.schedTog, enabled: !sc?.enabled }).catch(x => say(wrong(x)));
    return;
  }
  if (s.schedDel) {
    await wire.act('deleteSchedule', { id: s.schedDel }).catch(x => say(wrong(x)));
    return say(t(['Το πρόγραμμα διαγράφηκε.', 'Schedule deleted.']));
  }
  if (s.schedTpl) {
    const tp = paintWorkspace.templates?.find(x => x.id === s.schedTpl);
    if (tp) {
      await wire.act('saveSchedule', { schedule: { name: tp.name, enabled: true, days: tp.days, start: tp.start, end: tp.end, target: tp.target, shutTvs: tp.shutTvs } }).catch(x => say(wrong(x)));
      say(t([`Προστέθηκε: ${tp.name}`, `Added: ${tp.name}`]));
    }
    return;
  }

  if (s.do === 'find') return find();
  if (s.do === 'look') { wire.act('look').catch(() => {}); return say(t(T.look)); }
  if (s.do === 'health') { say(t(['Έλεγχος σύνδεσης…', 'Checking connection…']), 2500); wire.act('health').then(() => say(t(['Ο έλεγχος ολοκληρώθηκε.', 'Health check complete.']))).catch(x => say(wrong(x))); return; }
  if (s.do === 'forget') return wire.act('forget', { target: 'primary' }).catch(x => say(wrong(x)));
  if (s.do === 'forget-mesh') return wire.act('forget', { target: 'mesh' }).catch(x => say(wrong(x)));
  if (s.do === 'phone') return phone();
  if (s.do === 'push') return pushModal();
  if (s.do === 'router-ip') return routerIpModal();
  if (s.do === 'export') return exportBackup();
  if (s.do === 'import') return importBackup();
});

// Keyboard accessibility for scene divs & shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !pop.hidden) { closePop(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target?.matches?.('[data-scene]')) {
    e.preventDefault(); runScene(e.target.dataset.scene); return;
  }
  if (e.key === '/' && !sheet.open && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    if (activeTab !== 'devices') { activeTab = 'devices'; paint(); }
    $('#searchIn')?.focus();
  }
});

$('#routerPill').onclick = () => { activeTab = 'router'; store.set('tab', 'router'); paint(); $('#nav').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
$('#themeBtn').onclick = () => {
  themeMode = themeMode === 'auto' ? 'day' : themeMode === 'day' ? 'night' : 'auto';
  store.set('theme', themeMode);
  sky();
  wire?.act('prefs', { theme: themeMode }).catch(() => {});
};
$('#langBtn').onclick = () => {
  L = 1 - L; store.set('lang', L ? 'en' : 'el'); wire?.act('prefs', { lang: L ? 'en' : 'el' }).catch(() => {});
  $('#toast').hidden = true; $('#notice').__t = null;
  if ($('#list')) $('#list').__k = null;
  house.shown = ''; // Refresh room labels cleanly
  paint();
};
$('#phoneBtn').onclick = phone;

// Live countdown ticker for active timers strip (ticks every second without full re-render!)
setInterval(() => {
  for (const el of document.querySelectorAll('[data-cd]')) {
    const until = Number(el.dataset.cd);
    if (until) el.textContent = `${clock(until)} · ${remText(until)}`;
  }
}, 1000);

/* ---- wire up live SSE or Demo ---- */
const got = v => {
  // The program was updated underneath an open page: take the new page too.
  if (v.version && got.version && v.version !== got.version) return location.reload();
  got.version = v.version; down = null; view = v;
  if (v.prefs?.theme && !store.get('theme')) { themeMode = v.prefs.theme; sky(); }
  for (const d of v.devices) {
    if (d.kind === 'console' && !/nintendo|switch/i.test(d.name.join() + d.maker)) d.art = 'gamepad';
    const h = past.get(d.id) || past.set(d.id, []).get(d.id);
    if (!h.at || v.at - h.at > 1500) { h.at = v.at; h.push(d.down + d.up); if (h.length > 60) h.shift(); }
  }
  paint();
  hunting();
};

let wire;
if (DEMO) {
  const { Demo } = await import('./demo.js');
  wire = new Demo(got);
} else {
  wire = new Link(got, why => {
    down = why;
    if (!view) view = { router: { ready: false, name: '' }, devices: [], people: [], scenes: [], schedules: [], log: [], down: 0, up: 0, local: !why || why !== 'key' };
    paint();
  });
}
