// The invented house of the demo, on the public page: the visitor's scroll moves the evening on, and every switch works.
import { House } from './demo/house.js';
import { Demo } from './demo/demo.js';

const L = document.documentElement.lang === 'en' ? 1 : 0, $ = s => document.querySelector(s), t = p => Array.isArray(p) ? p[L] : p, tip = $('#tip'), all = $('#all');
const ROOM = { bedroom: ['Υπνοδωμάτιο', 'Bedroom'], kids: ['Παιδικό', 'Kids’ room'], office: ['Γραφείο', 'Office'], kitchen: ['Κουζίνα', 'Kitchen'], living: ['Σαλόνι', 'Living room'], hall: ['Είσοδος', 'Hallway'] };
const SCENES = { day: ['day', []], study: ['dusk', ['ps', 'tab', 'tv1']], table: ['night', ['ps', 'tab', 'tv1', 'box', 'p1', 'p2']], bed: ['night', null] }, SKY = { day: '#7fb6cf', dusk: '#243a63', night: '#0c1a30' };
let demo, tipT; const can = () => demo.d.filter(d => !d.fixed && !d.protected && d.id !== 'old'), begun = new Map();
const word = d => d.fixed ? (d.kind === 'router' ? t(['Δεν κόβεται ποτέ', 'Never cut']) : t(['Από εδώ τρέχει το πρόγραμμα', 'The program runs here'])) : d.protected ? t(['Προστατευμένη (πάντα ανοιχτή)', 'Protected (always on)']) : d.blocked ? t(['Χωρίς ίντερνετ', 'No internet']) : t(['Έχει ίντερνετ', 'Online']);
const put = (d, on) => { d.blocked = !on; d.online = on; if (d.power) d.power.state = on ? begun.get(d.id) : 'off'; const run = on && d.power?.state !== 'off'; d.down = run ? d.base : 0; d.up = Math.round(d.down * .06); };

const house = new House($('#house'), {
  label: d => `${t(d.name)}. ${word(d)}`,
  roomLabel: r => t(ROOM[r] || [r, r]),
  onPick: (id, g) => { const d = demo.d.find(x => x.id === id); if (!d) return; if (!d.fixed) put(d, d.blocked); draw(); say(d, g); if (navigator.vibrate) navigator.vibrate(10); },
  onRoom: r => { const ds = can().filter(d => d.room === r); if (!ds.length) return; const on = !ds.some(d => !d.blocked); for (const d of ds) put(d, on); draw(); if (navigator.vibrate) navigator.vibrate(12); },
});
function say(d, g) { const h = ($(`#house [data-id="${d.id}"]`) || g).querySelector('.halo').getBoundingClientRect(), s = $('.s-scene').getBoundingClientRect(), b = document.createElement('small'); tip.textContent = t(d.name); b.textContent = word(d); tip.append(b); tip.hidden = false; const w = tip.offsetWidth / 2 + 8; tip.style.left = Math.max(w, Math.min(s.width - w, h.left + h.width / 2 - s.left)) + 'px'; tip.style.top = Math.max(120, h.top - s.top) + 'px'; clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, 2400); }
function draw() {
  house.set(demo.d.filter(d => d.id !== 'old').map(d => ({ ...d, name: [...d.name] }))); const l = can(), on = l.filter(d => !d.blocked).length; all.setAttribute('aria-checked', String(!!on));
  $('#count').textContent = on ? t(on === 1 ? ['1 συσκευή έχει ίντερνετ', '1 device is online'] : [`${on} συσκευές έχουν ίντερνετ`, `${on} devices are online`]) : t(['Το σπίτι ησύχασε', 'The house is quiet']);
}
let now = ''; function scene(n) { if (n === now) return; now = n; const [sky, off] = SCENES[n]; document.documentElement.className = sky; $('meta[name=theme-color]').content = SKY[sky]; tip.hidden = true; for (const d of can()) put(d, !!off && !off.includes(d.id)); draw(); }

