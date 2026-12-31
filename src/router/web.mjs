// What every router driver shares: one question at a time, one new sign-in when the router forgot us, and reading back after every change.
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { RouterError, mac } from './deco.mjs';

export { RouterError, mac };
export const TAG = 'Diakoptis '; // our own rules inside a router carry this name, and only those are ever removed

// One request inside the home. Routers sign their own certificates, so these cannot be checked.
export const ask = (host, path, { port, tls = false, method = 'GET', headers = {}, body = null, ms = 8000 } = {}) => new Promise((ok, no) => {
  const data = body === null ? null : Buffer.from(body), q = (tls ? https : http).request({
    host, port: port || (tls ? 443 : 80), path, method, rejectUnauthorized: false, timeout: ms, agent: false,
    headers: { ...headers, ...(data ? { 'Content-Length': data.length } : {}) },
  }, s => {
    const parts = []; let size = 0;
    s.on('data', c => { size += c.length; if (size > 8e6) q.destroy(new RouterError('router', 'too long')); else parts.push(c); });
    s.on('end', () => ok({ status: s.statusCode, headers: s.headers, text: Buffer.concat(parts).toString('utf8') }));
    s.on('error', no);
  });
  q.on('timeout', () => q.destroy(new RouterError('away', 'timeout')));
  q.on('error', e => no(e instanceof RouterError ? e : new RouterError('away', e.code || e.message)));
  q.end(data);
});
export const json = r => { try { return JSON.parse(r.text); } catch { throw new RouterError('router', 'no json ' + r.status); } };
export const tryJson = r => { try { return JSON.parse(r.text); } catch { return null; } };
export const cookies = (r, old = '') => {
  const jar = new Map(old.split('; ').filter(Boolean).map(c => [c.split('=')[0], c]));
  for (const c of r.headers['set-cookie'] || []) { const p = c.split(';')[0]; jar.set(p.split('=')[0], p); }
  return [...jar.values()].join('; ');
};
export const plain = s => String(s ?? '').replace(/&#x([0-9a-f]+);?/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);?/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export const xml = s => String(s ?? '').replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
export const tag = (text, name) => { const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`).exec(text); return m ? m[1] : null; };
export const tags = (text, name) => [...String(text).matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map(m => m[1]);
export const isMac = m => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(m);

// HTTP Digest, as FRITZ!Box asks for it.
export const digest = (head, { user, password, method, path }) => {
  const f = k => new RegExp(`${k}="?([^",]+)"?`, 'i').exec(head)?.[1] || '', md5 = s => crypto.createHash('md5').update(s).digest('hex');
  const realm = /realm="([^"]*)"/i.exec(head)?.[1] || '', nonce = f('nonce'), qop = /auth/.test(f('qop')) ? 'auth' : '', cn = crypto.randomBytes(8).toString('hex'), nc = '00000001';
  const a = md5(`${user}:${realm}:${password}`), b = md5(`${method}:${path}`), r = md5(qop ? `${a}:${nonce}:${nc}:${cn}:${qop}:${b}` : `${a}:${nonce}:${b}`);
  return `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${path}", response="${r}", algorithm=MD5${qop ? `, qop=${qop}, nc=${nc}, cnonce="${cn}"` : ''}`;
};

// A driver fills in: signIn() · list() → who is connected · rules() → who is closed · change(device, close) · and, if it can, restart().
export class Box {
  static flow = false;      // does the router say how much each device uses?
  static user = 'admin';
  constructor(host, opt = {}) { this.host = host; this.port = opt.port; this.tls = !!opt.tls; this.name = opt.name || this.constructor.label; this.kind = this.constructor.kind; this.lastMs = null; this.last = new Map(); this.air = new Set(); this.known = new Map(); this.queue = Promise.resolve(); }
  #line(job) { const mine = this.queue.then(job); this.queue = mine.catch(() => {}); return mine; }
  req(path, o = {}) { const t = Date.now(); return ask(this.host, path, { port: this.port, tls: this.tls, ...o }).then(r => { this.lastMs = Date.now() - t; return r; }); }
  login(password, user) {
    return this.#line(async () => {
      this.in = false; this.password = password; this.user = String(user || '').trim() || this.constructor.user;
      try { await this.signIn(); } catch (e) { this.password = null; throw e; }
      return this.in = true;
    });
  }
  ask(job) {
    return this.#line(async () => {
      const enter = async () => { this.in = false; if (!this.password) throw new RouterError('password', 'not signed in'); await this.signIn(); this.in = true; };
      if (!this.in) await enter();
      try { return await job(); } catch (e) { if (e.code !== 'session') throw e; await enter(); return job(); }
    });
  }
  clients() { return this.ask(async () => { const l = (await this.list()).filter(c => isMac(c.mac)); for (const c of l) this.known.set(c.mac, c); return l; }); }
  blocked() { return this.ask(async () => (await this.rules()).filter(c => isMac(c.mac))); }
  setBlocked(list, on, { onProgress } = {}) {
    return this.ask(async () => {
      const read = async () => new Set((await this.rules()).map(b => b.mac)), now = await read();
      const todo = list.map(d => ({ ...d, mac: mac(d.mac) })).filter(d => isMac(d.mac) && now.has(d.mac) !== on); let done = 0;
      if (todo.length) {
        await this.before?.(on);
        for (const d of todo) { try { await this.change(d, on); } catch (e) { if (['session', 'away', 'rights', 'full'].includes(e.code)) throw e; } onProgress?.(++done, todo.length, d.mac); }
        await this.after?.(todo, on);
      }
      const then = todo.length ? await read() : now;
      return { blocked: then, missed: list.map(d => mac(d.mac)).filter(m => then.has(m) !== on) };
    });
  }
  reboot() { if (!this.restart) throw new RouterError('unsupported', 'restart'); return this.ask(() => this.restart()); }
  async nodes() { return []; }
  // Routers that only count bytes: use decimal kB/s so 125 kB/s displays as 1 Mbps.
  rate(m, down, up) {
    if ([down, up].some(n => n == null || n === '' || !Number.isFinite(+n) || +n < 0)) {
      this.last.delete(m);
      return { down: 0, up: 0, rates: false };
    }
    const now = Date.now(), o = this.last.get(m); down = Number(down); up = Number(up);
    if (o && now - o.at < 1500) return { down: o.d, up: o.u, rates: o.rates };
    const s = o ? (now - o.at) / 1000 : 0, r = { down: s && down >= o.down ? (down - o.down) / 1000 / s : 0, up: s && up >= o.up ? (up - o.up) / 1000 / s : 0 };
    r.rates = !!(o && down >= o.down && up >= o.up);
    this.last.set(m, { at: now, down, up, d: r.down, u: r.up, rates: r.rates }); return r;
  }
}
