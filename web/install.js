// The app on the phone and on the computer: an icon of its own, a window of its own, and messages.
const ua = navigator.userAgent; export const IOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), ANDROID = /Android/.test(ua), APP = document.documentElement.hasAttribute('data-app');
export const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
let offer = null; const wait = new Set(); export const onOffer = f => { wait.add(f); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; for (const f of wait) f(); });
addEventListener('appinstalled', () => { offer = null; for (const f of wait) f(); });
export const canOffer = () => !!offer;
export async function install() { if (!offer) return false; const o = offer; offer = null; o.prompt(); const r = await o.userChoice.catch(() => null); for (const f of wait) f(); return r?.outcome === 'accepted'; }
// What to press when the browser does not ask by itself.
export const how = () => IOS ? [['Πάτα το κουμπί Κοινοποίηση (το τετράγωνο με το βελάκι).', 'Tap the Share button (the square with the arrow).'], ['Διάλεξε «Προσθήκη στην οθόνη Αφετηρίας».', 'Choose “Add to Home Screen”.'], ['Άνοιξε τον Διακόπτη από το νέο εικονίδιο.', 'Open Homeswitch from the new icon.']]
  : ANDROID ? [['Πάτα τις τρεις τελείες του browser, πάνω δεξιά.', 'Tap the three dots of the browser, top right.'], ['Διάλεξε «Εγκατάσταση εφαρμογής» ή «Προσθήκη στην αρχική οθόνη».', 'Choose “Install app” or “Add to Home screen”.']]
  : /Macintosh/.test(ua) && !/Chrome|Edg/.test(ua) ? [['Στο μενού του Safari διάλεξε Αρχείο → «Προσθήκη στο Dock».', 'In the Safari menu choose File → “Add to Dock”.']]
  : [['Άνοιξε αυτή τη σελίδα στον Chrome ή στον Edge.', 'Open this page in Chrome or Edge.'], ['Πάτα το εικονίδιο εγκατάστασης δεξιά στη γραμμή διεύθυνσης.', 'Press the install icon at the right of the address bar.']];
export const phoneName = () => IOS ? (/iPad|Macintosh/.test(ua) ? 'iPad' : 'iPhone') : ANDROID ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : 'Linux';

// The page keeps itself ready for a start without a network, and takes a new version when nobody is in the middle of something.
export function keepReady() {
  if (!APP || !navigator.serviceWorker) return; const had = !!navigator.serviceWorker.controller; let due = false;
  const go = () => { if (due && (document.hidden || !document.querySelector('dialog[open]'))) { due = false; location.reload(); } };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { const look = () => { if (!document.hidden) r.update().catch(() => {}); }; document.addEventListener('visibilitychange', () => { look(); go(); }); setInterval(look, 36e5); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { due = true; go(); } });
}
export const canNotes = () => APP && 'PushManager' in window && 'Notification' in window && !!navigator.serviceWorker;
export async function notesOn(wire, key) {
  if (await Notification.requestPermission() !== 'granted') throw { error: 'denied' };
  const r = await navigator.serviceWorker.ready, k = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let s = await r.pushManager.getSubscription(); if (s && btoa(String.fromCharCode(...new Uint8Array(s.options?.applicationServerKey || []))) !== btoa(String.fromCharCode(...k))) { await s.unsubscribe(); s = null; }
  s ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }).catch(() => { throw { error: 'push' }; });
  const j = s.toJSON(); await wire.push({ endpoint: j.endpoint, keys: j.keys }); return true;
}
export async function notesOff(wire) { await wire.push(null); const r = await navigator.serviceWorker.ready; await (await r.pushManager.getSubscription())?.unsubscribe(); return true; }
