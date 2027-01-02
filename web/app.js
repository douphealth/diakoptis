// Διακόπτης: the whole house on one screen.
import { art } from './draw.js';
import { House } from './house.js';
import { makeTraffic, available, mbps } from './traffic.js';
import { makePlanner } from './planner.js';
import { Link } from './link.js';
import { Remote, forgetHome } from './remote.js';
import { welcome } from './join.js';
import { makeFamily, COLORS } from './family.js';
import { makeGuide } from './guide.js';
import { makeOrder } from './order.js';
import { makeSettings } from './settings.js';
import { makePhones } from './phones.js';
import { APP, hasUnsavedWork } from './install.js';
import { LOOKS } from './rooms.js';
import { comes, groupResume, LINE, why } from './next.js';
import { flat } from './say.js';
import { makeOf, nearly, SUPPORTED, REPO } from './makes.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: k => { try { return localStorage.getItem('diakoptis.' + k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem('diakoptis.' + k, v); } catch {} },
};
const q = new URLSearchParams(location.search), DEMO = q.has('demo') || document.documentElement.hasAttribute('data-demo');

const qLang = q.get('lang');
let L = qLang === 'en' ? 1 : qLang === 'el' ? 0
  : store.get('lang') === 'en' ? 1 : store.get('lang') === 'el' ? 0
  : (!/^el/i.test(navigator.language || 'el') && DEMO) ? 1 : 0;
if (qLang === 'el' || qLang === 'en') store.set('lang', qLang);
let themeMode = store.get('theme') || 'auto'; // 'auto' | 'day' | 'night'
let activeTab = 'home'; // 'home' | 'devices' | 'schedules' | 'router' (the settings)
let by = store.get('by') || 'room'; // 'room' | 'people' | 'use'
let filterStatus = 'all'; // 'all' | 'on' | 'cut'
let searchTerm = '';
let view = null, down = null, openId = null, popTarget = null;
const busy = new Map(), powering = new Set();
let totals = false, expandedMap = false, showTimers = false;

const t = p => Array.isArray(p) ? p[L] : p;
const n1 = (x, d = 1) => x.toLocaleString(L ? 'en-GB' : 'el-GR', { maximumFractionDigits: d });

/* ---- crisp inline SVG icons ---- */
const I = {
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L19.5 10.500l-5.6 1.900L12 18l-1.900-5.600L4.500 10.500l5.600-1.900z"/><path d="M19 16v4M17 18h4"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.500 11 12 4l8.500 7"/><path d="M6 9.500V20h12V9.500M10 20v-5.500h4V20"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 15 7-7 7 7"/></svg>',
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
  tabRouter: ['Ρυθμίσεις', 'Settings'],
  tabHome: ['Σπίτι', 'Home'],
};

// The rooms of this home, in the order the owner gave them. Filled from what the program says.
const ROOM = { ...LOOKS };
const roomIds = () => Object.keys(ROOM);
const takeRooms = l => { if (!l?.length) return; for (const k of Object.keys(ROOM)) delete ROOM[k]; for (const r of l) ROOM[r.id] = r.name; };
const KIND = {
  tv: ['Τηλεόραση', 'TV'], box: ['TV Box', 'TV box'], console: ['Παιχνιδομηχανή', 'Game console'],
  phone: ['Κινητό', 'Phone'], tablet: ['Τάμπλετ', 'Tablet'], computer: ['Υπολογιστής', 'Computer'],
  printer: ['Εκτυπωτής', 'Printer'], speaker: ['Ηχείο', 'Speaker'], camera: ['Κάμερα', 'Camera'],
  watch: ['Ρολόι', 'Watch'], thing: ['Έξυπνη συσκευή', 'Smart device'], router: ['Router', 'Router'],
  unknown: ['Κάτι άλλο', 'Something else'],
};

const WRONG = {
  password: ['Λάθος κωδικός, λέει το router.', 'Wrong password, says the router.'],
  locked: ['Πολλές λάθος προσπάθειες. Το router κλείδωσε για λίγο, δοκίμασε αργότερα.', 'Too many wrong tries. The router is locked for a while, try later.'],
  busy: ['Κάποιος άλλος έχει ανοιχτή τη σελίδα του router. Κλείσε την και δοκίμασε ξανά.', 'Someone else has the router’s page open. Close it and try again.'],
  router: ['Το router απάντησε κάτι που δεν περίμενα. Ο κωδικός σου δεν ελέγχθηκε.', 'The router answered something unexpected. Your password was not checked.'],
  session: ['Το router έκλεισε τη σύνδεση. Δοκίμασε ξανά.', 'The router closed the connection. Try again.'],
  newpassword: ['Το router θέλει πρώτα να ορίσεις δικό σου κωδικό. Άνοιξε τη σελίδα του, βάλε καινούριο και έλα πάλι εδώ.', 'The router first wants you to set a password of your own. Open its page, set a new one and come back.'],
  rules: ['Το κεντρικό router έχει ήδη δικούς του κανόνες για συσκευές. Δεν τους άλλαξα, για να μην κλείσει κάτι κατά λάθος.', 'The main router already has rules of its own for devices. I left them alone, so nothing gets cut by accident.'],
  already: ['Είναι ήδη κλειστό.', 'Already closed.'],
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
  rights: ['Αυτός ο χρήστης του router δεν έχει δικαίωμα για αλλαγές. Χρειάζεται διαχειριστής.', 'This user of the router is not allowed to change things. It needs an administrator.'],
  mfa: ['Αυτός ο λογαριασμός ζητάει και κωδικό μιας χρήσης. Φτιάξε στο router έναν τοπικό διαχειριστή και γράψε εκείνον.', 'This account also asks for a one-time code. Make a local admin on the router and use that one.'],
  full: ['Η λίστα του router για κλειστές συσκευές είναι γεμάτη. Άνοιξε κάποια και δοκίμασε ξανά.', 'The router’s list of closed devices is full. Open one and try again.'],
  offline: ['Δεν μπόρεσα να μπω στη σελίδα του προγράμματος. Έλεγξε το ίντερνετ.', 'I could not reach the program’s page. Check the internet.'],
  update: ['Η νέα έκδοση δεν κατέβηκε σωστά, οπότε δεν άλλαξα τίποτα. Δοκίμασε ξανά αργότερα.', 'The new version did not arrive properly, so I changed nothing. Try again later.'],
  newest: ['Έχεις ήδη την πιο καινούρια.', 'You already have the newest.'],
  busy2: ['Μπαίνει ήδη.', 'Already installing.'],
  act: ['Το πρόγραμμα στον υπολογιστή είναι παλιότερο. Βάλε τη νέα έκδοση από τις Ρυθμίσεις του.', 'The program on the computer is older. Install the new version from its Settings.'],
  phones: ['Υπάρχουν ήδη 20 κινητά. Βγάλε πρώτα κάποιο.', 'There are already 20 phones. Remove one first.'],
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
  return L ? `${h}h${rm ? ` ${rm}m` : ''}` : `${h}ω${rm ? ` ${rm}λ` : ''}`;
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
  if (d.blocked && d.guardBlocked) return t(['Άγνωστη, κλειδωμένη έξω', 'Unknown, locked out']);
  if (d.blocked) return d.until ? t([`Χωρίς ίντερνετ · ανοίγει ${clock(d.until)} (${remText(d.until)})`, `Paused · opens ${clock(d.until)} (${remText(d.until)})`]) : t(['Κλειστή μέχρι να την ανοίξεις', 'Closed until you open it']);
  if (d.end?.at > Date.now()) return t(d.end.free ? [`Ανοιχτή ως ${clock(d.end.at)} (${remText(d.end.at)})`, `Open until ${clock(d.end.at)} (${remText(d.end.at)})`] : [`Κλείνει στις ${clock(d.end.at)} (${remText(d.end.at)})`, `Closes at ${clock(d.end.at)} (${remText(d.end.at)})`]);
  if (d.behind && d.online) return t(['Στο Wi-Fi του Deco', 'On the Deco Wi-Fi']);
  if (!d.online) return t(d.seen ? seen(d.seen) : ['Δεν είναι συνδεδεμένη', 'Not connected']);
  if (d.power?.state === 'off') return t(['Κλειστή', 'Switched off']);
  const kb = d.down + d.up;
  if (down || !available(d)) return t(['Συνδεδεμένη', 'Connected']);
  const w = kb < 6 ? ['Ήσυχη', 'Quiet'] : kb < 120 ? ['Λίγη χρήση', 'Light use'] : kb < 700 ? ['Αρκετή χρήση', 'Steady use'] : ['Πολλή χρήση', 'Heavy use'];
  return t(w) + (kb >= 6 ? ' · ' + n1(mbps(kb), kb < 120 ? 2 : 1) + ' Mbps' : '');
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
const closePop = (back = false) => { const g = back && popTarget && $(`#house [data-id="${popTarget.id}"], #house [data-room-btn="${popTarget.id}"]`); pop.hidden = true; popTarget = null; house.pick(null); g?.focus?.({ preventScroll: true }); };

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
  renderPop(); pop.querySelector('.pop-acts button')?.focus({ preventScroll: true });
}

function openRoomPop(roomId, anchorEl) {
  if (!view) return;
  if (window.innerWidth < 640 || !anchorEl) return toRoom(roomId);
  popTarget = { type: 'room', id: roomId, anchor: anchorEl };
  tip.hidden = true;
  renderPop(); pop.querySelector('.pop-acts button')?.focus({ preventScroll: true });
}

function roomState(r) {
  const all = view.devices.filter(d => d.kind !== 'router' && !d.twin && d.room === r && lives(d));
  const can = all.filter(d => usable(d) && !d.protected), cut = can.filter(d => !isOn(d));
  return { r, all, can, cut, open: can.some(isOn), here: all.filter(d => d.online && isOn(d)).length, locked: all.filter(d => d.behind).length, busy: can.some(d => busy.has(d.id)), until: cut.length && cut.every(d => d.until) ? Math.min(...cut.map(d => d.until)) : 0 };
}
const toRoom = r => { closePop(); by = 'room'; filterStatus = 'all'; searchTerm = ''; tabTo('devices'); document.querySelector(`[data-h="${r}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
const shutN = n => [n === 1 ? '1 κλειστή' : `${n} κλειστές`, `${n} closed`];
const roomText = R => R.can.length && !R.open ? (groupResume(R.cut, view, clock) || ['Κλειστό μέχρι να το ανοίξεις', 'Closed until you open it'])
  : [R.here ? (R.here === 1 ? '1 συσκευή ανοιχτή' : `${R.here} συσκευές ανοιχτές`) + (R.cut.length ? `, ${shutN(R.cut.length)[0]}` : '') : R.cut.length ? shutN(R.cut.length)[0] : 'Κανείς τώρα', R.here ? (R.here === 1 ? '1 device on' : `${R.here} devices on`) + (R.cut.length ? `, ${R.cut.length} closed` : '') : R.cut.length ? `${R.cut.length} closed` : 'Nobody now'];

function renderPop() {
  if (!popTarget || !view) { pop.hidden = true; return; }
  if (popTarget.type === 'device') {
    const d = view.devices.find(x => x.id === popTarget.id);
    if (!d) return closePop();
    const canCut = usable(d) && ready() && !view.router.behind;
    const on = isOn(d);
    put1(pop, `<div class="pop-head"><div><b>${esc(t(d.name))}</b><small>${esc(status(d))}</small></div><button class="pop-close" type="button" data-pop-x aria-label="${esc(t(T.close))}">${I.x}</button></div>
      <div class="pop-acts">
        ${canCut ? `<button class="pop-btn ${on ? 'primary' : 'open-act'}" type="button" data-pop-net="${d.id}">${ico(on ? 'zap' : 'wifi')} ${esc(t(on ? ['Κλείσε το ίντερνετ', 'Cut internet'] : ['Άνοιξε το ίντερνετ', 'Open internet']))}</button>` : ''}
        ${canCut && on ? `<button class="pop-btn" type="button" data-pop-hour="${d.id}">${I.clock} ${esc(t(['Κλείσε 1 ώρα', 'Pause 1h']))}</button>` : ''}
        ${canCut && !on && d.until ? `<button class="pop-btn" type="button" data-pop-ext="${d.id}">${I.clock} +30${L ? 'm' : 'λ'}</button>` : ''}
        ${d.power ? `<button class="pop-btn" type="button" data-pw="${d.id}">${I.power} ${esc(t(d.power.state === 'on' ? ['Κλείσε TV', 'TV off'] : ['Άναψε TV', 'TV on']))}</button>` : ''}
        <button class="pop-btn" type="button" data-card="${d.id}" style="${!canCut || (!d.power && !on && !d.until) ? 'grid-column:1/-1' : ''}">${I.edit} ${esc(t(['Λεπτομέρειες', 'Details']))}</button>
      </div>`);
    const g = $(`#house [data-id="${d.id}"] .halo`) || popTarget.anchor;
    if (g) placeOver(pop, g);
  } else if (popTarget.type === 'room') {
    const r = popTarget.id;
    const R = roomState(r), ds = R.can, anyOn = R.open;
    const whole = ready() && !view.router.behind;
    put1(pop, `<div class="pop-head"><div><b>${esc(t(ROOM[r]))}</b><small>${esc(t([...roomText(R)]))}</small></div><button class="pop-close" type="button" data-pop-x aria-label="${esc(t(T.close))}">${I.x}</button></div>
      <div class="pop-acts">
        ${whole && ds.length ? `<button class="pop-btn ${anyOn ? 'primary' : 'open-act'}" type="button" data-roomcut="${r}">${ico(anyOn ? 'zap' : 'wifi')} ${esc(t(anyOn ? ['Κλείσε το δωμάτιο', 'Close the room'] : ['Άνοιξε το δωμάτιο', 'Open the room']))}</button>` : ''}
        <button class="pop-btn" type="button" data-room-focus="${r}" style="grid-column:1/-1">${I.devices} ${esc(t(['Δες τις συσκευές', 'View devices']))}</button>
      </div>`);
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
  const el = $('#toast'), home = $('#sheet').open ? $('#sheet') : document.body;
  const active = document.activeElement;
  if (active && active !== document.body && !el.contains(active)) { el.__backEl = active; el.__backSel = markOf(active); }
  if (el.parentNode !== home) home.append(el); el.hidden = true; el.innerHTML = html; void el.offsetWidth; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms); return el;
};
// Deleted, with a way back.
const gone = (name, back) => { const el = toast(`<div class="top"><span>${esc(t([`Διαγράφηκε: ${name}`, `Deleted: ${name}`]))}</span>${undoBtn()}</div>`); el.querySelector('.undo').onclick = () => { el.hidden = true; back().catch(e => say(wrong(e))); }; };
const say = (m, ms) => toast(`<div class="top"><span>${esc(m)}</span></div>`, ms || 5500);

// How things are at this moment, so that one press on Undo brings back only what was not changed by a newer decision.
const snap = ids => ids.map(i => view.devices.find(d => d.id === i)).filter(Boolean).map(d => ({ id: d.id, blocked: d.blocked, until: d.until, schedBy: d.schedBy, end: d.end || null, rev: d.rev }));
const undo = (el, was, meta = null) => {
  const b = el.querySelector('.undo'); if (!b) return;
  const entries = was.map(x => ({
    ...x,
    ...(meta?.actionId ? { expectedActionId: meta.actionId } : {}),
    ...(meta?.revs && meta.revs[x.id] != null ? { expectedRev: meta.revs[x.id] } : {}),
  }));
  b.onclick = async () => {
    el.hidden = true;
    for (const x of entries) busy.set(x.id, !x.blocked);
    paint();
    let res = null;
    try { res = await wire.act('restore', { list: entries, ...(meta?.actionId ? { actionId: meta.actionId } : {}) }); } catch (e) { say(wrong(e)); }
    for (const x of entries) busy.delete(x.id);
    paint();
    if (res?.skipped?.length) {
      const done = res.restored?.length || 0, sk = res.skipped.length;
      say(done
        ? t([`Αναιρέθηκε για ${done === 1 ? '1 συσκευή' : `${done} συσκευές`} (${sk === 1 ? '1 είχε νεότερη αλλαγή' : `${sk} είχαν νεότερη αλλαγή`}).`, `Undone for ${done === 1 ? '1 device' : `${done} devices`} (${sk} had a newer change).`])
        : t(['Υπήρξε νεότερη αλλαγή — δεν έγινε αναίρεση.', 'A newer change was made — nothing was undone.']));
    }
  };
};
const nameOf = ids => ids.length === 1 ? [0, 1].map(i => view.devices.find(d => d.id === ids[0])?.name[i] || '') : [`${ids.length} συσκευές`, `${ids.length} devices`];
const undoBtn = () => `<button class="undo" type="button">${esc(t(T.undo))}</button>`;

