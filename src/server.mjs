// The small program that runs at home. The computer opens it on 127.0.0.1; phones only when the owner allows it, with a key.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Home } from './home.mjs';
import { Keep } from './keep.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(here, '..', 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function serve(home, keep, { port = 8795, phonePort = 8796 } = {}) {
  const streams = new Set(); let phone = null;
  const phoneLink = () => home.me && phone ? `http://${home.me.ip}:${phone.address().port}/#${keep.d.phoneKey}` : null;
  const see = s => JSON.stringify({ ...home.view(s.ip), local: s.local, phone: s.local ? { on: !!phone, link: phoneLink() } : undefined });
  home.on('change', () => { for (const s of streams) s.res.write(`data: ${see(s)}\n\n`); });

  const acts = {
    net: b => home.net(b.ids || [], !!b.on, Number(b.minutes) || 0), close: b => home.close(b.ids || [], Number(b.minutes) || 0), power: b => home.power(b.id, !!b.on),
    edit: b => home.edit(b.id, b), look: () => { home.look(); return true; }, pairStart: b => home.pairStart(b.id), pairCode: b => home.pairCode(b.id, b.code), pairStop: b => { home.pairStop(b.id); return true; },
    login: (b, local) => { if (!local) throw Object.assign(new Error(), { code: 'computer' }); return home.login(String(b.password || ''), !!b.remember, b.user); }, forget: (b, local) => { if (!local) throw Object.assign(new Error(), { code: 'computer' }); return home.forget().then(() => true); },
    phone: async (b, local) => { if (!local) throw Object.assign(new Error(), { code: 'computer' }); if (b.fresh) { keep.d.phoneKey = crypto.randomBytes(16).toString('base64url'); for (const s of [...streams]) if (!s.local) s.res.end(); } await setPhone(!!b.on); return { link: phoneLink() }; },
  };

  // Only when started with HOME_REMOTE_LOOK=1, for fitting the app to a router's firmware.
  if (process.env.HOME_REMOTE_LOOK === '1') acts.peek = (b, local) => { if (!local) throw Object.assign(new Error(), { code: 'computer' }); return home.peek(b.page); };
  home.on('moved', async () => { if (phone) { await setPhone(false); await setPhone(true).catch(e => console.error('phone:', e.code)); } });

  const handler = local => (q, s) => {
    const send = (c, o, h = {}) => { s.writeHead(c, { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', ...h }); s.end(JSON.stringify(o)); };
    // Only our own addresses may ask: this keeps other web pages (and tricks with names) away from the switch.
    const mine = local ? [`127.0.0.1:${port0()}`, `localhost:${port0()}`] : [`${home.me?.ip}:${phone?.address()?.port}`]; if (!mine.includes(q.headers.host)) { s.writeHead(421, SAFE); return s.end(); }
    if (q.headers.origin && !mine.includes(q.headers.origin.replace(/^http:\/\//, ''))) return send(403, { error: 'origin' });
    const url = new URL(q.url, 'http://x'), ip = local ? home.me?.ip : String(q.socket.remoteAddress).replace('::ffff:', '');
    if (url.pathname.startsWith('/api/')) {
      if (q.headers['x-home'] !== '1') return send(403, { error: 'header' }); if (!local && !same(q.headers['x-key'], keep.d.phoneKey)) return send(401, { error: 'key' });
      if (url.pathname === '/api/live' && q.method === 'GET') { s.writeHead(200, { ...SAFE, 'Content-Type': 'text/event-stream' }); const me = { res: s, ip, local }; streams.add(me); home.watch(1); s.write(`data: ${see(me)}\n\n`); const beat = setInterval(() => s.write(': \n\n'), 15000); s.on('close', () => { clearInterval(beat); if (streams.delete(me)) home.watch(-1); }); return; }
      if (url.pathname === '/api/do' && q.method === 'POST') {
        let t = ''; q.on('data', c => { t += c; if (t.length > 20000) q.destroy(); }); q.on('end', async () => { try { const b = JSON.parse(t), f = Object.hasOwn(acts, b.act) && acts[b.act]; if (!f) return send(400, { error: 'act' }); send(200, { ok: true, result: await f(b, local) }); } catch (e) { send(e instanceof SyntaxError ? 400 : 409, { error: e.code || 'failed', left: e.left, why: local && !/^(password|locked)$/.test(e.code || '') ? String(e.message || '').slice(0, 80) : undefined }); if (!e.code) console.error(e); } }); return;
      }
      return send(404, { error: 'path' });
    }
    if (q.method !== 'GET') return send(405, { error: 'method' });
    const file = path.normalize(path.join(WEB, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname))); if (!file.startsWith(WEB + path.sep)) return send(404, {});
    fs.readFile(file, (e, b) => { if (e) return send(404, { error: 'file' }); s.writeHead(200, { ...SAFE, 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); s.end(b); });
  };
  const main = http.createServer(handler(true)), port0 = () => main.address()?.port;
  async function setPhone(on) { if (on === !!phone) return; if (!on) { const p = phone; phone = null; for (const s of [...streams]) if (!s.local) s.res.end(); p.close(); p.closeAllConnections?.(); } else { const p = http.createServer(handler(false)); await new Promise((ok, no) => { p.once('error', no); p.listen(phonePort, home.me.ip, ok); }); phone = p; } keep.d.phone = on; keep.saveNow(); home.push(); }
  return { listen: () => new Promise((ok, no) => { main.once('error', no); main.listen(port, '127.0.0.1', () => ok(main.address().port)); }), setPhone, phoneLink, close: () => { for (const s of streams) s.res.end(); main.close(); main.closeAllConnections?.(); phone?.close(); phone?.closeAllConnections?.(); } };
}

export async function begin({ port = Number(process.env.PORT) || 8795, makersFile = path.join(here, 'makers.json') } = {}) {
  let makers = {}; try { makers = JSON.parse(fs.readFileSync(makersFile, 'utf8')); } catch {}
  const keep = new Keep(), home = new Home(keep, { makers }), s = serve(home, keep, { port }); const p = await s.listen(); await home.start(); if (keep.d.phone || process.env.PHONE === '1') await s.setPhone(true).catch(e => console.error('phone:', e.code)); if (process.env.PHONE === '1' && s.phoneLink()) console.log('open on a phone of this Wi-Fi: ' + s.phoneLink()); return { home, server: s, port: p };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) begin().then(r => console.log(`http://127.0.0.1:${r.port}/`), e => { console.error(e.code === 'EADDRINUSE' ? 'already running' : e); process.exit(1); });
