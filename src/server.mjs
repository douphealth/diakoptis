// The small program that runs at home. The computer opens it on 127.0.0.1; phones only when the owner allows it, with a key.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Home } from './home.mjs';
import { Keep } from './keep.mjs';
import { Notifier } from './notify.mjs';
import { wifi } from './wifi.mjs';
import { autostart, setAutostart, canAutostart } from './autostart.mjs';
import { standGuard } from './guard.mjs';
import { Updater } from './update.mjs';
import { SpeedTest } from './speed.mjs';
import { Away } from './away.mjs';
import { filterReport } from './filter.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(here, '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const ZIPPABLE = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.webmanifest']);
const staticCache = new Map();
function readStatic(file, cb) {
  fs.stat(file, (se, st) => {
    if (se || !st.isFile()) return cb(se || new Error('file'));
    const hit = staticCache.get(file);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return cb(null, hit);
    fs.readFile(file, (re, raw) => {
      if (re) return cb(re);
      const ext = path.extname(file), type = TYPES[ext] || 'application/octet-stream';
      const gz = ZIPPABLE.has(ext) && raw.length > 1024 ? zlib.gzipSync(raw, { level: 6 }) : null;
      const entry = { raw, gz, mtimeMs: st.mtimeMs, size: st.size, type };
      staticCache.set(file, entry);
      cb(null, entry);
    });
  });
}
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
export const VERSION = (() => { try { return JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version; } catch { return '0.0.0'; } })();
// Where the home meets its phones when they are away. Set in package.json; HOME_RELAY changes it, and HOME_RELAY=off takes it out.
const RELAY = (() => { const own = process.env.HOME_RELAY; if (own) return own === 'off' ? '' : own; try { return JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).relay || ''; } catch { return ''; } })();
const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// The owner's own private network (Tailscale). Only its adapter counts: the same addresses are also used by some internet providers.
const tailnet = () => { try { return Object.entries(os.networkInterfaces()).filter(([n]) => /tailscale/i.test(n)).flatMap(([, l]) => l).find(a => a.family === 'IPv4' && /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a.address))?.address || ''; } catch { return ''; } };