async function put(ids, on, { minutes = 0, shut = false, quiet = false, force = false } = {}) {
  const end = minutes ? Date.now() + minutes * 60000 : 0, many = ids.length > 1;
  const eligible = ids.filter(i => { const d = view.devices.find(x => x.id === i); return d && usable(d) && (on || force || !d.protected); });
  const alreadyCut = on ? 0 : eligible.filter(i => view.devices.find(x => x.id === i)?.blocked).length;
  const list = eligible.filter(i => {
    const d = view.devices.find(x => x.id === i);
    if (on) return d.blocked;
    // In a group, what is already closed for as long or longer is left as it is.
    return !d.blocked || (minutes ? !many || (d.until && d.until < end) : !!d.until);
  });
  const newlyClosed = on ? 0 : list.filter(i => !view.devices.find(x => x.id === i)?.blocked).length;
  if (!ready()) { gate(); return false; }
  if (!list.length) {
    if (!quiet) say(t(on ? ['Είναι ήδη ανοιχτά.', 'Already open.'] : ids.some(i => view.devices.find(x => x.id === i)?.blocked) ? ['Είναι ήδη κλειστά.', 'Already closed.'] : ['Δεν υπάρχει κάτι να κλείσει (οι προστατευμένες μένουν ανοιχτές).', 'Nothing to close (protected devices stay on).']));
    return false;
  }
  const was = snap(list);
  for (const i of list) busy.set(i, on);
  if (navigator.vibrate) navigator.vibrate(12);
  paint();
  let bad = null, res = null;
  try { res = await wire.act(shut && !on ? 'close' : 'net', { ids: list, on, minutes, force: force || list.length === 1 }); } catch (e) { bad = e; }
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
  const till = minutes ? [` ως ${clock(end)}`, ` until ${clock(end)}`] : one ? [', μέχρι να ανοίξεις το ίντερνετ', ', until you open it'] : [', μέχρι να τις ανοίξεις', ', until you open them'];
  const cutMsg = !one && alreadyCut && newlyClosed
    ? [`Έκλεισαν ${newlyClosed === 1 ? '1 νέα' : `${newlyClosed} νέες`} · ${alreadyCut === 1 ? '1 ήδη σε παύση' : `${alreadyCut} ήδη σε παύση`}${till[0]}`, `Paused ${newlyClosed} new · ${alreadyCut} already paused${till[1]}`]
    : one ? [`${one}: έκλεισε${till[0]}`, `${one}: closed${till[1]}`]
    : [`Έκλεισαν ${k} συσκευές${till[0]}`, `${k} devices closed${till[1]}`];
  const el = toast(
    `<div class="top"><span>${esc(on
      ? t(one ? [`${one}: έχει πάλι ίντερνετ`, `${one}: internet is back`] : [`${k} συσκευές έχουν πάλι ίντερνετ`, `${k} devices are back online`])
      : t(cutMsg)
    )}</span>${undoBtn()}</div>` +
    (minutes ? '' : on ? `<div class="later"><span>${esc(t(['Ή μόνο για λίγο:', 'Or only for a while:']))}</span>${LATER.slice(0, 3).map((l, i) => `<button type="button" data-o="${i}">${esc(t(l[0]))}</button>`).join('')}</div>` : `<div class="later"><span>${esc(t(['Ή να ανοίξει μόνο του:', 'Or open by itself:']))}</span>${LATER.map((l, i) => `<button type="button" data-l="${i}">${esc(t(l[2]))}</button>`).join('')}</div>`),
    on ? 9000 : 12000
  );
  undo(el, was, res);
  el.querySelectorAll('[data-l]').forEach(b => {
    b.onclick = async () => {
      const m = LATER[b.dataset.l][1](); el.hidden = true;
      try { await wire.act('extendTimer', { ids: list, minutes: m }); say(t([`Θα ανοίξει μόνο του στις ${clock(Date.now() + m * 60000)}`, `Opens automatically at ${clock(Date.now() + m * 60000)}`])); } catch (e) { say(wrong(e)); }
    };
  });
  el.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => { el.hidden = true; openFor(list, LATER[b.dataset.o][1](), was); }; });
  return true;
}

// Open now, and close again by itself.
async function openFor(ids, minutes, before = null) {
  if (!ready()) { gate(); return false; }
  const list = ids.filter(i => { const d = view.devices.find(x => x.id === i); return d && usable(d); }), was = before || snap(list), shut = list.filter(i => view.devices.find(d => d.id === i).blocked), at = Date.now() + minutes * 60000; if (!list.length) return false;
  for (const i of shut) busy.set(i, true); if (navigator.vibrate) navigator.vibrate(12); paint(); let bad = null, res = null;
  try { res = await wire.act('openFor', { ids: list, minutes }); } catch (e) { bad = e; }
  for (const i of shut) busy.delete(i); paint(); if (bad) { say(wrong(bad)); return false; }
  const n = nameOf(list); undo(toast(`<div class="top"><span>${esc(t([`${n[0]}: ίντερνετ ως τις ${clock(at)}, μετά κλείνει πάλι`, `${n[1]}: internet until ${clock(at)}, then closed again`]))}</span>${undoBtn()}</div>`), was, res); return true;
}
// Close in a while: whoever is in the middle of something has time to finish.
async function closeIn(ids, wait, minutes = 0) {
  if (!ready()) { gate(); return false; }
  const list = ids.filter(i => { const d = view.devices.find(x => x.id === i); return d && usable(d) && !d.blocked; }), was = snap(list), at = Date.now() + wait * 60000; if (!list.length) { say(t(WRONG.already)); return false; }
  let res = null;
  try { res = await wire.act('closeIn', { ids: list, wait, minutes }); } catch (e) { say(wrong(e)); return false; }
  const n = nameOf(list); if (navigator.vibrate) navigator.vibrate(12);
  undo(toast(`<div class="top"><span>${esc(t([`${n[0]}: κλείνει στις ${clock(at)}${minutes ? `, ως τις ${clock(at + minutes * 60000)}` : ''}`, `${n[1]}: closes at ${clock(at)}${minutes ? `, until ${clock(at + minutes * 60000)}` : ''}`]))}</span>${undoBtn()}</div>`), was, res); return true;
}
async function plan(s) {
  try {
    const r = await wire.act('saveSchedule', { schedule: { enabled: true, shutTvs: false, ...s } });
    const el = toast(`<div class="top"><span>${esc(t([`Έτοιμο: «${s.name}», ${s.start} – ${s.end}`, `Done: “${s.name}”, ${s.start} – ${s.end}`]))}</span>${r?.id ? undoBtn() : ''}</div>`), b = el.querySelector('.undo'); if (b) b.onclick = () => { el.hidden = true; wire.act('deleteSchedule', { id: r.id }).catch(e => say(wrong(e))); }; return true;
  } catch (e) { say(wrong(e)); return false; }
}

// A distinct, read-only path. Closing the sheet never executes it; running always recomputes.
async function previewScene(id) {
  const sc = view?.scenes.find(s => s.id === id); if (!sc) return;
  const w = pair => esc(t(pair));
  show(`<header class="plain"><div><small>${w(['Προεπισκόπηση σεναρίου','Scene rehearsal'])}</small><h2>${esc(t(sc.name))}</h2></div>${xBtn()}</header><div id="scene-proof" aria-live="polite">${w(['Έλεγχος…','Checking…'])}</div>`);
  const box = $('#scene-proof');
  let r; try { r = await wire.act('previewScene',{ id }); } catch { r = null; }
  if (!box.isConnected || !sheet.open) return;
  const rows = r?.rows || [], labels = {
    pause:['Θα ζητηθεί παύση','Will request a pause'], open:['Θα ζητηθεί επαναφορά','Will request a resume'],
    update:['Αλλαγή υπάρχουσας παύσης','Existing pause would change'], longer:['Διατηρείται η μεγαλύτερη παύση','Longer or indefinite pause stays'],
    protected:['Προστατευμένη · καμία αλλαγή','Protected · no change'], controller:['Η συσκευή σου · καμία αλλαγή','Your controller · no change'],
    outside:['Εκτός εμβέλειας του σεναρίου','Not currently eligible'], guard:['Παραμένει αποκλεισμένη','Security block stays'], unchanged:['Καμία αλλαγή','No change']
  };
  const desc = view.demo ? ['Εικονικό σπίτι · καμία εντολή στο Wi-Fi σου.', 'Sample house · no command goes to your Wi-Fi.']
    : ['Τοπική εκτίμηση από την τελευταία ανάγνωση. Δεν στάλθηκε καμία εντολή.', 'Local forecast from the last reading. No command was sent.'];
  box.innerHTML = `<p class="proof-label">${w(desc)}</p>` + (!r?.known
    ? `<p>${w(['Δεν υπάρχει πρόσφατη, πλήρης εικόνα του router. Δεν μπορούμε να προβλέψουμε ποιες συσκευές θα αλλάξουν.', 'No recent, complete router reading. The affected devices are unknown.'])}</p>`
    : `<p><b>${w(['Αν το εκτελέσεις τώρα','If you run it now'])}</b> · ${r.targets.length} ${w(['για αλλαγή','targeted'])}</p>
    ${!r.on && r.until && r.targets.length ? `<p>${w(['Λήξη χρονομέτρου','Scene timer ends'])}: <b>${esc(clock(r.until))}</b>. ${w(['Άλλο πρόγραμμα μπορεί να κρατήσει μια συσκευή σε παύση.', 'Another rule can keep a device paused.'])}</p>` : ''}
    <ul class="proof-list">${rows.map(d=>`<li><strong>${esc(t(d.name))}</strong><span>${w(labels[d.reason] || labels.outside)}${d.scheduled ? ' · '+w(['υπάρχει ενεργό πρόγραμμα','scheduled pause in effect']) : ''}${d.tv && ['pause','update'].includes(d.reason) ? ' · '+w(['αίτημα σβησίματος TV','TV power-off request']) : ''}</span></li>`).join('')}</ul>
    ${!rows.length ? `<p>${w(['Δεν ταιριάζουν γνωστές συσκευές.', 'No known matching devices.'])}</p>` : ''}`) +
    `<p>${w(['Όταν εκτελέσεις το σενάριο, οι κανόνες θα ελεγχθούν ξανά.', 'Running the scene later rechecks the rules.'])}</p>
    <button type="button" class="mini-btn" data-scene-preview="${esc(id)}">${w(['Επανέλεγχος','Check again'])}</button>
    <button type="button" class="mini-btn" data-x>${w(['Επιστροφή χωρίς αλλαγές','Back without changes'])}</button>`;
}