demo = new Demo(() => { if (demo) draw(); }); for (const d of demo.d) if (d.power) begun.set(d.id, d.power.state); scene('day');
all.addEventListener('click', () => { const on = all.getAttribute('aria-checked') !== 'true'; for (const d of can()) put(d, on); draw(); if (navigator.vibrate) navigator.vibrate(18); });
const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) scene(e.target.dataset.scene); }, { rootMargin: '-50% 0px -50% 0px' }); document.querySelectorAll('[data-scene]').forEach(e => seen.observe(e));
$('#house').addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const g = e.target.closest?.('[data-id]'), d = g && demo.d.find(x => x.id === g.dataset.id); if (d) say(d, g); });

// Interactive honest supported-router checker
const rIn = $('#rCheck'), rOut = $('#rCheckOut');
const ROUTER_RULES = [
  [/speedport|cosmote/i, 'ok', ['Cosmote Speedport Plus 2 — Δοκιμασμένο σε πραγματικό εξοπλισμό: κλείνει & ανοίγει συσκευές (χωρίς μέτρηση Mbps ανά συσκευή).', 'Cosmote Speedport Plus 2 — Verified on real hardware: pauses & resumes devices (no live per-device Mbps).']],
  [/deco|m4r|x20|x50|s4|e4/i, 'ok', ['TP-Link Deco — Δοκιμασμένο σε πραγματικό εξοπλισμό (και πίσω από Speedport): παύση συσκευών + ζωντανή κίνηση Mbps + έλεγχος κόμβων mesh.', 'TP-Link Deco — Verified on real hardware (standalone & behind Speedport): device pause + live Mbps + mesh node status.']],
  [/fritz|asus|netgear|keenetic/i, 'try', ['Υποστηρίζεται με driver (παύση συσκευών & επανεκκίνηση router) — δοκιμασμένο σε προσομοίωση, περιμένει αναφορά σε πραγματικό router.', 'Driver included (device pause & router restart) — tested in protocol simulation, awaiting real-hardware report.']],
  [/unifi|ubiquiti|mikrotik|openwrt|gl\.?inet/i, 'try', ['Υποστηρίζεται με driver (παύση συσκευών· UniFi και ζωντανή κίνηση) — δοκιμασμένο σε προσομοίωση, περιμένει αναφορά σε πραγματικό router.', 'Driver included (device pause; UniFi also live traffic) — tested in protocol simulation, awaiting real-hardware report.']],
  [/archer|zte|huawei|sagemcom|vodafone|nova|wind|technicolor|sercomm|tp-?link/i, 'no', ['Δεν κλείνει συσκευές απευθείας ακόμα (μόνο προβολή συσκευών). Λύση: ένα TP-Link Deco ή υποστηριζόμενο router από πίσω.', 'Cannot pause devices directly yet (discovery only). Workaround: place a TP-Link Deco or supported router behind it.']],
];
const checkRouter = raw => {
  if (!rOut) return;
  const q = String(raw || '').trim();
  if (!q) { rOut.className = 's-check-out'; rOut.textContent = t(['Γράψε τη μάρκα του router σου ή διάλεξε μία από πάνω για άμεση, ειλικρινή απάντηση.', 'Type your router brand or pick one above for an immediate, honest answer.']); return; }
  const hit = ROUTER_RULES.find(([re]) => re.test(q));
  rOut.className = 's-check-out ' + (hit ? 'is-' + hit[1] : 'is-no');
  rOut.textContent = hit ? t(hit[2]) : t([`Το «${q}» δεν έχει ακόμα επιβεβαιωμένο driver. Θα βλέπεις τις συσκευές στο Wi-Fi· για παύση χρειάζεται Deco ή υποστηριζόμενο router της λίστας.`, `“${q}” has no verified driver yet. You will still see who is on Wi-Fi; pausing devices needs a Deco or a listed router.`]);
};
if (rIn) {
  rIn.addEventListener('input', () => checkRouter(rIn.value));
  document.querySelectorAll('[data-rpick]').forEach(btn => btn.addEventListener('click', () => { rIn.value = btn.dataset.rpick; checkRouter(rIn.value); }));
}
