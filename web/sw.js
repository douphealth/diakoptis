// Keeps the app's own pages for a start without a network, and shows messages from home. It never stores anything about the home.
const V = '__VERSION__', FILES = [/*FILES*/], NAME = 'diakoptis-' + V;
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('diakoptis-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
addEventListener('push', e => {
  let n = {}; try { n = e.data.json(); } catch {}
  e.waitUntil(registration.showNotification(String(n.title || 'Διακόπτης').slice(0, 120), { body: String(n.body || '').slice(0, 300), tag: n.tag || 'home', renotify: true, icon: 'icon-192.png', badge: 'badge-96.png', requireInteraction: n.tag === 'ask' }));
});
addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(registration.scope)); return c ? c.focus() : clients.openWindow('./'); })); });