async function runScene(id) {
  if (!ready()) { gate(); return; }
  const sc = view.scenes.find(s => s.id === id);
  if (!sc) return;
  if (navigator.vibrate) navigator.vibrate(15);
  const was = snap(view.devices.map(d => d.id));
  try {
    const res = await wire.act('runScene', { id });
    if (!res?.count) {
      say(t(res?.alreadyClosed
        ? [`${t(sc.name)}: και οι ${res.alreadyClosed} είναι ήδη σε παύση.`, `${t(sc.name)}: all ${res.alreadyClosed} are already paused.`]
        : [`${t(sc.name)}: είναι ήδη έτσι.`, `${t(sc.name)}: it is already so.`]));
      return;
    }
    const till = res.minutes ? [` (ως ${clock(Date.now() + res.minutes * 60000)})`, ` (until ${clock(Date.now() + res.minutes * 60000)})`] : ['', ''];
    const newly = res.newlyClosed ?? res.count, already = res.alreadyClosed || 0;
    const msg = res.on
      ? [`${t(sc.name)}: άνοιξ${res.count === 1 ? 'ε 1 συσκευή' : `αν ${res.count} συσκευές`}`, `${t(sc.name)}: opened ${res.count === 1 ? '1 device' : res.count + ' devices'}`]
      : newly > 0 && already > 0
        ? [`${t(sc.name)}: έκλεισαν ${newly === 1 ? '1 νέα' : `${newly} νέες`} · ${already === 1 ? '1 ήδη σε παύση' : `${already} ήδη σε παύση`}${till[0]}`, `${t(sc.name)}: paused ${newly} new · ${already} already paused${till[1]}`]
      : newly === 0 && already > 0
        ? [`${t(sc.name)}: ενημερώθηκε η παύση (${already} ήδη σε παύση)${till[0]}`, `${t(sc.name)}: updated pause (${already} already paused)${till[1]}`]
        : [`${t(sc.name)}: έκλεισ${res.count === 1 ? 'ε 1 συσκευή' : `αν ${res.count} συσκευές`}${till[0]}`, `${t(sc.name)}: closed ${res.count === 1 ? '1 device' : res.count + ' devices'}${till[1]}`];
    const el = toast(
      `<div class="top"><span>${esc(t(msg))}</span><button class="undo" type="button">${esc(t(T.undo))}</button></div>`,
      9000
    );
    undo(el, was.filter(x => res.ids.includes(x.id)), res);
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
// The same button after a redraw: whoever walks with the keyboard does not lose their place.
const markOf = f => !f || f === document.body ? '' : f.id ? '#' + CSS.escape(f.id) : f.tagName + Object.entries(f.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
const put1 = (el, html) => {
  if (!el || el.__h === html) return; const f = el.contains(document.activeElement) ? markOf(document.activeElement) : '';
  el.__h = html; el.innerHTML = html; if (f) el.querySelector(f)?.focus({ preventScroll: true });
};
const toggle = (d, big = '') => `<button class="sw ${busy.has(d.id) ? 'busy' : ''} ${big}" type="button" role="switch" aria-checked="${isOn(d)}" data-net="${d.id}" aria-label="${esc(t(['Ίντερνετ για ', 'Internet for ']) + t(d.name))}"></button>`;
const pwBtn = d => d.power ? `<button class="pw ${d.power.state === 'on' && !d.blocked ? 'on' : ''} ${powering.has(d.id) ? 'busy' : ''}" type="button" data-pw="${d.id}" aria-label="${esc(t(d.power.state === 'on' ? ['Κλείσε: ', 'Switch off: '] : d.power.paired ? ['Άναψε ή κλείσε: ', 'Switch on or off: '] : ['Σύνδεσε τηλεχειριστήριο: ', 'Connect remote: ']) + t(d.name))}">${I.power}</button>` : '<span></span>';

const lockBtn = n => `<button class="lock" type="button" data-unlock aria-label="${esc(t(['Σύνδεσε το Deco για να ελέγχεις: ', 'Connect the Deco to control: ']) + n)}">${I.lock}</button>`;

function rowModel(d, max) {
  const on = d.online && !d.blocked && d.power?.state !== 'off';
  const own = d.owner && personOf(d.owner);
  const netBadge = d.dropMode === 'dual'
    ? ''
    : d.behind
      ? ''
      : d.meshNode
        ? `<span class="bdg b-mesh">${esc(d.meshNode)}</span>`
        : d.via === 'mesh' && view?.router?.dualActive
          ? `<span class="bdg b-mesh">Deco</span>`
          : '';
  const reasonBdg = d.blocked && !d.guardBlocked
    ? (String(d.schedBy || '').startsWith('limit:')
      ? `<span class="bdg b-lim">${esc(t(['Όριο χρόνου', 'Time limit']))}</span>`
      : d.schedBy
        ? `<span class="bdg b-sched">${esc(t(['Πρόγραμμα', 'Schedule']))}</span>`
        : `<span class="bdg b-man">${esc(t(['Χειροκίνητα', 'Manual']))}</span>`)
    : '';
  const bdgs = [
    d.guardBlocked ? `<span class="bdg b-new">${esc(t(['ΑΓΝΩΣΤΗ', 'UNKNOWN']))}</span>` : d.isNew ? `<span class="bdg b-new">${esc(t(['ΝΕΑ', 'NEW']))}</span>` : '',
    reasonBdg,
    d.protected ? `<span class="bdg b-prot" role="img" aria-label="${esc(t(['Προστατευμένη', 'Protected']))}" title="${esc(t(['Προστατευμένη', 'Protected']))}">${I.shield}</span>` : '',
    own ? `<span class="bdg b-own">${esc(own.name)}</span>` : '',
    !use() && !own && netBadge,
    d.blocked && d.until ? `<span class="bdg b-tm">${I.clock} <span data-rem="${d.until}">${esc(remText(d.until))}</span></span>` : d.end?.at > Date.now() ? `<span class="bdg b-tm">${I.clock} <span data-rem="${d.end.at}">${esc(remText(d.end.at))}</span></span>` : '',
  ].filter(Boolean).join('');
  const live = !down && available(d) && !busy.has(d.id);
  const stText = use() && d.online && !d.blocked && !busy.has(d.id)
    ? live ? traffic.row(d) + (totals ? ' · ' + esc(amount(d.today)) : '')
      : esc(t(['Χωρίς μέτρηση τώρα', 'No live reading'])) + (d.today ? ' · ' + esc(amount(d.today)) : '')
    : live && d.power?.state !== 'off' && !(d.end?.at > Date.now()) ? traffic.row(d) : esc(status(d));
  const size = totals ? d.today : live ? d.down + d.up : 0;
  const hasBar = !!(use() && size > 0);
  const barW = hasBar ? `${max ? Math.max(1.5, size / max * 100).toFixed(1) : 0}%` : '';
  const struct = `${d.id}|${d.blocked ? 1 : 0}|${on ? 1 : 0}|${d.kind}|${d.art || ''}|${t(d.name)}|${bdgs}|${d.power?.state || ''}|${d.power?.paired ? 1 : 0}|${powering.has(d.id) ? 1 : 0}|${busy.get(d.id) ?? ''}|${usable(d) ? 1 : 0}|${d.behind ? 1 : 0}|${hasBar ? 1 : 0}|${L}`;
  return {
    struct, stText, barW,
    html: () => `<li class="row ${d.blocked ? 'cut' : ''}" data-row="${d.id}"><button class="open" type="button" data-card="${d.id}"><span class="${on ? 'on' : ''} ${d.blocked ? 'cut' : ''} k-${d.kind}">${art(d.art || d.kind)}</span><span><span class="row-title"><b>${esc(t(d.name))}</b>${bdgs ? `<span class="badges">${bdgs}</span>` : ''}</span><span class="st">${stText}</span></span></button>${pwBtn(d)}${usable(d) ? toggle(d) : d.behind ? lockBtn(t(d.name)) : '<span></span>'}${hasBar ? `<span class="use"><i style="width:${barW}"></i></span>` : ''}</li>`,
  };
}

// Per-row incremental DOM patching so live Mbps ticks update in place with zero hover flicker or focus jump.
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
      const m = rowModel(d, g.max), li = ul.children[i];
      if (li.__struct === m.struct) {
        if (li.__st !== m.stText) {
          const st = li.querySelector('.st');
          if (st) st.innerHTML = m.stText;
          li.__st = m.stText;
        }
        if (li.__w !== m.barW) {
          const bar = li.querySelector('.use i');
          if (bar) bar.style.width = m.barW;
          li.__w = m.barW;
        }
        return;
      }
      const f = li.contains(document.activeElement) ? document.activeElement : null;
      const sel = f && (f.dataset.net ? '[data-net]' : f.dataset.pw ? '[data-pw]' : '[data-card]');
      const tmp = document.createElement('template'); tmp.innerHTML = m.html();
      const el = tmp.content.firstChild;
      el.__struct = m.struct; el.__st = m.stText; el.__w = m.barW;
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

  if (document.documentElement.lang !== (L ? 'en' : 'el') || !paint.named) { paint.named = true; document.documentElement.lang = L ? 'en' : 'el'; for (const [q, n] of [['.stage', ['Το σπίτι', 'The house']], ['#nav', ['Ενότητες', 'Sections']], ['#net', ['Το δίκτυο', 'The network']], ['#family', ['Οικογένεια', 'Family']], ['#themeBtn', ['Θέμα', 'Theme']]]) $(q)?.setAttribute('aria-label', t(n)); }
  $('#mark').textContent = t(T.mark); document.title = (v.asks?.length ? `(${v.asks.length}) ` : '') + t(T.mark);
  $('#langBtn').textContent = t(T.lang); $('#langBtn').lang = L ? 'el' : 'en';
  put1($('#phoneBtn'), `${I.phone}<span>${esc(t(T.phone))}</span>`);
  $('#phoneBtn').hidden = v.local === false || !!v.demo;
  put1($('#demoBanner'), v.demo ? `<div class="demo-banner" role="note"><span><b>${esc(t(['Εικονικό σπίτι (Demo)', 'Sample house (Demo)']))}</b> · ${esc(t(['δεν αγγίζει το Wi-Fi σου', 'does not touch your Wi-Fi']))}</span><a class="demo-link" href="../#install">${esc(t(['Εγκατάσταση', 'Install']))}</a></div>` : '');

  // Top Router Status Pill
  const pill = $('#routerPill');
  pill.hidden = false;
  const rOk = ready() && !v.router.error && !down;
  const rName = v.router.dualActive ? `${(v.router.name || 'Router').replace(/^Cosmote /i, '')} + Deco`
    : (v.mesh?.ready && !v.router.primaryReady ? (v.mesh.name || 'TP-Link Deco') : (v.router.name || v.router.detected || t(['Κεντρικό router', 'Main router'])));
  const rMs = v.health?.routerMs ?? v.router.ms ?? v.mesh?.ms;
  put1(pill, `<span class="dot ${down || (v.router.error && !v.mesh?.ready) ? 'bad' : rOk ? '' : 'warn'}"></span><span>${esc(rName)}${rOk && rMs ? ` · ${rMs}ms` : ''}</span>`);

  paintNet(v, near.filter(d => d.online).length);

  // Update living house SVG + canvas
  house.set(all.map(d => ({ ...d, blocked: !isOn(d) && usable(d), online: d.online || (busy.get(d.id) === true), busy: busy.has(d.id) || powering.has(d.id) })).filter(d => d.online || d.blocked), v.rooms);

  const scan = $('#scanBtn'), scanLabel = t(v.scanning ? ['Σαρώνω…', 'Scanning…'] : ['Ανανέωση συσκευών', 'Scan for devices']);
  scan.setAttribute('aria-label', scanLabel); scan.title = scanLabel; scan.disabled = !!v.scanning;
  put1(scan, I.refresh);
  $('#mapBtn').setAttribute('aria-expanded', String(expandedMap));
  $('.stage').classList.toggle('expanded', expandedMap);
  put1($('#mapBtn'), I.router + esc(t(expandedMap ? ['Σύμπτυξη χάρτη', 'Collapse map'] : ['Χάρτης δικτύου', 'Network map'])) + I.up);
  $('#phoneBtn').setAttribute('aria-label', t(T.phone));
  put1($('#traffic'), traffic.home(v, down));
  traffic.paintTest(!!down);

  // Live batch progress bar (when Speedport cuts multiple devices)
  const prog = $('#progress');
  put1(prog, v.progress ? `<div class="prog-bar"><div class="prog-top"><span>${esc(v.progress.label || t(v.progress.on ? ['Ανοίγω συσκευές…', 'Opening devices…'] : ['Κλείνω συσκευές…', 'Closing devices…']))}</span><span>${v.progress.done} / ${v.progress.total}</span></div><div class="prog-track"><div class="prog-fill" style="width:${Math.max(8, Math.round(v.progress.done / Math.max(1, v.progress.total) * 100))}%"></div></div></div>` : '');

  // Away from a home that does not answer, the switches rest: nothing here pretends to work.
  if (APP) for (const s of ['master', 'scenes', 'rooms', 'groups', 'who', 'family', 'order', 'next', 'house']) { const el = $('#' + s); if (el && el.inert !== !!down) el.inert = !!down; }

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
  const nTag = kind + v.router.kind + v.router.name + v.router.between + v.router.detected + (v.mesh?.host || '') + (v.mesh?.name || '') + meshNeedsLogin + primaryNeedsLogin + L, make = makeOf(v.router.kind);
  if (no.__t !== nTag) {
    no.__t = nTag;
    const box = (h, p, more = '') => `<div class="note"><h2>${esc(t(h))}</h2><p>${esc(t(p))}</p>${more}</div>`;
    const nameField = m => { const f = `<div class="field"><label for="user">${esc(t(['Όνομα χρήστη', 'User name']))}</label><input id="user" value="${esc(m.blank ? '' : v.router.user || '')}" autocomplete="username" autocapitalize="none" spellcheck="false" ${m.name === 'ask' ? 'required' : ''}>${m.user ? `<small>${esc(t(m.user))}</small>` : ''}</div>`; return m.name === 'none' ? '' : m.name === 'ask' ? f : `<details class="away"><summary>${esc(t(['Έχω άλλο όνομα χρήστη', 'I use another user name']))}</summary>${f}</details>`; };
    const loginForm = (target, heading, body, m) => `<form class="note" id="login" data-target="${target}">${meshNeedsLogin && primaryNeedsLogin ? `<p class="two-steps"><i class="on"></i><i></i>${esc(t(['Βήμα 1 από 2', 'Step 1 of 2']))}</p>` : kind.endsWith('-extra') ? `<p class="two-steps"><i class="on"></i><i class="on"></i>${esc(t(['Βήμα 2 από 2', 'Step 2 of 2']))}</p>` : ''}<h2>${esc(t(heading))}</h2><p>${esc(t(body))}</p>${m.first ? `<p class="first"><b>${esc(t(['Πριν από αυτό:', 'Before that:']))}</b> ${esc(t(m.first))}</p>` : ''}${m.name === 'ask' ? nameField(m) : ''}<div class="field"><label for="pw">${esc(t(['Κωδικός', 'Password']))}</label><div class="pass"><input id="pw" type="password" autocomplete="current-password" required><button type="button" id="eye">${esc(t(['Δείξε', 'Show']))}</button></div></div>${m.name === 'ask' ? '' : nameField(m)}<label class="check"><input type="checkbox" id="keep" checked>${esc(t(['Να τον θυμάται, κλειδωμένο σε αυτόν τον υπολογιστή', 'Remember it, locked on this computer']))}</label><p class="err" id="loginErr" role="alert"></p><div id="loginHelp" hidden></div><button class="btn">${esc(t(['Σύνδεση', 'Connect']))}</button>${m.tried ? '' : `<p class="small">${esc(t(['Αυτή η μάρκα είναι καινούρια εδώ και δεν έχει δοκιμαστεί ακόμα σε αληθινό router.', 'This make is new here and has not been tried on a real router yet.']))} <a href="${REPO}/issues" target="_blank" rel="noreferrer">${esc(t(['Πες μας πώς πήγε', 'Tell us how it went']))}</a></p>`}</form>`;
    const DECO_ASK = [`Οι περισσότερες συσκευές του σπιτιού είναι στο Wi-Fi του ${v.mesh?.name || 'Deco'}. Γράψε μία φορά τον κωδικό με τον οποίο μπαίνεις στην εφαρμογή Deco στο κινητό. Δεν είναι ο κωδικός του Wi-Fi.`, `Most devices at home are on the Wi-Fi of ${v.mesh?.name || 'the Deco'}. Type once the password you use in the Deco app on your phone. It is not the Wi-Fi password.`];
    no.innerHTML = {
      password: loginForm('primary', [`Βρήκα το ${v.router.name}`, `Found ${v.router.name}`], [`Γράψε τον κωδικό του μία φορά. ${make.where[0]}`, `Type its password once. ${make.where[1]}`], make),
      'login-mesh-first': loginForm('mesh',
        ['Ξεκλείδωσε το Deco', 'Unlock the Deco'],
        DECO_ASK, makeOf('deco')),
      'login-mesh-extra': loginForm('mesh',
        ['Ένα βήμα ακόμα: ξεκλείδωσε το Deco', 'One more step: unlock the Deco'],
        DECO_ASK, makeOf('deco')),
      'login-primary-extra': loginForm('primary',
        [`Σύνδεσε και το ${v.router.name || 'κεντρικό router'}`, `Also connect ${v.router.name || 'main router'}`],
        [`Το Deco δουλεύει ήδη. Με το κεντρικό router ελέγχεις και όσες συσκευές συνδέονται κατευθείαν πάνω του. ${make.where[0]}`, `The Deco already works. With the main router you also control the devices connected straight to it. ${make.where[1]}`], make),
      'ask-computer': box(['Λείπει ο κωδικός του router', 'The router password is missing'], ['Γράψ’ τον μία φορά στον υπολογιστή που τρέχει το πρόγραμμα.', 'Type it once on the computer that runs the program.']),
      'other-router': box(
        [v.router.detected ? `Βρήκα το ${v.router.detected}` : 'Αυτό το router δεν το ξέρω ακόμα', v.router.detected ? `Found ${v.router.detected}` : 'I do not know this router yet'],
        nearly(v.router.detected) || ['Βλέπω ποιος είναι στο Wi-Fi και κλείνω τηλεοράσεις. Για να κλείνω και το ίντερνετ των συσκευών, χρειάζεται ένα από τα router που ξέρω.', 'I can see who is on the Wi-Fi and switch TVs off. To close the internet of devices I need one of the routers I know.'],
        `<div class="makes">${SUPPORTED.map(n => `<span>${esc(n)}</span>`).join('')}</div><details class="away"><summary>${esc(t(['Τι μπορώ να κάνω;', 'What can I do?']))}</summary><ol class="why"><li>${esc(t(['Έχεις και δεύτερο router από τη λίστα; Γράψε τη διεύθυνσή του.', 'Do you have a second router from the list? Type its address.']))}</li><li>${esc(t(['Ένα router της λίστας πίσω από αυτό του παρόχου αρκεί, αν όλοι μπαίνουν στο δικό του Wi-Fi.', 'A router from the list behind the provider’s box is enough, if everyone joins its Wi-Fi.']))}</li><li>${esc(t(['Ζήτησε να μπει το δικό σου. Στέλνεις μόνο το μοντέλο.', 'Ask for yours to be added. You send only the model.']))}</li></ol></details><div class="hub-acts">${v.local && !v.demo ? `<button class="mini-btn" type="button" data-do="router-ip">${I.edit} ${esc(t(['Γράψε διεύθυνση', 'Type an address']))}</button>` : ''}${v.router.page ? `<a class="mini-btn" href="${esc(v.router.page)}" target="_blank" rel="noreferrer">${I.router} ${esc(t(['Σελίδα router', 'Router page']))}</a>` : ''}<a class="mini-btn" href="${REPO}/issues/new?title=${encodeURIComponent('Router: ' + (v.router.detected || '?'))}" target="_blank" rel="noreferrer">${I.plus} ${esc(t(['Ζήτησέ το', 'Ask for it']))}</a></div>`
      ),
      nonet: box(['Δεν βρέθηκε ενεργή σύνδεση δικτύου', 'Network is currently unavailable'], ['Ο υπολογιστής δεν φαίνεται συνδεδεμένος στο τοπικό δίκτυο (ή το περιβάλλον περιορίζει τις διεπαφές δικτύου). Σύνδεσέ τον στο Wi-Fi του σπιτιού και δοκίμασε ξανά — ο Διακόπτης ξαναπροσπαθεί και αυτόματα.', 'This computer does not appear connected to a local network (or network interfaces are restricted). Connect to your home Wi-Fi and try again — Homeswitch also retries automatically.'], `<button class="btn" type="button" data-retry-net>${I.refresh} ${esc(t(['Δοκίμασε ξανά', 'Try again']))}</button>`),
      noblock: box(['Το router δεν δέχεται να κλείσει συσκευές', 'The router does not cut devices'], ['Βλέπω ποιος είναι στο σπίτι, αλλά δεν βρήκα λίστα αποκλεισμού σε αυτό το router.', 'I can see who is home, but found no block list on this router.']),
      behind: !/deco/i.test(v.router.between || 'deco') ? box([`Το ${v.router.between} κρύβει τις συσκευές`, `${v.router.between} hides the devices`], ['Συνδέθηκα στο κεντρικό router, αλλά ανάμεσα υπάρχει δεύτερο. Στη σελίδα του βάλε το σε λειτουργία Access Point (ή Bridge), και θα φανούν όλες.', 'I am connected to the main router, but there is a second one in between. On its page switch it to Access Point (or Bridge) mode and every device will show up.']) : box([`Το ${v.router.between || 'δεύτερο router'} κρύβει τις συσκευές`, `The ${v.router.between || 'second router'} hides the devices`], ['Συνδέθηκα στο κεντρικό router. Για να κλείνει κάθε συσκευή, βάλε το Deco σε λειτουργία Access Point:', 'Connected to the main router. Switch your Deco to Access Point mode so every device is visible:'], `<ol class="why"><li>${esc(t(['Άνοιξε την εφαρμογή Deco στο κινητό.', 'Open the Deco app on your phone.']))}</li><li>${esc(t(['Πάτα', 'Tap']))} <b>More</b> → <b>Advanced</b> → <b>Operation Mode</b>.</li><li>${esc(t(['Διάλεξε', 'Choose']))} <b>Access Point</b> ${esc(t(['και πάτα', 'and tap']))} <b>Save</b>.</li></ol>`),
      'down-home': box(['Το σπίτι δεν απαντά', 'The home is not answering'], ['Ο υπολογιστής του σπιτιού είναι κλειστός ή χωρίς ίντερνετ. Μόλις γυρίσει, συνδέομαι μόνος μου. Ό,τι είναι κλειστό στο router μένει κλειστό.', 'The home computer is off or has no internet. I connect by myself as soon as it is back. What is closed on the router stays closed.']),
      'down-away': APP ? box(['Δεν έχω σύνδεση', 'No connection'], ['Έλεγξε το ίντερνετ του κινητού. Ξαναδοκιμάζω μόνος μου.', 'Check the internet of this phone. I keep trying by myself.']) : box(['Χάθηκε η σύνδεση με το σπίτι', 'Lost connection to the house'], ['Ξαναδοκιμάζω αυτόματα. Ο υπολογιστής πρέπει να είναι ανοιχτός και το κινητό στο Wi-Fi.', 'Reconnecting automatically. Keep the computer on and your phone on home Wi-Fi.']),
      'down-key': APP ? box(['Αυτό το κινητό αφαιρέθηκε', 'This phone was removed'], ['Για να ξαναμπεί, πάτα «Στο κινητό» στον υπολογιστή του σπιτιού και γράψε τον νέο κωδικό.', 'To come back, press “On phone” on the home computer and type the new code.'], `<button class="btn" type="button" data-rejoin>${esc(t(['Γράψε κωδικό', 'Type a code']))}</button>`) : box(['Αυτό το κινητό δεν έχει άδεια', 'This phone has no permission'], ['Σκάναρε ξανά τον κωδικό QR από τον υπολογιστή, στο κουμπί «Στο κινητό».', 'Scan the QR code on the computer again under “On phone”.']),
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
          for (let i = 0; i < 20 && target === 'primary' && !view.router.primaryReady; i++) await new Promise(r => setTimeout(r, 60));
          say(t(target === 'primary' && (view.router.behind || (view.mesh?.found && !view.mesh.ready)) ? ['Συνδέθηκα. Μένει ένα βήμα ακόμα.', 'Connected. One more step to go.'] : target === 'mesh' ? ['Έτοιμο! Ελέγχεις και όλες τις συσκευές του Deco.', 'Done! You now control every device on the Deco too.'] : ['Έτοιμο! Το σπίτι είναι στα χέρια σου.', 'Connected! The house is in your hands.']));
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
  const nat = v.mesh?.natDetected;
  const extraNew = newDevs.length > 1 && !paint.showUnknown;
  const alertsHtml = [
    ...fam.alerts(), down ? '' : phones.card(),
    newDevs.length > 1 ? `<button type="button" class="new-summary" aria-expanded="${!extraNew}" data-show-new>${I.shield}<span>${esc(t([`${newDevs.length} νέες συσκευές`, `${newDevs.length} new devices`]))}</span>${esc(t(extraNew ? ['Έλεγχος', 'Review'] : ['Κλείσιμο', 'Hide']))} ${I.next}</button>` : '',
    ...(extraNew ? [] : newDevs).map(d => `<div class="alert-card new-dev"><div class="alert-head"><span class="alert-ico">${d.guardBlocked ? I.shield : I.alert}</span><div><b>${esc(t(d.guardBlocked ? ['Άγνωστη συσκευή, κλειδώθηκε έξω', 'Unknown device, locked out'] : ['Νέα συσκευή στο Wi-Fi!', 'New device joined Wi-Fi!']))}</b><small>${esc(t(d.name))}${d.maker && !t(d.name).toLowerCase().includes(d.maker.toLowerCase()) ? ` · ${esc(d.maker)}` : ''}${d.ip ? ` · ${esc(d.ip)}` : ''}</small></div></div><div class="alert-btns">${d.guardBlocked ? `<button class="mini-btn mint" type="button" data-ack-allow="${d.id}">${esc(t(['Επίτρεψε & Άνοιξε', 'Allow & Unblock']))}</button>` : (whole && usable(d) ? `<button class="mini-btn brick" type="button" data-new-cut="${d.id}">${esc(t(['Κλείσε τώρα', 'Block now']))}</button>` : '')}<button class="mini-btn" type="button" data-card="${d.id}">${esc(t(['Ονόμασέ την', 'Name it']))}</button>${d.guardBlocked ? '' : `<button class="mini-btn mint" type="button" data-ack="${d.id}">${esc(t(['Εμπιστεύομαι', 'Trust']))}</button>`}</div></div>`),
    nat && whole ? `<div class="alert-card" id="away"><div class="alert-head"><span class="alert-ico">${I.wifi}</span><div><b>${esc(t(['Ο υπολογιστής είναι σε άλλο Wi-Fi', 'This computer is on another Wi-Fi']))}</b><small>${esc(t([`Από εδώ δεν βλέπω ούτε κλείνω τις ${nat.hiddenCount > 1 ? nat.hiddenCount + ' ' : ''}συσκευές του Deco. Χρειάζεται το Wi-Fi του Deco.`, `From here I cannot see or close the ${nat.hiddenCount > 1 ? nat.hiddenCount + ' ' : ''}devices of the Deco. It needs the Wi-Fi of the Deco.`]))}</small></div></div>${v.local && nat.back?.length ? `<div class="alert-btns">${nat.back.map(n => `<button class="btn" type="button" data-join="${esc(n)}">${esc(t([`Σύνδεση στο «${n}»`, `Join “${n}”`]))}</button>`).join('')}</div>` : ''}${nat.mac ? `<details class="away"><summary>${esc(t(nat.blocked ? ['Το Deco είναι κλειστό', 'The Deco is closed'] : ['Ή κλείσε ολόκληρο το Deco από εδώ', 'Or close the whole Deco from here']))}</summary><div class="alert-btns">${nat.blocked ? `<button class="mini-btn mint" type="button" data-mesh-gw="1">${esc(t(['Άνοιξε το Deco', 'Open the Deco']))}</button>` : `<button class="mini-btn" type="button" data-mesh-gw-m="60">${esc(t(['Για 1 ώρα', 'For 1 hour']))}</button><button class="mini-btn brick" type="button" data-mesh-gw="0">${esc(t(['Μέχρι να το ανοίξω', 'Until I open it']))}</button>`}</div></details>` : ''}</div>` : '',
  ].filter(Boolean).join('');
  put1($('#alerts'), alertsHtml ? `<div class="alert-stack">${alertsHtml}</div>` : '');

  // Hero Master Control Card
  const switchable = can.filter(d => !d.protected && !d.guardBlocked && d.id !== v.mine && lives(d));
  const k = switchable.filter(d => (d.online || busy.has(d.id)) && isOn(d)).length, c = cut.length;
  const quiet = !k && switchable.some(d => !isOn(d));
  const headline = v.wanDown ? t(['Το ίντερνετ έχει διακοπεί', 'Internet connection lost']) : v.starting && !ready() ? t(['Συνδέομαι με το router…', 'Connecting to the router…']) : !dev.length || (v.scanning && near.length < 2) ? t(T.look)
    : !whole ? t(near.length === 1 ? ['Βρήκα 1 συσκευή στο σπίτι', 'Found 1 device at home'] : [`Βρήκα ${near.length} συσκευές στο σπίτι`, `Found ${near.length} devices at home`])
    : quiet ? t(['Το σπίτι ησύχασε', 'The house is quiet'])
    : t(lit === 1 ? ['1 συσκευή έχει ίντερνετ', '1 device is online'] : [`${lit} συσκευές έχουν ίντερνετ`, `${lit} devices are online`]);
  const subParts = whole
    ? [c ? t(c === 1 ? ['1 κλειστή', '1 closed'] : [`${c} κλειστές`, `${c} closed`]) : hidden ? '' : t(['Όλες ελεύθερες', 'All open']),
      hidden ? t(hidden === 1 ? ['1 ακόμα περιμένει το Deco', '1 more waits for the Deco'] : [`${hidden} ακόμα περιμένουν το Deco`, `${hidden} more wait for the Deco`]) : '',
      protCount ? t([protCount === 1 ? '1 προστατευμένη' : `${protCount} προστατευμένες`, `${protCount} protected`]) : ''].filter(Boolean).join(' · ')
    : dev.length ? t(['Πάτησε μία συσκευή στο σπίτι ή στη λίστα.', 'Tap any device in the house or list.']) : '';

  const manCut = cut.filter(d => !d.schedBy && !d.guardBlocked).length, schCut = cut.filter(d => !!d.schedBy).length;
  const nextItems = whole ? comes(v) : [], firstNext = nextItems[0];
  const nextBadge = firstNext ? `${t(LINE[firstNext.kind](firstNext.names))} · ${clock(firstNext.at)}` : t(['Ήσυχο πρόγραμμα', 'Nothing scheduled soon']);
  const famCount = (v.people || []).length, famCut = (v.people || []).filter(p => p.time?.out).length;
  const famBadge = famCount ? t(famCut ? [`${famCount} μέλη · ${famCut} εκτός χρόνου`, `${famCount} members · ${famCut} time up`] : [`${famCount} ${famCount === 1 ? 'μέλος' : 'μέλη'}`, `${famCount} ${famCount === 1 ? 'member' : 'members'}`]) : t(['Πρόσθεσε μέλη', 'Add family']);
  const nowSummary = c ? [manCut ? t([`${manCut} χειροκίνητα`, `${manCut} manual`]) : '', schCut ? t([`${schCut} από πρόγραμμα`, `${schCut} by schedule`]) : ''].filter(Boolean).join(' · ') : t(['Όλες ανοιχτές', 'All online']);

  put1($('#master'), `<div class="master-card ${quiet ? 'is-quiet' : ''}"><div class="master-top">
    <div><div class="master-kicker">${I.wifi} ${esc(t(T.all))}</div><h1 id="headline">${esc(headline)}</h1>
    <p class="master-sub">${esc(subParts)}</p></div>
    ${whole && switchable.length ? `<button class="rocker" type="button" role="switch" aria-checked="${!quiet}" aria-label="${esc(t(T.all))}" data-all><i></i></button>` : ''}</div>
    ${whole ? `<div class="now-strip" aria-label="${esc(t(['Τώρα, Επόμενο, Οικογένεια', 'Now, Next, Family']))}">
      <button class="ns-item" type="button" data-tab="devices"><em>${esc(t(['Τώρα', 'Now']))}</em><b>${esc(nowSummary)}</b></button>
      <button class="ns-item" type="button" data-tab="schedules"><em>${esc(t(['Επόμενο', 'Next']))}</em><b>${esc(nextBadge)}</b></button>
      <button class="ns-item" type="button" data-jump-fam><em>${esc(t(['Οικογένεια', 'Family']))}</em><b>${esc(famBadge)}</b></button>
    </div>` : ''}
    ${whole && can.length ? `<div class="master-acts">
      <button type="button" data-batch>${I.devices} ${esc(t(['Επιλογή συσκευών', 'Select devices']))}</button>
      ${k ? `<button type="button" data-timers aria-expanded="${showTimers}">${I.clock} ${esc(t(['Παύση για λίγο', 'Timed pause']))}</button>` : ''}
    </div>` : ''}
    ${whole && k && showTimers ? `<div class="master-timers"><span>${esc(t(['Παύση για όλο το σπίτι', 'Pause the whole house']))}</span>${[30,60,120,'morning'].map((m,i) => `<button class="mt-pill" type="button" data-all-m="${m}">${esc(t([['30λ','30m'],['1 ώρα','1h'],['2 ώρες','2h'],['Ως 07:00','Until 07:00']][i]))}</button>`).join('')}</div>` : ''}</div>`);

  put1($('#next'), whole ? nextCard(v) : '');
  { const g = guide.card(whole); put1($('#guide'), g || (whole ? settings.readyLine(v) : '')); } guide.live();
  fam.paint(whole);

  // Rooms: the switch of a room closes everyone in it, also those who are out right now, until it is opened again.
  const RS = roomIds().map(roomState).filter(R => R.can.length || R.locked);
  put1($('#rooms'), ready() && RS.length ? `<div class="sec-head"><h2>${esc(t(['Δωμάτια', 'Rooms']))}</h2><button class="sec-add" type="button" data-set="rooms">${I.edit} ${esc(t(['Αλλαγή', 'Edit']))}</button></div><div class="rooms-grid">${RS.map(R => {
    const n = t(ROOM[R.r]), shut = R.can.length && !R.open;
    return `<div class="rm-card ${shut ? 'is-cut' : ''} ${R.here ? 'is-on' : ''}"><button class="rm-open" type="button" data-room-focus="${R.r}"><b>${esc(n)}</b><span>${esc(R.can.length ? t(roomText(R)) : t(R.locked === 1 ? ['1 συσκευή στο Deco', '1 device on the Deco'] : [`${R.locked} συσκευές στο Deco`, `${R.locked} devices on the Deco`]))}</span></button>${R.can.length && whole ? `<button class="sw big ${R.busy ? 'busy' : ''}" type="button" role="switch" aria-checked="${!!R.open}" data-roomcut="${R.r}" aria-label="${esc(t(['Ίντερνετ στο δωμάτιο: ', 'Internet in the room: ']) + n)}"></button>` : lockBtn(n)}</div>`;
  }).join('')}</div>` : '');

  // One-tap scenes
  const scenes = v.scenes || [];
  put1($('#scenes'), whole && scenes.length ? `<div class="sec-head"><h2>${esc(t(['Με ένα πάτημα', 'One-tap scenes']))}</h2><button class="sec-add" type="button" data-scene-new>${I.plus} ${esc(t(['Νέο κουμπί', 'New button']))}</button></div><div class="scenes-grid">${scenes.map(sc => `<article class="scene-btn sc-${esc(sc.color || 'brick')} ${v.activeScene === sc.id ? 'is-active' : ''}">
    <button class="scene-run" type="button" data-scene="${esc(sc.id)}" aria-label="${esc(t(['Εκτέλεση: ', 'Run: '])+t(sc.name))}" title="${esc(sc.desc ? t(sc.desc) : t(sc.name))}"><span class="sc-ico">${ico(sc.icon)}</span><span><b>${esc(t(sc.name))}</b><small>${esc(sceneTime(sc))}</small></span></button>
    <button class="sc-edit" type="button" data-scene-edit="${esc(sc.id)}" aria-label="${esc(t(['Επεξεργασία: ', 'Edit: '])+t(sc.name))}">${I.edit}</button>
    <button class="sc-rehearse" type="button" data-scene-preview="${esc(sc.id)}" aria-label="${esc(t(['Προεπισκόπηση: ', 'Preview: '])+t(sc.name))}">${esc(t(['Προεπισκόπηση', 'Preview']))} <span aria-hidden="true">→</span></button></article>`).join('')}</div>` : '');

  // Quick Category Switches
  const G = [
    ['tvs', d => d.kind === 'tv' || d.kind === 'box', 'tv'],
    ['phones', d => d.kind === 'phone' || d.kind === 'tablet', 'phone'],
    ['games', d => d.kind === 'console', 'console'],
    ['computers', d => d.kind === 'computer', 'computer'],
    ['smart', d => d.kind === 'speaker' || d.kind === 'thing' || d.kind === 'camera', 'speaker'],
  ].map(([id, f, a]) => ({ id, a, l: can.filter(d => !d.protected && f(d) && lives(d)) })).filter(g => g.l.length);
  paint.groups = G;
  $('#moreGroups').hidden = !whole || !G.length;
  put1($('#moreGroups summary'), esc(t(['Διακόπτες ανά είδος συσκευής', 'Switches by device type'])));
  put1($('#groups'), whole && G.length ? `<div class="groups">` + G.map(g => {
    const o = g.l.filter(isOn).length, w = g.l.some(d => busy.has(d.id));
    return `<button class="group ${o ? 'is-on' : ''}" type="button" aria-pressed="${!!o}" data-group="${g.id}"><span class="${o ? 'on' : 'cut'} k-${g.a}">${art(g.l[0]?.art || g.a)}</span><b>${esc(t(T[g.id]))}</b><span>${esc(w ? '…' : t(o ? (o === g.l.length ? ['Ανοιχτά', 'Open'] : [`${o} από ${g.l.length} ανοιχτά`, `${o} of ${g.l.length} open`]) : ['Κλειστά', 'Closed']))}</span></button>`;
  }).join('') + '</div>' : '');

  // Device identification prompt (when unnamed phones exist)
  const dumb = near.filter(d => d.guess && usable(d)), mine = !v.local && dumb.find(d => d.id === v.mine);
  put1($('#who'), mine
    ? `<div class="ask"><div><h2>${esc(t(['Πώς το λένε αυτό το κινητό;', 'What is this phone called?']))}</h2><p>${esc(t(['Γράψ’ το μία φορά και θα το βλέπουν όλοι.', 'Name it once and everyone sees it.']))}</p></div><button class="btn" type="button" data-card="${mine.id}">${esc(t(['Δώσε όνομα', 'Name it']))}</button></div>`
    : whole && dumb.length && activeTab === 'devices' && !$('#guide').firstChild
      ? `<div class="ask"><div><h2>${esc(t(dumb.length === 1 ? ['1 άγνωστη συσκευή στο Wi-Fi', '1 unnamed device on Wi-Fi'] : [`${dumb.length} άγνωστες συσκευές στο Wi-Fi`, `${dumb.length} unnamed devices on Wi-Fi`]))}</h2><p>${esc(t(['Τα κινητά κρύβουν το όνομά τους. Τα βρίσκουμε μαζί σε 1 λεπτό.', 'Phones hide their name. Identify them one by one in a minute.']))}</p></div><button class="btn quiet" type="button" data-do="find">${esc(t(['Βρες ποιο είναι ποιο', 'Find which is which']))}</button></div>`
      : '');

  // The four places. On the phone they sit at the bottom, under the thumb.
  put1($('#nav'), [
    ['home', I.home, T.tabHome, (v.asks?.length || 0) + newDevs.length],
    ['devices', I.devices, T.tabDevices, 0],
    ['schedules', I.cal, T.tabSchedules, 0],
    ['router', I.gear, T.tabRouter, v.update?.found ? 1 : 0],
  ].map(([id, ic, lbl, cnt]) => `<button type="button" data-tab="${id}" ${activeTab === id ? 'aria-current="page"' : ''}>${ic}<span>${esc(t(lbl))}</span>${cnt ? `<span class="nav-badge">${cnt}</span>` : ''}</button>`).join(''));

  // Active Tab Workspace
  document.body.dataset.at = activeTab;
  order.paint(whole && can.length > 0);
  paintWorkspace(v, dev, can, near, far, whole);

  // Footer
  put1($('#foot'), `<p>${esc(t(v.demo ? ['Δοκιμαστικό σπίτι με φανταστικές συσκευές και μετρήσεις.', 'Demo home with simulated devices and measurements.'] : ['Οι κωδικοί και τα ονόματα των συσκευών μένουν στο σπίτι.', 'Passwords and device names stay at home.']))}</p>`);

  if (openId) cardLive();
  if (!pop.hidden) renderPop();
}

// What comes next, all in one place: timers, schedules and the time of the children, each with the one press that changes it.
function nextCard(v) {
  const l = comes(v), top = nextCard.all ? l : l.slice(0, 2), b = (attr, p, c = '') => `<button class="mini-btn ${c}" type="button" ${attr}>${esc(t(p))}</button>`, half = '+30' + (L ? 'm' : 'λ');
  const hint = v.hint && v.hint.ids.some(id => v.devices.some(d => d.id === id)) ? v.hint : null, who = hint && nameOf(hint.ids.filter(id => v.devices.some(d => d.id === id)));
  const tip = hint ? `<div class="alert-card hint-card"><div class="alert-head"><span class="alert-ico">${I.spark}</span><div><b>${esc(t([`Να το κάνω μόνο μου;`, `Shall I do this for you?`]))}</b><small>${esc(t([`Τις ${hint.days} από τις τελευταίες μέρες έκλεισες γύρω στις ${hint.start}: ${who[0]}.`, `On ${hint.days} of the last days you closed ${who[1]} around ${hint.start}.`]))}</small></div></div><div class="alert-btns"><button class="btn" type="button" data-hint="yes">${esc(t([`Κάθε μέρα ${hint.start} – ${hint.end}`, `Every day ${hint.start} – ${hint.end}`]))}</button><button class="mini-btn" type="button" data-hint="no">${esc(t(['Όχι, ευχαριστώ', 'No, thanks']))}</button></div></div>` : '';
  if (!l.length) return tip;
  return tip + `<div class="sec-head"><h2>${esc(t(['Τι ακολουθεί', 'Coming up']))}</h2>${l.length > 2 ? `<button class="sec-add" type="button" data-next-all>${esc(t(nextCard.all ? ['Λιγότερα', 'Less'] : [`Όλα (${l.length})`, `All (${l.length})`]))}</button>` : ''}</div><ol class="next">${top.map(o => {
    const ids = o.ids.join(' '), acts = o.kind === 'open' ? b(`data-ext="${ids}" data-add="30"`, [half, half]) + b(`data-open-now="${ids}"`, ['Άνοιξε', 'Open'], 'mint')
      : o.kind === 'back' ? b(`data-ext="${ids}" data-add="30"`, [half, half]) + b(`data-stay="${ids}"`, ['Μείνε ανοιχτό', 'Stay open'])
      : o.kind === 'close' ? b(`data-ext="${ids}" data-add="30"`, [half, half]) + b(`data-stay="${ids}"`, ['Ακύρωση', 'Cancel'])
      : o.kind === 'sched' ? b(`data-tonight="${esc(o.sid)}" data-more="30"`, [half, half]) + (o.shift ? b(`data-tonight="${esc(o.sid)}" data-clear`, ['Όπως πάντα', 'As usual']) : b(`data-tonight="${esc(o.sid)}" data-skip`, ['Όχι απόψε', 'Not this time']))
      : o.kind === 'sched-end' ? b(`data-tonight="${esc(o.sid)}" data-more="30"`, [`Άνοιξε ${half}`, `Open ${half}`]) + b(`data-tonight="${esc(o.sid)}" data-skip`, ['Άνοιξε', 'Open'], 'mint')
      : o.kind === 'sched-skip' ? b(`data-tonight="${esc(o.sid)}" data-clear`, ['Βάλ’ το πάλι', 'Bring it back']) : b(`data-give="${esc(o.pid)}" data-min="30"`, [half, half]);
    return `<li class="nx nx-${o.kind}"><time>${o.about ? '~' : ''}${esc(clock(o.at))}</time><div><b>${esc(t(LINE[o.kind](o.names)))}</b><small data-in="${o.at}">${esc(inText(o.at))}</small></div><span class="nx-acts">${acts}</span></li>`;
  }).join('')}</ol>`;
}
const inText = at => { const m = Math.max(1, Math.ceil((at - Date.now()) / 60000)); return t(m < 60 ? [m === 1 ? 'σε 1 λεπτό' : `σε ${m} λεπτά`, `in ${m} min`] : [`σε ${Math.floor(m / 60)}ω${m % 60 ? ` ${m % 60}λ` : ''}`, `in ${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`]); };

const sceneTime = sc => sc.mode === 'open' ? t(['Ανοίγει', 'Opens']) : sc.untilHour != null ? t([`Ως ${String(sc.untilHour).padStart(2, '0')}:00`, `Until ${String(sc.untilHour).padStart(2, '0')}:00`]) : sc.minutes ? (sc.minutes % 60 ? t([`${sc.minutes} λεπτά`, `${sc.minutes} min`]) : t([sc.minutes === 60 ? '1 ώρα' : `${sc.minutes / 60} ώρες`, sc.minutes === 60 ? '1 hour' : `${sc.minutes / 60} hours`])) : t(['Ώσπου να ανοίξει', 'Until opened']);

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
      ws.innerHTML = `<div class="toolbar"><div class="search-box">${I.search}<input id="searchIn" type="search" autocomplete="off" spellcheck="false"><button class="search-clear" id="searchClr" type="button" hidden aria-label="${esc(t(['Καθάρισε', 'Clear']))}">${I.x}</button></div><div class="filter-row" id="filters"></div><div id="usageTools"></div></div><div id="list"></div>`;
      const sin = $('#searchIn');
      sin.value = searchTerm;
      sin.oninput = () => { searchTerm = sin.value; $('#searchClr').hidden = !searchTerm; paint(); };
      $('#searchClr').onclick = () => { searchTerm = ''; sin.value = ''; $('#searchClr').hidden = true; sin.focus(); paint(); };
      if (!ws.__filterBound) { ws.__filterBound = true; ws.addEventListener('change', e => { if (e.target.id === 'deviceFilter') { filterStatus = e.target.value; paint(); } }); }
    }
    const sin = $('#searchIn');
    if (sin) {
      if (sin.value !== searchTerm) sin.value = searchTerm;
      sin.ariaLabel = t(['Αναζήτηση συσκευής', 'Search devices']); sin.placeholder = t(matchMedia('(pointer:fine)').matches ? ['Αναζήτηση συσκευής, δωματίου, IP… (πάτα /)', 'Search device, room, IP… (press /)'] : ['Αναζήτηση', 'Search']);
      $('#searchClr').hidden = !searchTerm;
    }

    // Filters + group-by pills
    const cutCnt = near.filter(d => !isOn(d)).length, onCnt = near.filter(d => isOn(d) && d.online).length;
    const grpOpts = [['room', T.byRoom], ...(v.people?.length ? [['people', T.byPeople]] : []), ...(flow() ? [['use', T.byUse]] : [])];
    if (!grpOpts.some(x => x[0] === by)) by = 'room';
    const statuses = [
      ['all', t(['Όλες', 'All']) + ` (${dev.length})`],
      ['on', t(['Ενεργές', 'Online']) + ` (${onCnt})`],
      ['cut', t(['Σε παύση', 'Paused']) + ` (${cutCnt})`],
    ];
    put1($('#filters'), `<select id="deviceFilter" aria-label="${esc(t(['Κατάσταση συσκευής', 'Device status']))}">${statuses.map(([id, lbl]) => `<option value="${id}" ${filterStatus === id ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select>` +
      grpOpts.map(([id, lbl]) => `<button class="fpill" type="button" data-by="${id}" aria-pressed="${by === id}">${esc(t(lbl))}</button>`).join(''));

    const people = v.people || [];
    // Apply search + status filter
    const needle = flat(searchTerm);
    const matches = d => {
      if (filterStatus === 'on' && (!isOn(d) || !d.online)) return false;
      if (filterStatus === 'cut' && isOn(d)) return false;
      if (!needle) return true;
      const own = d.owner && personOf(d.owner)?.name || '';
      const hay = flat(`${d.name.join(' ')} ${d.maker} ${d.model} ${d.ip} ${d.id} ${(ROOM[d.room] || []).join(' ')} ${(KIND[d.kind] || []).join(' ')} ${own} ${d.note || ''}`);
      return needle.split(' ').every(w => hay.includes(w));
    };
    const visNear = near.filter(matches), visFar = far.filter(matches);
    if (!use()) put1($('#usageTools'), '');

    const g = [];
    if (use()) {
      const score = d => totals ? d.today : !down && available(d) ? d.down + d.up : -1;
      const l = [...visNear].sort((a, b) => score(b) - score(a));
      const info = t(totals ? ['Δεδομένα που κατέγραψε σήμερα ο Διακόπτης.', 'Data observed by Homeswitch today.'] : ['Τρέχουσα χρήση όπου το router δίνει στοιχεία.', 'Current traffic where the router provides readings.']);
      put1($('#usageTools'), `<div class="usage-tools"><div class="mini-seg">${[['Τώρα', 'Now'], ['Σήμερα', 'Today']].map((p, i) => `<button type="button" data-totals="${i}" aria-pressed="${!!i === totals}">${esc(t(p))}</button>`).join('')}</div>
        <button type="button" data-speed>${I.activity} Speed test</button></div><p class="small">${esc(info)}</p>`);
      if (l.length) g.push({ key: 'use', head: '', list: l, max: Math.max(0, score(l[0])) });
    } else if (by === 'people' && people.length) {
      for (const p of people) {
        const l = visNear.filter(d => d.owner === p.id);
        if (!l.length) continue;
        const u = v.devices.filter(d => usable(d) && !d.protected && d.owner === p.id && lives(d)), o = u.some(isOn);
        g.push({ key: 'per-' + p.id, list: l, head: `<span class="p-av p-${esc(p.color || 'gold')}" style="width:24px;height:24px;font-size:12px">${esc(p.name.slice(0, 1).toUpperCase())}</span><span>${esc(p.name)}</span><span class="rm-cnt">${l.filter(isOn).length}/${l.length}</span><span class="sp"></span>${whole && u.length ? `<button type="button" data-pcut="${esc(p.id)}">${esc(t(o ? T.cutRoom : T.openRoom))}</button>` : ''}` });
      }
      const rest = visNear.filter(d => !d.owner || !people.some(p => p.id === d.owner));
      if (rest.length) g.push({ key: 'per-other', list: rest, head: `<span>${esc(t(['Κοινές συσκευές', 'Shared devices']))}</span><span class="rm-cnt">${rest.length}</span><span class="sp"></span>` });
    } else {
      for (const r of roomIds()) {
        const l = visNear.filter(d => d.room === r);
        if (!l.length) continue;
        const u = roomState(r).can, o = u.some(isOn);
        g.push({ key: r, list: l, head: `<span>${esc(t(ROOM[r]))}</span><span class="rm-cnt">${l.filter(isOn).length}/${l.length}</span><span class="sp"></span>${whole && u.length > 1 ? `<button type="button" data-roomcut="${r}">${esc(t(o ? T.cutRoom : T.openRoom))}</button>` : ''}` });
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
    // Only for the next time: half an hour later, or not at all. The week stays as it is.
    const tonightRow = s => { const n = s.next; if (!s.enabled || !n) return ''; const b = (a, p) => `<button class="mini-btn" type="button" data-tonight="${esc(s.id)}" ${a}>${esc(t(p))}</button>`, half = '+30' + (L ? 'm' : 'λ'), d = new Date(n.start), when = d.toDateString() === new Date().toDateString() ? t(['Σήμερα ', 'Today ']) : d.toLocaleDateString(L ? 'en-GB' : 'el-GR', { weekday: 'long' }) + ' '; return `<div class="tonight"><span>${esc(s.activeNow ? t([`Ως τις ${clock(n.end)}`, `Until ${clock(n.end)}`]) : n.skip ? t(['Την επόμενη φορά δεν ισχύει', 'Skipped next time']) : when + clock(n.start) + (n.shift ? t([' μόνο αυτή τη φορά', ' this once']) : ''))}</span>${n.skip || n.shift ? b('data-clear', ['Όπως πάντα', 'As usual']) : ''}${n.skip ? '' : b('data-more="30"', s.activeNow ? [`Άνοιξε ${half}`, `Open ${half}`] : [half, half]) + b('data-skip', s.activeNow ? ['Άνοιξε για σήμερα', 'Open for today'] : ['Όχι αυτή τη φορά', 'Not this time'])}</div>`; };
    ws.__tab = 'schedules';
    const scheds = v.schedules || [];
    const describeTarget = tg => {
      if (!tg || tg.all) return t(['Όλο το σπίτι (εκτός προστατευμένων)', 'Whole house (except protected)']);
      const parts = [];
      if (tg.kinds?.length) parts.push(tg.kinds.map(k => t(KIND[k] || [k, k])).join(', '));
      if (tg.rooms?.length) parts.push(tg.rooms.map(r => t(ROOM[r] || [r, r])).join(', '));
      if (tg.people?.length) parts.push(tg.people.map(id => personOf(id)?.name || id).join(', '));
      if (tg.ids?.length) { const l = tg.ids.map(i => v.devices.find(d => d.id === i)).filter(Boolean); parts.push(l.length && l.length < 4 ? l.map(d => t(d.name)).join(', ') : t([`${tg.ids.length} συσκευές`, `${tg.ids.length} devices`])); }
      return parts.join(' · ') || t(['Καμία συσκευή', 'No device']);
    };
    const templates = [
      { id: 'tpl-kids', name: t(['Ύπνος παιδιών', 'Kids bedtime']), start: '22:00', end: '07:00', days: [0, 1, 2, 3, 4], target: { kinds: ['console', 'tablet', 'tv', 'box'] }, shutTvs: true },
      { id: 'tpl-study', name: t(['Ώρα διαβάσματος', 'Study hours']), start: '16:00', end: '18:00', days: [1, 2, 3, 4, 5], target: { kinds: ['console', 'tv', 'box'] }, shutTvs: true },
      { id: 'tpl-night', name: t(['Καληνύχτα όλο το σπίτι', 'Whole house sleep']), start: '23:30', end: '07:00', days: [0, 1, 2, 3, 4, 5, 6], target: { all: true }, shutTvs: true },
    ];
    paintWorkspace.templates = templates;
    put1(ws, `${v.local && !v.demo && v.autostart === false && scheds.some(s => s.enabled) ? `<div class="note-run"><span>${esc(t(['Τα προγράμματα τρέχουν όσο ο Διακόπτης είναι ανοιχτός σε αυτόν τον υπολογιστή.', 'Schedules run while Homeswitch is open on this computer.']))}</span><button class="mini-btn" type="button" data-autostart>${esc(t(['Να ξεκινάει με τα Windows', 'Start with Windows']))}</button></div>` : ''}${planner.rhythm(scheds, dev)}<div class="sec-head"><h2>${esc(t(['Ωράρια παύσης', 'Pause schedules']))}</h2><button class="sec-add" type="button" data-sched-new>${I.plus} ${esc(t(['Νέο πρόγραμμα', 'New schedule']))}</button></div>
      <div class="sched-list">${scheds.length ? scheds.map(s => planner.card(s, describeTarget(s.target), tonightRow(s))).join('') :
        `<div class="empty-state"><b>${esc(t(['Πότε να κάνει παύση το ίντερνετ;', 'When should the internet pause?']))}</b><span>${esc(t(['Διάλεξε ένα παράδειγμα και προσάρμοσέ το στο σπίτι σου.', 'Pick a template and adjust it for your home.']))}</span></div>`}</div>
      <div class="sec-head" style="margin-top:18px"><h2>${esc(t(['Ξεκίνα από ένα παράδειγμα', 'Start from a template']))}</h2></div>
      <div class="tpl-grid">${templates.map(tp => `<button class="tpl-btn" type="button" data-sched-tpl="${tp.id}"><div><b>${esc(tp.name)}</b><small>${esc(tp.start)} – ${esc(tp.end)} · ${esc(describeTarget(tp.target))}</small></div><span class="sec-add">${I.next}</span></button>`).join('')}</div>`);
    return;
  }

  if (activeTab === 'router') {
    ws.__tab = 'router';
    put1(ws, settings.html(v, dev, ready()));
  }
  if (activeTab === 'home') { ws.__tab = 'home'; put1(ws, ''); }
}

const whyWrong = (target = 'primary') => {
  const deco = target === 'mesh' || view.router.kind === 'deco', two = deco && view.router.found && view.router.kind !== 'deco', page = target === 'mesh' ? view.mesh?.page : view.router.page, li = ([a, b]) => `<li><b>${esc(t(a))}</b> ${esc(t(b))}</li>`;
  return `<h3>${esc(t(['Είσαι σίγουρος ότι είναι σωστός; Τότε φταίει ένα από αυτά:', 'Sure it is right? Check these:']))}</h3><ol class="why">${makeOf(deco ? 'deco' : view.router.kind).why.map(li).join('')}${deco ? li([['Δεν τον θυμάσαι;', 'Forgot it?'], ['Αποσυνδέσου από την εφαρμογή Deco, πάτα «Ξέχασα τον κωδικό» και βάλε καινούριο. Το Wi-Fi και ο κωδικός του δεν αλλάζουν, κανείς στο σπίτι δεν αποσυνδέεται.', 'Sign out of the Deco app, tap “Forgot password” and set a new one. The Wi-Fi and its password stay the same, nobody at home is disconnected.']]) : ''}${two ? li([['Γίνεται και χωρίς κωδικό.', 'It also works without one.'], ['Στην εφαρμογή Deco: More → Advanced → Operation Mode → Access Point. Τότε όλες οι συσκευές φαίνονται στο κεντρικό router. Το Wi-Fi κόβεται για λίγα λεπτά όσο αλλάζει.', 'In the Deco app: More → Advanced → Operation Mode → Access Point. Then the main router sees every device. The Wi-Fi drops for a few minutes while it changes.']]) : ''}</ol>${page ? `<a class="btn quiet" href="${esc(page)}" target="_blank" rel="noreferrer">${esc(t(['Δοκίμασέ τον στη σελίδα του router', 'Try it on the router page']))}</a>` : ''}`;
};

/* ---- modal sheet & editors ---- */
const sheet = $('#sheet'), shut = () => { if (sheet.open) sheet.close(); };
let pendingReload = false, lastTrigger = null;
const restoreFocus = (el, sel) => {
  requestAnimationFrame(() => {
    if (sheet.open) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const target = (el && el.isConnected && el.offsetParent !== null) ? el : (sel ? document.querySelector(sel) : null);
    target?.focus?.({ preventScroll: true });
  });
};
sheet.addEventListener('close', () => {
  if (sheet.__pair) { wire.act('pairStop', { id: sheet.__pair }).catch(() => {}); sheet.__pair = null; }
  if ($('#toast').parentNode === sheet) document.body.append($('#toast')); openId = null; hunt = null; house.pick(null); fam.closed(); guide.closed(); settings.closed(); phones.closed();
  const backEl = sheet.__backEl, backSel = sheet.__backSel; sheet.__backEl = null; sheet.__backSel = '';
  restoreFocus(backEl, backSel);
  if (pendingReload) setTimeout(() => { if (pendingReload && !hasUnsavedWork()) { pendingReload = false; location.reload(); } }, 0);
});
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-x]')) shut(); });
const show = html => {
  if (!sheet.open) {
    const fromPop = !pop.hidden && popTarget && $(`#house [data-id="${popTarget.id}"], #house [data-room-btn="${popTarget.id}"]`);
    const active = document.activeElement && document.activeElement !== document.body && !sheet.contains(document.activeElement) ? document.activeElement : null;
    const opener = fromPop || active || (lastTrigger && lastTrigger.isConnected && !sheet.contains(lastTrigger) ? lastTrigger : null);
    sheet.__backEl = opener;
    sheet.__backSel = markOf(opener);
  }
  closePop(); tip.hidden = true; fam.closed();
  const el = $('#toast'), on = el.parentNode === sheet;
  // A way back stays within reach, in one line. A plain message has been read by now.
  if (on) el.remove(); else if (!sheet.open) { if (el.querySelector('.undo')) el.querySelector('.later')?.remove(); else el.hidden = true; }
  sheet.innerHTML = `<div class="sheet">${html}</div>`;
  if (!sheet.open) sheet.showModal();
  if (on || !el.hidden) sheet.append(el);
  sheet.scrollTop = 0;
};
$('#toast').addEventListener('click', e => { if (!e.target.closest('button')) $('#toast').hidden = true; });
addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
const xBtn = () => `<button class="x" type="button" data-x aria-label="${esc(t(T.close))}">${I.x}</button>`;
const tools = { t, esc, I, art, ROOM, KIND, show: h => show(h), xBtn, say, toast, wrong, toggle, put1, usable, isOn, lives, clock, status, view: () => view, wire: () => wire, wifiOnly: () => phone(), repaint: () => { if (view) paint(); } };
const phones = makePhones(tools); tools.phones = phones;
Object.assign(tools, { lang: () => L, theme: () => themeMode, put: (...a) => put(...a), openFor: (...a) => openFor(...a), closeIn: (...a) => closeIn(...a), plan: s => plan(s), remText, scene: id => runScene(id), give: (id, m) => fam.give(id, m), openSpeed: () => traffic.open() });
const traffic = makeTraffic(tools);
const fam = makeFamily(tools), guide = makeGuide(tools), order = makeOrder(tools), settings = makeSettings(tools);
// Another place on the screen starts from its top.
function tabTo(id) {
  tip.hidden = true;
  const was = activeTab; activeTab = id; if (id !== 'home') expandedMap = false; paint();
  if (innerWidth >= 1020) { if (was !== id) $('#panel').scrollTop = 0; } else scrollTo({ top: 0, behavior: 'instant' });
}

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
    <div class="flow" id="cFlow"></div>
    <div id="cLater"></div>
    ${usable(d) && !d.protected ? `<button class="btn quiet" type="button" data-schedule-device="${d.id}">${I.cal} ${esc(t(['Ωράριο για τη συσκευή', 'Schedule this device']))}</button>` : ''}
    ${usable(d) ? `<div class="line"><div><b>${esc(t(['Προστατευμένη συσκευή', 'Protected device']))}</b><span>${esc(t(['Δεν κλείνει με «Όλο το σπίτι», «Καληνύχτα» ή προγράμματα.', 'Stays on with Whole House, Goodnight, and schedules.']))}</span></div><button class="sw" id="cProt" type="button" role="switch" aria-checked="${!!d.protected}" data-prot="${d.id}" aria-label="${esc(t(['Προστατευμένη', 'Protected']))}"></button></div>` : ''}
    <div id="cCount"></div>
    <div id="cStory"></div>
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
  cardLive(); story(id);
}

// The last seven days of one device: how long it was in use and what happened to it.
async function story(id) {
  const r = await wire.act('story', { id }).catch(() => null), el = sheet.querySelector('#cStory'); if (!r || !el || openId !== id) return;
  const timed = r.days.some(d => d.min), top = Math.max(...r.days.map(d => timed ? d.min : d.kb)), sum = r.days.reduce((a, d) => a + (timed ? d.min : d.kb), 0), WD = [['Κυρ', 'Sun'], ['Δευ', 'Mon'], ['Τρί', 'Tue'], ['Τετ', 'Wed'], ['Πέμ', 'Thu'], ['Παρ', 'Fri'], ['Σάβ', 'Sat']];
  const val = d => timed ? t(d.min < 60 ? [`${d.min}λ`, `${d.min}m`] : [`${Math.floor(d.min / 60)}ω${d.min % 60 ? ` ${d.min % 60}λ` : ''}`, `${Math.floor(d.min / 60)}h${d.min % 60 ? ` ${d.min % 60}m` : ''}`]) : d.kb ? amount(d.kb) : '0';
  if (!sum && !r.events.length) return;
  el.innerHTML = `<details class="story"><summary>${I.activity} ${esc(t(['Οι τελευταίες μέρες', 'The last days']))}${sum ? `<small>${esc(timed ? val({ min: sum }) : amount(sum))}</small>` : ''}</summary>${sum ? `<ol class="wk wk-dev">${r.days.map((d, i) => `<li class="${i === 6 ? 'is-today' : ''}" tabindex="0" aria-label="${esc(t(WD[d.w]) + ': ' + val(d))}" data-say="${esc(t(WD[d.w]) + ': ' + val(d))}"><span class="wk-col"><i style="height:${((timed ? d.min : d.kb) / top * 100).toFixed(1)}%">${(timed ? d.min : d.kb) === top ? `<em>${esc(val(d))}</em>` : ''}</i></span><small>${esc(i === 6 ? t(['Σήμερα', 'Today']) : t(WD[d.w]))}</small></li>`).join('')}</ol>` : ''}${r.events.length ? `<ul class="events">${r.events.map(e => `<li><time>${esc(new Date(e.at).toDateString() === new Date().toDateString() ? clock(e.at) : new Date(e.at).toLocaleDateString(L ? 'en-GB' : 'el-GR', { day: 'numeric', month: 'short' }) + ' ' + clock(e.at))}</time><span>${esc(t(e.text))}</span></li>`).join('')}</ul>` : ''}</details>`;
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
  // A child's school laptop, a watch, a speaker: theirs, but it does not eat up the time of the day.
  const own = d.owner && personOf(d.owner);
  put1(s('cCount'), own?.limit?.on && usable(d) ? `<div class="line"><div><b>${esc(t([`Μετράει στον χρόνο: ${own.name}`, `Counts in the time of ${own.name}`]))}</b><span>${esc(t(d.uncounted ? ['Όχι. Μένει ανοιχτή και όταν τελειώσει ο χρόνος.', 'No. It stays on when the time is over.'] : ['Ναι. Κλείνει όταν τελειώσει ο χρόνος.', 'Yes. It closes when the time is over.']))}</span></div><button class="sw" type="button" role="switch" aria-checked="${!d.uncounted}" data-count="${d.id}" aria-label="${esc(t(['Μετράει στον χρόνο', 'Counts in the time']))}"></button></div>` : '');

  put1(s('cNet'), usable(d)
    ? `<div class="line"><div><b>${esc(t(T.net))}</b><span>${esc(t(why({ ...d, blocked: !isOn(d) }, view, clock)))}</span></div>${toggle(d)}</div>`
    : `<p class="small">${esc(wrong({ error: d.behind ? 'behind' : 'self' }))}</p>${d.behind ? `<button class="btn" type="button" data-unlock>${I.lock} ${esc(t(['Σύνδεσε το Deco', 'Connect the Deco']))}</button>` : ''}`);

  put1(s('cPow'), d.power
    ? `<div class="line"><div><b>${esc(t(d.kind === 'tv' ? T.tvPower : T.boxPower))}</b><span>${esc(!d.power.paired ? t(['Θέλει μία φορά κωδικό από την οθόνη της.', 'Needs a one-time code from its screen.']) : d.power.state === 'on' ? t(['Αναμμένη. Πάτησε για να κλείσει.', 'On. Press to turn off.']) : d.power.state === 'off' ? t(['Κλειστή. Πάτησε για να ανάψει.', 'Off. Press to turn on.']) : t(['Δεν απαντά τώρα.', 'Not answering right now.']))}</span></div>${d.power.paired ? pwBtn(d) : `<button class="btn" type="button" data-pw="${d.id}">${esc(t(['Σύνδεση', 'Connect']))}</button>`}</div>`
    : '');

  const picks = (act, l) => `<div class="picks">${l.map(([n, m]) => `<button type="button" data-time="${act}" data-id="${d.id}" data-m="${m}">${esc(t(n))}</button>`).join('')}</div>`, P10 = [['10λ', '10m'], 10], P15 = [['15λ', '15m'], 15], P30 = [['30λ', '30m'], 30], P60 = [['1 ώρα', '1h'], 60], P120 = [['2 ώρες', '2h'], 120], AM = [['Ως 07:00', 'Until 07:00'], 'morning'], h3 = p => `<h3>${esc(t(p))}</h3>`, half = '+30' + (L ? 'm' : 'λ');
  put1(s('cLater'), !usable(d) || !ready() ? '' : d.blocked
    ? h3(['Άνοιξέ το μόνο για', 'Open it only for']) + picks('open', [P15, P30, P60, P120]) + h3(d.until ? ['Ανοίγει μόνο του', 'Opens by itself'] : ['Να ανοίξει μόνο του σε', 'Open by itself in']) + (d.until ? `<div class="picks"><button type="button" data-ext="${d.id}" data-add="30">${half}</button><button type="button" data-ext="${d.id}" data-add="0">${esc(t(['Μέχρι να το ανοίξω εγώ', 'Until I open it']))}</button></div>` : picks('cut', [P30, P60, P120, [['Στις 07:00', 'At 07:00'], 'morning']]))
    : d.end?.at > Date.now() ? h3(d.end.free ? ['Κλείνει πάλι μόνο του', 'Closes again by itself'] : ['Κλείνει μόνο του', 'Closes by itself']) + `<div class="picks"><button type="button" data-ext="${d.id}" data-add="30">${half}</button><button type="button" data-stay="${d.id}">${esc(t(['Να μείνει ανοιχτό', 'Leave it open']))}</button></div>`
    : h3(['Κλείσε μόνο για', 'Close only for']) + picks('cut', [P15, P30, P60, P120, AM]) + h3(['Κλείσε σε λίγο', 'Close in a while']) + picks('in', [P10, P30, P60]));

  s('cFlow').hidden = d.kind === 'router';
  if (!s('cFlow').hidden) put1(s('cFlow'), traffic.card(d, amount, down));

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

/* ---- which devices: the same choice for buttons and schedules ---- */
const scopeOf = tg => tg.all ? 'all' : tg.rooms?.length ? 'rooms' : tg.people?.length ? 'people' : tg.ids ? 'ids' : 'kinds';
const scopeHtml = (id, tg) => `<div class="field"><label for="${id}">${esc(t(['Σε ποιες συσκευές;', 'Which devices?']))}</label><select id="${id}">${[['all', ['Όλο το σπίτι (εκτός προστατευμένων)', 'Whole house (except protected)']], ['kinds', ['Ανά είδος (TV, κινητά, παιχνίδια…)', 'By kind (TVs, phones, games…)']], ['rooms', ['Ανά δωμάτιο', 'By room']], ...(view.people?.length ? [['people', ['Ανά μέλος οικογένειας', 'By family member']]] : []), ['ids', ['Συγκεκριμένες συσκευές', 'Particular devices']]].map(([v, n]) => `<option value="${v}" ${scopeOf(tg) === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></div><div id="${id}Pick"></div>`;
function scopeLive(id, tg) {
  const sel = $('#' + id), draw = () => {
    const k = sel.value, on = new Set(tg[k] || []), l = k === 'kinds' ? Object.keys(KIND).filter(v => v !== 'router').map(v => [v, t(KIND[v])]) : k === 'rooms' ? Object.entries(ROOM).map(([v, n]) => [v, t(n)]) : k === 'people' ? view.people.map(p => [p.id, p.name]) : k === 'ids' ? view.devices.filter(d => usable(d) && !d.twin && (lives(d) || on.has(d.id))).map(d => [d.id, t(d.name)]) : [];
    $('#' + id + 'Pick').innerHTML = l.length ? `<div class="chk-grid">${l.map(([v, n]) => `<label class="chk-pill"><input type="checkbox" name="${id}" value="${esc(v)}" ${on.has(v) ? 'checked' : ''}>${esc(n)}</label>`).join('')}</div>` : '';
  };
  sel.onchange = draw; draw();
  return () => { const k = sel.value, vals = [...sheet.querySelectorAll(`input[name=${id}]:checked`)].map(i => i.value); return k === 'all' ? { all: true } : vals.length ? { [k]: vals } : null; };
}

/* ---- Scene Editor Modal ---- */
function sceneModal(id) {
  openId = null;
  const ex = id ? view.scenes.find(s => s.id === id) : null;
  const tg = ex?.target || { kinds: ['tv', 'console'] };
  show(`<header class="plain"><div><h2>${esc(t(ex ? ['Επεξεργασία κουμπιού', 'Edit one-tap button'] : ['Νέο γρήγορο κουμπί', 'New one-tap button']))}</h2></div>${xBtn()}</header>
    <form id="scForm" class="sheet" style="padding:0">
      <div class="field"><label for="scName">${esc(t(['Όνομα κουμπιού', 'Button name']))}</label><input id="scName" maxlength="36" required value="${esc(ex ? t(ex.name) : '')}" placeholder="${esc(t(['π.χ. Κλείσε Σαλόνι', 'e.g. Kids pause']))}"></div>
      <div class="two">
        <label class="field">${esc(t(['Ενέργεια', 'Action']))}<select id="scMode"><option value="cut" ${ex?.mode !== 'open' ? 'selected' : ''}>${esc(t(['Κλείσε το ίντερνετ', 'Cut internet']))}</option><option value="open" ${ex?.mode === 'open' ? 'selected' : ''}>${esc(t(['Άνοιξε το ίντερνετ', 'Open internet']))}</option></select></label>
        <label class="field">${esc(t(['Διάρκεια', 'Duration']))}<select id="scDur"><option value="0" ${!ex?.minutes && ex?.untilHour == null ? 'selected' : ''}>${esc(t(['Μόνιμα (χειροκίνητα)', 'Until opened manually']))}</option><option value="30" ${ex?.minutes === 30 ? 'selected' : ''}>30 ${esc(t(['λεπτά', 'minutes']))}</option><option value="60" ${ex?.minutes === 60 ? 'selected' : ''}>1 ${esc(t(['ώρα', 'hour']))}</option><option value="120" ${ex?.minutes === 120 ? 'selected' : ''}>2 ${esc(t(['ώρες', 'hours']))}</option><option value="morning" ${ex?.untilHour != null ? 'selected' : ''}>${esc(t(['Ως τις 07:00', 'Until 07:00']))}</option></select></label>
      </div>
      <div class="two">
        <label class="field">${esc(t(['Εικονίδιο', 'Icon']))}<select id="scIcon">${[['zap', ['Κεραυνός', 'Bolt']], ['moon', ['Φεγγάρι', 'Moon']], ['book', ['Βιβλίο', 'Book']], ['utensils', ['Φαγητό', 'Meal']], ['sun', ['Ήλιος', 'Sun']], ['shield', ['Ασπίδα', 'Shield']]].map(([v, n]) => `<option value="${v}" ${(ex?.icon || 'zap') === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>
        <label class="field">${esc(t(['Χρώμα', 'Color']))}<select id="scColor">${[['brick', ['Κόκκινο', 'Terracotta']], ['gold', ['Χρυσό', 'Gold']], ['sea', ['Θαλασσί', 'Sea']], ['indigo', ['Νυχτερινό', 'Indigo']], ['mint', ['Πράσινο', 'Mint']]].map(([v, n]) => `<option value="${v}" ${(ex?.color || 'brick') === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>
      </div>
      ${scopeHtml('scScope', tg)}
      <label class="check"><input type="checkbox" id="scTv" ${ex ? (ex.shutTvs ? 'checked' : '') : 'checked'}>${esc(t(['Κλείσε και τις συνδεδεμένες τηλεοράσεις', 'Also switch paired TVs off']))}</label>
      <button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button>
      ${ex && !ex.builtin ? `<button class="btn danger" type="button" id="scDel">${I.trash} ${esc(t(['Διαγραφή κουμπιού', 'Delete button']))}</button>` : ''}
    </form>`);

  const target = scopeLive('scScope', tg);
  const syncMode = () => { const op = $('#scMode').value === 'open'; $('#scDur').disabled = op; $('#scTv').disabled = op; };
  $('#scMode').onchange = syncMode; syncMode();

  sheet.querySelector('#scDel')?.addEventListener('click', async () => {
    try { await wire.act('deleteScene', { id: ex.id }); } catch (x) { return say(wrong(x)); }
    shut(); gone(t(ex.name), () => wire.act('saveScene', { scene: ex }));
  });
  sheet.querySelector('#scForm').onsubmit = async e => {
    e.preventDefault();
    const tgt = target(); if (!tgt) return say(t(['Διάλεξε τουλάχιστον ένα.', 'Pick at least one.']));
    const dur = $('#scDur').value, typed = $('#scName').value.trim();
    const scene = {
      id: ex?.id, builtin: ex?.builtin,
      name: ex && typed === t(ex.name) ? ex.name : typed,
      desc: ex?.desc && typed === t(ex.name) ? ex.desc : undefined,
      icon: $('#scIcon').value, color: $('#scColor').value,
      mode: $('#scMode').value, target: tgt,
      minutes: dur === 'morning' ? 0 : Number(dur) || 0,
      untilHour: dur === 'morning' ? 7 : undefined,
      shutTvs: $('#scTv').checked,
    };
    try { await wire.act('saveScene', { scene }); shut(); say(t(['Το κουμπί αποθηκεύτηκε!', 'Button saved!'])); } catch (x) { say(wrong(x)); }
  };
}

/* ---- Schedule Editor Modal ---- */
const planner = makePlanner(tools, { scopeHtml, scopeLive, shut });
function scheduleModal(id, draft) {
  openId = null;
  planner.edit(id, draft);
}

// The list stays still while choosing devices, even if a router reports new rates.
// Check the selection against the latest state before sending a single batch.
function batchModal() {
  openId = null;
  const eligible = d => usable(d) && !d.twin && !d.protected && d.id !== view.mine && !d.guardBlocked && lives(d);
  const list = view.devices.filter(eligible).sort((a, b) => Number(b.online) - Number(a.online));
  show(`<header class="plain"><div><h2>${esc(t(['Επιλογή συσκευών', 'Select devices']))}</h2>
    <p>${esc(t(['Παύση μόνο στο ίντερνετ του σπιτιού. Τοπικό δίκτυο και δεδομένα κινητής μπορεί να παραμένουν διαθέσιμα.', 'Pause home internet on selected devices. Local network access and cellular data may still work.']))}</p></div>${xBtn()}</header>
    <form id="batchForm">
      <div class="mini-seg"><button type="button" data-mode="pause">${esc(t(['Παύση', 'Pause']))}</button>
        <button type="button" data-mode="resume">${esc(t(['Επαναφορά', 'Resume']))}</button></div>
      <label class="field" id="batchTime">${esc(t(['Για πόσο;', 'For how long?']))}
        <select>${[[15, ['15 λεπτά', '15 minutes']], [30, ['30 λεπτά', '30 minutes']], [60, ['1 ώρα', '1 hour']], [120, ['2 ώρες', '2 hours']], [0, ['Μέχρι να το ανοίξω', 'Until I resume']]].map(([m, label]) => `<option value="${m}" ${m === 30 ? 'selected' : ''}>${esc(t(label))}</option>`).join('')}</select>
      </label>
      <div class="batch-bar">${list.length > 5 ? `<div class="search-box">${I.search}<input id="batchSearch" type="search" autocomplete="off" enterkeyhint="search" aria-label="${esc(t(['Αναζήτηση συσκευής', 'Search devices']))}" placeholder="${esc(t(['Αναζήτηση', 'Search']))}"></div>` : '<span></span>'}<button class="mini-btn" type="button" id="batchAll"></button></div>
      <div class="batch-list">${list.map(d => `<label class="check" data-hay="${esc(flat(`${d.name.join(' ')} ${(ROOM[d.room] || []).join(' ')}`))}">
        <input type="checkbox" value="${esc(d.id)}">${art(d.art || d.kind)}<span>${esc(t(d.name))}<small>${esc([t(ROOM[d.room]), !d.online && !d.blocked ? t(['Εκτός σύνδεσης', 'Offline']) : ''].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>
      <p class="small" id="batchInfo" role="status"></p><button class="btn"></button>
    </form>`);
  const form = $('#batchForm'), inputs = [...form.querySelectorAll('input[type=checkbox]')], buttons = [...form.querySelectorAll('[data-mode]')];
  const submit = form.querySelector('.btn'), duration = form.querySelector('select'), toggleAll = $('#batchAll'), searchIn = $('#batchSearch');
  const selected = () => inputs.filter(c => c.checked).map(c => c.value);
  const visibleInputs = () => inputs.filter(c => !c.parentNode.hidden);
  let on = false;
  function filterRows() {
    const q = flat(searchIn?.value || '');
    inputs.forEach((c, i) => {
      const modeOk = !!list[i].blocked === on;
      const hayOk = !q || q.split(' ').every(w => c.parentNode.dataset.hay.includes(w));
      c.parentNode.hidden = !(modeOk && hayOk);
    });
  }
  function refresh() {
    const n = selected().length, min = +duration.value, vis = visibleInputs();
    const unseen = inputs.filter(c => c.checked && c.parentNode.hidden).length;
    const allChecked = vis.length > 0 && vis.every(c => c.checked);
    toggleAll.hidden = vis.length < 2;
    toggleAll.textContent = t(allChecked ? ['Καθάρισμα', 'Clear'] : [`Επιλογή όλων (${vis.length})`, `Select all (${vis.length})`]);
    submit.disabled = !n;
    submit.textContent = t(on ? [`Επαναφορά (${n})`, `Resume (${n})`] : [`Παύση ίντερνετ (${n})`, `Pause internet (${n})`]);
    const empty = !inputs.some((_, i) => !!list[i].blocked === on);
    $('#batchInfo').textContent = t(empty ? ['Δεν υπάρχουν διαθέσιμες συσκευές για αυτή την ενέργεια.', 'No devices available for this action.']
      : !n ? ['Διάλεξε μία ή περισσότερες συσκευές. Οι προστατευμένες εξαιρούνται.', 'Choose one or more devices. Protected devices are excluded.']
      : unseen ? [`Μαζί και ${unseen} που δεν φαίνονται στην αναζήτηση.`, `Including ${unseen} not shown by the search.`]
      : on ? ['Οι υπόλοιπες συσκευές δεν επηρεάζονται.', 'Other devices stay as they are.']
      : min ? [`Αυτόματη επαναφορά στις ${clock(Date.now() + min * 60000)}.`, `Automatically resumes at ${clock(Date.now() + min * 60000)}.`]
      : ['Θα μείνουν σε παύση μέχρι να τις ανοίξεις.', 'They stay paused until you resume.']);
  }
  function mode(resume) {
    on = resume;
    buttons.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'resume') === on)));
    inputs.forEach(c => { c.checked = false; });
    if (searchIn) searchIn.value = '';
    filterRows();
    $('#batchTime').hidden = on;
    refresh();
  }
  toggleAll.onclick = () => {
    const vis = visibleInputs(), pick = !vis.every(c => c.checked);
    for (const c of vis) c.checked = pick;
    refresh();
  };
  if (searchIn) {
    searchIn.oninput = () => { filterRows(); refresh(); };
    // Enter here means "search". It must never send the form and close the internet of what was picked before.
    searchIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (e.isComposing) return; searchIn.blur(); } };
  }
  buttons.forEach(b => b.onclick = () => mode(b.dataset.mode === 'resume'));
  form.onchange = refresh;
  mode(!list.some(d => !d.blocked));
  form.onsubmit = async e => {
    e.preventDefault();
    const ids = selected();
    if (!ids.length) return;
    if (ids.some(id => !view.devices.some(d => d.id === id && eligible(d) && !!d.blocked === on && !busy.has(id)))) {
      batchModal();
      return say(t(['Η λίστα άλλαξε. Έλεγξε ξανά την επιλογή σου.', 'The list has changed. Check your selection again.']));
    }
    shut();
    await put(ids, on, { minutes: on ? 0 : +duration.value });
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
    const deviceIds = view.devices.filter(d => d.owner === ex.id).map(d => d.id), p = { id: ex.id, name: ex.name, color: ex.color, kid: ex.kid, limit: ex.limit, deviceIds }, with1 = l => (l || []).filter(s => s.target?.people?.includes(ex.id)), plans = with1(view.schedules).map(({ next, activeNow, ...s }) => s), scenes = with1(view.scenes);
    try { await wire.act('deletePerson', { id: ex.id }); } catch (x) { return say(wrong(x)); }
    // Their schedules and buttons come back with them.
    shut(); gone(ex.name, async () => { await wire.act('savePerson', { person: p }); for (const schedule of plans) await wire.act('saveSchedule', { schedule }); for (const scene of scenes) await wire.act('saveScene', { scene }); });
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
      return `<div class="line"><div style="display:flex;align-items:center;gap:10px"><span class="p-av p-${esc(p.color || 'gold')}">${esc(p.name.slice(0, 1).toUpperCase())}</span><div><b>${esc(p.name)}</b><span>${esc(t([cnt === 1 ? '1 συσκευή' : `${cnt} συσκευές`, cnt === 1 ? '1 device' : `${cnt} devices`]))}</span></div></div><button class="mini-btn" type="button" data-person-edit="${esc(p.id)}">${I.edit} ${esc(t(['Αλλαγή', 'Edit']))}</button></div>`;
    }).join('') : `<p class="small">${esc(t(['Δεν έχεις προσθέσει μέλη ακόμα.', 'No family profiles yet.']))}</p>`}
    <button class="btn" type="button" data-person-new>${I.plus} ${esc(t(['Προσθήκη μέλους', 'Add person']))}</button>`);
}

/* ---- Router & Mesh IP Config Modal ---- */
function routerIpModal() {
  openId = null;
  show(`<header class="plain"><div><h2>${esc(t(['Η διεύθυνση του router', 'The address of the router']))}</h2><p>${esc(t(['Άφησέ τα κενά για να το βρίσκω μόνος μου.', 'Leave them empty and I will find it.']))}</p></div>${xBtn()}</header>
    <form id="ripForm" class="sheet" style="padding:0">
      <div class="field"><label for="ripIn">${esc(t(['Κεντρικό router', 'Main router']))}</label><input id="ripIn" value="${esc(view.prefs?.manualRouter || '')}" placeholder="192.168.1.1"></div>
      <div class="field"><label for="mipIn">${esc(t(['TP-Link Deco, αν υπάρχει', 'TP-Link Deco, if there is one']))}</label><input id="mipIn" value="${esc(view.prefs?.manualMesh || '')}" placeholder="192.168.68.1"></div>
      <button class="btn">${esc(t(['Αποθήκευση', 'Save']))}</button>
    </form>`);
  sheet.querySelector('#ripForm').onsubmit = async e => {
    e.preventDefault();
    try { await wire.act('prefs', { manualRouter: $('#ripIn').value.trim(), manualMesh: $('#mipIn').value.trim() }); shut(); say(t(['Ψάχνω…', 'Looking…'])); } catch (x) { say(wrong(x)); }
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

/* ---- Phone Remote QR, only inside the home Wi-Fi ---- */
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
  // Close house popover & tooltip if clicking outside house
  if (!tip.hidden && !e.target.closest('#house')) tip.hidden = true;
  if (!pop.hidden && !e.target.closest('#pop') && !e.target.closest('#house [data-id]') && !e.target.closest('#house [data-room-btn]')) {
    closePop();
  }

  // Scene card click (unless edit button clicked)
  const scEdit = e.target.closest('[data-scene-edit]');
  if (scEdit) { e.stopPropagation(); return sceneModal(scEdit.dataset.sceneEdit); }
  const rehearsal = e.target.closest('[data-scene-preview]');
  if (rehearsal) return previewScene(rehearsal.dataset.scenePreview);
  const scBtn = e.target.closest('[data-scene]');
  if (scBtn) return runScene(scBtn.dataset.scene);

  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (!sheet.open && !pop.contains(b)) lastTrigger = b;
  const s = b.dataset;

  if (s.phNo) return phones.no(s.phNo);
  if ('rejoin' in s) { forgetHome(); return location.reload(); }
  if (phones.click(s) || fam.click(s) || guide.click(s) || order.click(s) || settings.click(s)) return;
  if (b.id === 'mapBtn') { expandedMap = !expandedMap; return paint(); }
  if ('showNew' in s) { paint.showUnknown = !paint.showUnknown; return paint(); }
  if ('speed' in s) return traffic.open();
  if ('traffic' in s) {
    by = 'use'; totals = false; filterStatus = 'all'; searchTerm = '';
    return tabTo('devices');
  }
  if ('timers' in s) { showTimers = !showTimers; return paint(); }
  if ('batch' in s) return batchModal();
  if ('totals' in s) { totals = s.totals === '1'; return paint(); }
  if (s.scheduleDevice) return scheduleModal(null, { target: { ids: [s.scheduleDevice] }, shutTvs: false });
  if (s.theme) return setTheme(s.theme);
  if (s.lang) return setLang(+s.lang);
  if ('pcnotes' in s) {
    const next = view.prefs?.pcNotes === false;
    if (next && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    return wire.act('prefs', { pcNotes: next }).catch(x => say(wrong(x)));
  }
  if ('retryNet' in s) {
    b.disabled = true; b.textContent = t(['Ελέγχω…', 'Checking…']);
    try { const r = await wire.act('retryNet'); say(t(r?.ok ? ['Βρέθηκε σύνδεση δικτύου!', 'Network connection found!'] : ['Δεν βρέθηκε ακόμα τοπικό δίκτυο.', 'Still no local network found.'])); } catch (x) { say(wrong(x)); }
    if (b.isConnected) { b.disabled = false; b.innerHTML = `${I.refresh} ${esc(t(['Δοκίμασε ξανά', 'Try again']))}`; }
    return;
  }
  if ('jumpFam' in s) { const f = $('#family'); if (f?.children.length) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); else fam.manage(); return; }
  if ('unlock' in s) { shut(); closePop(); return gate(); }
  if ('readyHide' in s) { settings.hideReady(true); return paint(); }
  if ('autostart' in s) { const on = !view.autostart; try { view.autostart = await wire.act('autostart', { on }); paint(); say(t(on ? ['Θα ξεκινάει μόνο του με τα Windows.', 'It will start with Windows.'] : ['Δεν θα ξεκινάει πια μόνο του.', 'It will no longer start by itself.'])); } catch (x) { say(wrong(x)); } return; }
  if ('popX' in s) return closePop();
  if (s.popNet) { const d = view.devices.find(x => x.id === s.popNet); closePop(); return put([s.popNet], !isOn(d), { force: true }); }
  if (s.popHour) { closePop(); return put([s.popHour], false, { minutes: 60, force: true }); }
  if (s.popExt) { closePop(); await wire.act('extendTimer', { ids: [s.popExt], minutes: 30 }).catch(x => say(wrong(x))); return say('+30' + (L ? 'm' : 'λ')); }
  if (s.roomFocus) return toRoom(s.roomFocus);

  if (s.net) return put([s.net], !isOn(view.devices.find(d => d.id === s.net)), { force: true });
  if (s.pw) { const d = view.devices.find(x => x.id === s.pw); return power(s.pw, d.blocked || d.power.state !== 'on'); }
  if (s.card) { if (!pop.hidden) closePop(true); return card(s.card); }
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
  if (s.openNow) return put(s.openNow.split(' '), true, { force: true });
  if (s.stay) { try { await wire.act('extendTimer', { ids: s.stay.split(' '), minutes: 0 }); say(t(['Εντάξει, μένει ανοιχτό.', 'All right, it stays open.'])); } catch (x) { say(wrong(x)); } return; }
  if (s.tonight) {
    const body = 'skip' in s ? { skip: true } : 'clear' in s ? { clear: true } : { more: Number(s.more) || 30 };
    try { const n = await wire.act('tonight', { id: s.tonight, ...body }); say(body.clear ? t(['Ισχύει πάλι όπως πάντα.', 'Back to normal.']) : !n || n.skip || body.skip ? t(['Εντάξει, αυτή τη φορά δεν ισχύει. Τις άλλες μέρες όπως πάντα.', 'All right, not this time. The other days stay as usual.']) : t([`Αυτή τη φορά αρχίζει στις ${clock(n.start)}.`, `This time it starts at ${clock(n.start)}.`])); } catch (x) { say(wrong(x)); }
    return;
  }
  if (s.hint) {
    const h = view.hint; if (!h) return; if (s.hint === 'no') return wire.act('habitNo', { ids: h.ids }).catch(x => say(wrong(x)));
    return plan({ name: t(nameOf(h.ids)).slice(0, 40), days: [0, 1, 2, 3, 4, 5, 6], start: h.start, end: h.end, target: { ids: h.ids } });
  }
  if ('nextAll' in s) { nextCard.all = !nextCard.all; return paint(); }
  if (s.count) { const d = view.devices.find(x => x.id === s.count); try { await wire.act('edit', { id: s.count, uncounted: !d.uncounted }); } catch (x) { say(wrong(x)); } return; }
  if (s.time) {
    const m = s.m === 'morning' ? minutesTo(7) : +s.m; if (s.time === 'open') return openFor([s.id], m); if (s.time === 'in') return closeIn([s.id], m); return put([s.id], false, { minutes: m, force: true });
  }
  if (s.ext) {
    const add = Number(s.add);
    const d = view.devices.find(x => x.id === s.ext.split(' ')[0]), at = add && Math.max(Date.now(), d?.until || d?.end?.at || 0) + add * 60000;
    try { await wire.act('extendTimer', { ids: s.ext.split(' '), minutes: add }); } catch (x) { return say(wrong(x)); }
    return say(add ? (at ? t([`Τώρα ως τις ${clock(at)}.`, `Now until ${clock(at)}.`]) : `+${add}${L ? 'm' : 'λ'}`) : t(['Μένει κλειστό μέχρι να το ανοίξεις.', 'It stays closed until you open it.']));
  }

  if ('all' in s) {
    const c = view.devices.filter(d => usable(d) && !d.twin && !d.protected && !d.guardBlocked && d.id !== view.mine && lives(d));
    const on = !c.filter(d => !d.protected && d.online).some(isOn) && c.some(d => d.blocked);
    return put(c.map(d => d.id).filter(i => i !== view.mine || on), on, { shut: true });
  }
  if (s.allM) {
    showTimers = false;
    const mins = s.allM === 'morning' ? minutesTo(7) : Number(s.allM);
    const c = view.devices.filter(d => usable(d) && !d.twin && !d.protected && !d.guardBlocked && lives(d) && d.id !== view.mine);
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
  if (s.quick) {
    const [n, k] = QUICK[s.quick], f = b.closest('form'), i = f.querySelector('#eName'), o = f.querySelector('#eKind');
    i.value = t(n); if (o) o.value = k; else f.dataset.kind = k; i.focus(); return;
  }

  if (s.tab) return tabTo(s.tab);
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
    const old = view.schedules.find(x => x.id === s.schedDel); if (!old) return;
    try { await wire.act('deleteSchedule', { id: s.schedDel }); } catch (x) { return say(wrong(x)); }
    return gone(old.name, () => wire.act('saveSchedule', { schedule: old }));
  }
  if (s.schedTpl) {
    const template = paintWorkspace.templates?.find(x => x.id === s.schedTpl);
    if (template) return scheduleModal(null, template);
  }

  if (s.do === 'find') return find();
  if (s.do === 'look') { wire.act('look').catch(() => {}); return say(t(T.look)); }
  if (s.do === 'health') { say(t(['Έλεγχος σύνδεσης…', 'Checking connection…']), 2500); wire.act('health').then(() => say(t(['Ο έλεγχος ολοκληρώθηκε.', 'Health check complete.']))).catch(x => say(wrong(x))); return; }
  if (s.do === 'forget') return wire.act('forget', { target: 'primary' }).catch(x => say(wrong(x)));
  if (s.do === 'forget-mesh') return wire.act('forget', { target: 'mesh' }).catch(x => say(wrong(x)));
  if (s.do === 'phone') return phones.open();
  if (s.do === 'push') return pushModal();
  if (s.do === 'router-ip') return routerIpModal();
  if (s.do === 'export') return exportBackup();
  if (s.do === 'import') return importBackup();
});

// Keyboard accessibility for scene divs & shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !pop.hidden) { closePop(true); return; }
  if (e.key === 'Escape' && !sheet.open && !$('#toast').hidden) {
    const el = $('#toast'), wasInside = el.contains(document.activeElement);
    el.hidden = true;
    if (wasInside) restoreFocus(el.__backEl, el.__backSel);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k') && !sheet.open && !$('#order').hidden) { e.preventDefault(); if (activeTab !== 'home') tabTo('home'); order.focus(); return; }
  if (e.key === '/' && !sheet.open && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    if (activeTab !== 'devices') tabTo('devices');
    $('#searchIn')?.focus();
  }
});

$('#routerPill').onclick = () => tabTo('router');
$('#themeBtn').onclick = () => setTheme(themeMode === 'auto' ? 'day' : themeMode === 'day' ? 'night' : 'auto');
function setTheme(m) {
  themeMode = m;
  store.set('theme', themeMode);
  sky();
  wire?.act('prefs', { theme: themeMode }).catch(() => {});
  if (view) paint();
}
$('#langBtn').onclick = () => setLang(1 - L);
function setLang(to) {
  if (to === L) return; L = to; store.set('lang', L ? 'en' : 'el'); wire?.act('prefs', { lang: L ? 'en' : 'el' }).catch(() => {});
  $('#toast').hidden = true; $('#notice').__t = null;
  if ($('#list')) $('#list').__k = null;
  house.shown = ''; // Refresh room labels cleanly
  paint();
}
$('#phoneBtn').onclick = () => phones.open();

// Live countdown ticker (ticks every second when visible, zero work in background tabs)
setInterval(() => {
  if (document.hidden) return;
  for (const el of document.querySelectorAll('[data-rem]')) { const w = remText(+el.dataset.rem); if (el.textContent !== w) el.textContent = w; }
  for (const el of document.querySelectorAll('[data-in]')) { const w = inText(+el.dataset.in); if (el.textContent !== w) el.textContent = w; }
}, 1000);

/* ---- wire up live SSE or Demo ---- */
let seenNoteId = 0, noteReady = false;
const showDesktopNote = n => {
  if (!n || !n.id || n.id === seenNoteId) return;
  seenNoteId = n.id;
  if (view?.prefs?.pcNotes === false) return;
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { const k = new Notification(n.title || t(['Διακόπτης', 'Homeswitch']), { body: n.body || '', icon: 'icon.svg', tag: 'diakoptis-' + (n.type || 'info') }); k.onclick = () => { window.focus(); k.close(); }; } catch {}
  } else if (!sheet.open && n.type !== 'ask') {
    say(n.body ? `${n.title} · ${n.body}` : n.title, 7000);
  }
};
const got = v => {
  // The program was updated underneath an open page: take the new page too, once no dialog or unsaved form is open.
  if (v.version && got.version && v.version !== got.version) {
    if (!hasUnsavedWork()) return location.reload();
    pendingReload = true;
  }
  if (!noteReady) { noteReady = true; seenNoteId = v.lastNote?.id || 0; }
  got.version = v.version; down = null; view = v; takeRooms(v.rooms);
  if (v.prefs?.theme && !store.get('theme')) { themeMode = v.prefs.theme; sky(); }
  if (v.prefs?.lang && !store.get('lang') && !DEMO) L = v.prefs.lang === 'en' ? 1 : 0;
  for (const d of v.devices) {
    if (d.kind === 'console' && !/nintendo|switch/i.test(d.name.join() + d.maker)) d.art = 'gamepad';
  }
  traffic.track(v);
  paint(); phones.live();
  if (v.lastNote) showDesktopNote(v.lastNote);
  hunting();
};

let wire;
if (DEMO) {
  const { Demo } = await import('./demo.js');
  wire = new Demo(got);
} else {
  const lost = why => {
    down = why;
    if (!view || APP && why === 'key') view = { router: { ready: false, name: '' }, devices: [], people: [], scenes: [], schedules: [], log: [], down: 0, up: 0, local: !APP && (!why || why !== 'key') };
    paint();
  };
  if (APP) { const home = await welcome(); if (home.kid) location.replace('kid'); else wire = new Remote(got, lost); } else wire = new Link(got, lost);
}