export function serve(home, keep, { port = 8795, phonePort = 8796, onQuit = null, notes = null, updates = null, measure = undefined, relay = RELAY, Socket = undefined, firstWait = undefined, filter = filterReport, far = tailnet, lan = () => home.me?.ip } = {}) {
  const streams = new Set(); let phone = null, away = null, withWindows = null, cachedBase = null;
  const speed = new SpeedTest(() => broadcast(true), measure);
  notes ||= new Notifier(keep, { link: () => `http://127.0.0.1:${port0() || port}/`, onLocal: () => home.push() });
  if (!notes.onLocal) notes.onLocal = () => home.push();
  updates ||= new Updater(keep, { version: VERSION, onChange: () => home.push() });
  home.on('note', n => { notes.tell(n).catch(() => {}); });
  const outside = new Away(keep, { relay, first: firstWait, ...(Socket ? { Socket } : {}), changed: () => home.push(), leave: me => drop(me),
    enter: (p, { send, end }) => { const me = { send, end, ip: null, local: false, kid: p.kid || null, phone: p.id, beat: null }; streams.add(me); if (!me.kid) home.watch(1); try { me.send(see(me)); } catch { queueMicrotask(() => drop(me)); } return me; },
    act: (p, b) => run(b, { kid: p.kid || null, phone: p.id }) });
  notes.far = n => outside.note(n);
  home.on('kidnote', n => { outside.note(n, n.pid).catch(() => {}); });
  let shield = null;
  if (canAutostart) autostart().then(x => { withWindows = x; home.push(); }).catch(() => {});
  const phoneLink = () => lan() && phone ? `http://${lan()}:${phone.address().port}/#${keep.d.phoneKey}` : null;
  const at = (ip, p, page = '', key = keep.d.phoneKey) => `http://${ip}:${p}/${page}#${key}`;
  const farLink = () => away ? at(away.ip, away.srv.address().port) : null;
  const drop = s => { clearInterval(s.beat); if (streams.delete(s) && !s.kid) home.watch(-1); try { s.end(); } catch {} };
  const see = (s, base = null) => {
    if (s.kid) return { ...home.family.kidView(s.kid), version: VERSION, ...(s.phone ? { push: outside.pushView(s.phone) } : {}) };
    const v = base || home.view(s.ip), mine = base ? (v.devices?.find(d => d.ip && d.ip === s.ip)?.id || null) : v.mine;
    return { ...v, mine, version: VERSION, speedTest: speed.view, shield, lastNote: s.local && keep.d.prefs.pcNotes !== false ? notes.last : undefined, away: { ...outside.view(), pairing: s.local ? outside.pairView : undefined, me: s.phone || '' }, webPush: s.phone ? outside.pushView(s.phone) : undefined, update: s.local ? updates.view : undefined, push: s.local ? notes.phone : undefined, far: s.local ? { found: !!(away || far()), link: farLink() } : undefined, local: s.local, autostart: s.local ? withWindows : undefined, phone: s.local ? { on: !!phone, link: phoneLink() } : undefined };
  };
  const broadcast = (speedOnly = false) => {
    if (!speedOnly) cachedBase = null;
    const live = [...streams]; if (!live.length) return;
    const needFull = live.some(s => !s.kid);
    const base = needFull ? (speedOnly && cachedBase ? cachedBase : (cachedBase = home.view())) : null;
    for (const s of live) {
      if (speedOnly && s.kid) continue;
      try { s.send(see(s, base)); } catch { drop(s); }
    }
  };
  home.on('change', () => broadcast(false));

  const requireLocal = local => { if (!local) throw Object.assign(new Error(), { code: 'computer' }); };
  const acts = {
    net: b => home.net(b.ids || [], !!b.on, Number(b.minutes) || 0, { force: !!b.force }),
    close: b => home.close(b.ids || [], Number(b.minutes) || 0, { force: !!b.force }),
    openFor: b => home.later.openFor(b.ids, b.minutes),
    closeIn: b => home.later.closeIn(b.ids, b.wait, b.minutes, !!b.tv),
    restore: b => home.restore(b.list, { actionId: b.actionId }),
    tonight: b => home.tonight(b.id, { more: b.more, skip: !!b.skip, clear: !!b.clear }),
    story: b => home.story(b.id),
    habitNo: b => home.habit.no((Array.isArray(b.ids) ? b.ids : []).slice(0, 20).map(String)),
    extendTimer: b => home.extendTimer(b.ids || [], Number(b.minutes) || 0),
    power: b => home.power(b.id, !!b.on),
    wake: b => home.wakeDevice(b.id),
    edit: b => home.edit(b.id, b),
    forgetDevice: b => home.forgetDevice(b.id),
    ackNew: b => home.ackNew(b.id || '*', !!b.allow),
    cutMeshGateway: b => home.cutMeshGateway(!!b.on, Number(b.minutes) || 0),
    previewScene: (b, local, ip) => home.previewScene(b.id, { askerId: local ? null : home.view(ip).mine }),
    runScene: (b, local, ip) => {
      const mine = home.view(ip).mine;
      return home.runScene(b.id, { askerId: local ? null : mine });
    },
    saveScene: b => home.saveScene(b.scene || b),
    deleteScene: b => home.deleteScene(b.id),
    savePerson: b => home.savePerson(b.person || b),
    deletePerson: b => { const r = home.deletePerson(b.id); outside.forgetKid(b.id); return r; },
    saveSchedule: b => home.saveSchedule(b.schedule || b),
    toggleSchedule: b => home.toggleSchedule(b.id, !!b.enabled),
    deleteSchedule: b => home.deleteSchedule(b.id),
    saveRooms: b => home.saveRooms(b.rooms),
    restartRouter: b => home.restartRouter(b.target === 'mesh' ? 'mesh' : 'primary'),
    checkUpdate: async (b, local) => { requireLocal(local); try { return await updates.check(); } finally { home.push(); } },
    applyUpdate: async (b, local) => { requireLocal(local); home.push(); try { return await updates.apply(); } finally { home.push(); } },
    giveTime: b => home.family.give(b.id, b.minutes, { requestId: b.requestId ? String(b.requestId).slice(0, 64) : '' }),
    undoTime: b => home.family.undoGrant(String(b.grantId || b.id || '')),
    setBonus: b => home.family.setBonus(b.id, b.minutes),
    freeToday: b => home.family.freeToday(b.id, !!b.on),
    answerAsk: b => home.family.answer(b.id, !!b.yes, b.minutes),
    spotKnown: b => home.spotKnown(b.mac),
    kidLink: async (b, local) => {
      if (!phone) { requireLocal(local); await setPhone(true); }
      const key = home.family.kidKey(b.id, !!b.fresh);
      if (b.fresh) for (const s of [...streams]) if (s.kid === b.id && !s.phone) s.end();
      return { link: at(lan(), phone.address().port, 'kid.html', key) };
    },
    // Phones that reach the home from anywhere. A new parent's phone is let in only from the computer itself.
    pairPhone: (b, local) => { const kid = b.kid ? home.family.person(String(b.kid)) : null; if (!kid) requireLocal(local); return outside.pair({ name: b.name || (kid ? kid.name : ''), kid: kid?.id || '' }); },
    pairEnd: () => { outside.stopPair(); home.push(); return true; },
    awayOn: (b, local) => { requireLocal(local); return outside.setOn(!!b.on); },
    phoneName: b => outside.rename(String(b.id), b.name),
    phoneOut: b => outside.remove(String(b.id)),
    pushTry: (b, local, ip, phone) => outside.try(phone, keep.d.prefs.lang === 'en'),
    filterCheck: async () => {
      const res = await filter(home.me?.router);
      shield = typeof res === 'string'
        ? { state: res, router: 'unknown', pc: 'unknown', at: Date.now() }
        : { state: res.state, router: res.router, pc: res.pc, at: Date.now() };
      home.push(); return shield;
    },
    saveTask: b => home.family.saveTask(b.task || b),
    deleteTask: b => home.family.deleteTask(b.id),
    push: async (b, local) => { requireLocal(local); const r = notes.setPhone(!!b.on, !!b.fresh); home.push(); return r; },
    pushTest: async (b, local) => { requireLocal(local); return notes.post(keep.d.prefs.lang === 'en' ? 'It works. This is how messages from home will look.' : 'Λειτουργεί. Έτσι θα έρχονται τα μηνύματα από το σπίτι.'); },
    look: () => { home.look(); return true; },
    retryNet: () => home.retryNetwork(),
    health: () => home.healthCheck(),
    startSpeed: () => speed.start(),
    stopSpeed: () => speed.stop(),
    joinWifi: (b, local) => { requireLocal(local); return home.joinWifi(String(b.name || '')); },
    autostart: async (b, local) => { requireLocal(local); withWindows = await setAutostart(!!b.on, { lang: keep.d.prefs.lang }); home.push(); return withWindows; },
    quit: (b, local) => { requireLocal(local); if (!onQuit) throw Object.assign(new Error(), { code: 'unsupported' }); setTimeout(onQuit, 120); return true; },
    prefs: (b, local) => {
      const clean = { ...b };
      if ('manualRouter' in clean || 'manualMesh' in clean) requireLocal(local);
      return home.setPrefs(clean);
    },
    exportBackup: (b, local) => { requireLocal(local); return keep.exportSafe(); },
    importBackup: (b, local) => { requireLocal(local); keep.importSafe(b.data); home.push(); return true; },
    pairStart: b => home.pairStart(b.id),
    pairCode: b => home.pairCode(b.id, b.code),
    pairStop: b => { home.pairStop(b.id); return true; },
    login: (b, local) => { requireLocal(local); return home.login(String(b.password || ''), !!b.remember, b.user, b.target === 'mesh' ? 'mesh' : 'primary'); },
    forget: (b, local) => { requireLocal(local); return home.forget(b.target === 'mesh' ? 'mesh' : 'primary').then(() => true); },
    phone: async (b, local) => {
      requireLocal(local);
      if (b.fresh) { keep.d.phoneKey = crypto.randomBytes(16).toString('base64url'); for (const s of [...streams]) if (!s.local && !s.kid && !s.phone) s.end(); }
      await setPhone(!!b.on);
      return { link: phoneLink() };
    },
  };

  // Only when started with HOME_REMOTE_LOOK=1, for fitting the app to a router's firmware.
  if (process.env.HOME_REMOTE_LOOK === '1') acts.peek = (b, local) => { requireLocal(local); return home.peek(b.page); };
  home.on('moved', async () => { if (phone) { await setPhone(false); await setPhone(true).catch(e => console.error('phone:', e.code)); } });

  // What a child's key may do: look at its own time and ask for more. Nothing else.
  const kidActs = { ask: (b, kid) => home.family.ask(kid, b.minutes, b.why).minutes, taskDone: (b, kid) => home.family.taskDone(kid, String(b.id)), pushTry: (b, kid, phone) => outside.try(phone, keep.d.prefs.lang === 'en') };
  // Every order goes through here, from the computer, from the Wi-Fi and from outside.
  async function run(b, { local = false, ip = null, kid = null, phone: from = null } = {}) {
    try {
      const list = kid ? kidActs : acts, f = Object.hasOwn(list, b.act) && list[b.act]; if (!f) return { code: 400, o: { error: 'act' } };
      return { code: 200, o: { ok: true, result: kid ? await f(b, kid, from) : await f(b, local, ip, from) } };
    } catch (e) {
      if (!e.code) console.error(e);
      return { code: 409, o: { error: e.code || 'failed', left: e.left, missed: e.missed, why: local && !/^(password|locked)$/.test(e.code || '') ? String(e.message || '').slice(0, 80) : undefined } };
    }
  }
  const handler = (local, own = () => `${lan()}:${phone?.address()?.port}`) => (q, s) => {
    const send = (c, o, h = {}) => { s.writeHead(c, { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', ...h }); s.end(JSON.stringify(o)); };
    // Only our own addresses may ask: this keeps other web pages (and tricks with names) away from the switch.
    const mine = local ? [`127.0.0.1:${port0()}`, `localhost:${port0()}`] : [own()];
    if (!mine.includes(q.headers.host)) { s.writeHead(421, SAFE); return s.end(); }
    if (q.headers.origin && !mine.includes(q.headers.origin.replace(/^http:\/\//, ''))) return send(403, { error: 'origin' });
    let url; try { url = new URL(q.url, 'http://x'); } catch { return send(400, { error: 'path' }); }
    const ip = local ? home.me?.ip : String(q.socket.remoteAddress).replace('::ffff:', '');
    if (url.pathname.startsWith('/api/')) {
      if (q.headers['x-home'] !== '1') return send(403, { error: 'header' });
      const owner = local || same(q.headers['x-key'], keep.d.phoneKey), kid = owner ? null : home.family.kidOf(same, q.headers['x-key']);
      if (!owner && !kid) return send(401, { error: 'key' });
      if (url.pathname === '/api/version' && q.method === 'GET') return send(200, { version: VERSION });
      if (url.pathname === '/api/live' && q.method === 'GET') {
        s.writeHead(200, { ...SAFE, 'Content-Type': 'text/event-stream' });
        const me = { send: o => s.write(`data: ${JSON.stringify(o)}\n\n`), end: () => s.end(), ip, local, kid, beat: null }; streams.add(me); if (!kid) home.watch(1);
        me.beat = setInterval(() => { try { s.write(': \n\n'); } catch { drop(me); } }, 15000);
        me.beat.unref?.();
        s.on('close', () => drop(me));
        try { me.send(see(me)); } catch { drop(me); }
        return;
      }
      if (url.pathname === '/api/do' && q.method === 'POST') {
        let t = '', big = false; q.setEncoding('utf8'); q.on('error', () => {});
        q.on('data', c => { if (big) return; t += c; if (t.length > 131072) { big = true; send(413, { error: 'invalid' }); q.destroy(); } });
        q.on('end', async () => {
          if (big) return;
          let b; try { b = JSON.parse(t); } catch { return send(400, { error: 'failed' }); }
          const r = await run(b || {}, { local, ip, kid }); send(r.code, r.o);
        });
        return;
      }
      return send(404, { error: 'path' });
    }
    if (q.method !== 'GET') return send(405, { error: 'method' });
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { return send(400, { error: 'path' }); }
    const file = path.normalize(path.join(WEB, pathname === '/' ? 'index.html' : pathname));
    if (!file.startsWith(WEB + path.sep)) return send(404, {});
    readStatic(file, (e, entry) => {
      if (e) return send(404, { error: 'file' });
      const useGz = !!(entry.gz && /\bgzip\b/i.test(String(q.headers['accept-encoding'] || '')));
      const body = useGz ? entry.gz : entry.raw;
      s.writeHead(200, { ...SAFE, 'Content-Type': entry.type, 'Content-Length': body.length, ...(useGz ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}) });
      s.end(body);
    });
  };
  const main = http.createServer(handler(true)), port0 = () => main.address()?.port;
  async function setPhone(on) {
    if (on === !!phone) return;
    if (!on) {
      const p = phone; phone = null;
      for (const s of [...streams]) if (!s.local && !s.phone) s.end();
      p.close(); p.closeAllConnections?.(); setFar(false);
    } else {
      const ip = lan(); if (!ip) throw Object.assign(new Error('nonet'), { code: 'nonet' });
      const p = http.createServer(handler(false));
      await new Promise((ok, no) => { p.once('error', no); p.listen(phonePort, ip, ok); });
      phone = p; await setFar(true);
    }
    keep.d.phone = on; keep.saveNow(); home.push();
  }
  // The same remote on the owner's private network, so it also works away from home. Nothing is opened to the internet.
  async function setFar(on) {
    const ip = on && phone ? far() : '';
    if (away && away.ip !== ip) { const a = away; away = null; a.srv.close(); a.srv.closeAllConnections?.(); home.push(); }
    if (!ip || away) return;
    const srv = http.createServer(handler(false, () => `${ip}:${srv.address()?.port}`));
    try { await new Promise((ok, no) => { srv.once('error', no); srv.listen(phonePort, ip, ok); }); away = { ip, srv }; home.push(); } catch (e) { console.error('far:', e.code); }
  }
  const lookFar = setInterval(() => { setFar(true).catch(() => {}); }, 30000); lookFar.unref();
  const lookNew = setInterval(() => { updates.daily().then(yes => { if (yes) { home.push(); home.notify('update', ['Νέα έκδοση του Διακόπτη', 'A new version of Homeswitch'], [`Βγήκε η ${updates.found.version}. Μπαίνει με ένα πάτημα, από τις Ρυθμίσεις.`, `Version ${updates.found.version} is out. One press in Settings installs it.`]); } }).catch(() => {}); }, 60000); lookNew.unref();
  return {
    listen: () => new Promise((ok, no) => { main.once('error', no); main.listen(port, '127.0.0.1', () => ok(main.address().port)); }),
    setPhone, phoneLink, outside,
    farLink,
    close: () => { outside.stop(); speed.stop(); clearInterval(lookFar); clearInterval(lookNew); away?.srv.close(); away?.srv.closeAllConnections?.(); for (const s of [...streams]) drop(s); main.close(); main.closeAllConnections?.(); phone?.close(); phone?.closeAllConnections?.(); },
  };
}

export async function begin({ port = Number(process.env.PORT) || 8795, makersFile = path.join(here, 'makers.json') } = {}) {
  let makers = {}; try { makers = JSON.parse(fs.readFileSync(makersFile, 'utf8')); } catch {}
  const keep = new Keep(), home = new Home(keep, { makers, wifi }), bye = () => { home.stop(); s.close(); process.exit(0); }, s = serve(home, keep, { port, onQuit: () => bye() });
  const p = await s.listen(); standGuard(keep, { leave: () => { home.stop(); s.close(); } });
  await home.start();
  if (keep.d.phone || process.env.PHONE === '1') await s.setPhone(true).catch(e => console.error('phone:', e.code));
  if (process.env.PHONE === '1' && s.phoneLink()) console.log('open on a phone of this Wi-Fi: ' + s.phoneLink());
  s.outside.start();
  process.once('SIGINT', bye); process.once('SIGTERM', bye);
  return { home, server: s, port: p };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  begin().then(r => console.log(`http://127.0.0.1:${r.port}/`), e => { console.error(e.code === 'EADDRINUSE' ? 'already running' : e); process.exit(1); });
}
