// TP-Link Deco: speaks to the router's own web interface inside the home (HTTPS or HTTP). Nothing goes to the internet.
import https from 'node:https';
import http from 'node:http';
import crypto from 'node:crypto';

const b64u = hex => Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex').toString('base64url');
const rsaKey = ([n, e]) => ({ bytes: Math.ceil(n.length / 2), key: crypto.createPublicKey({ key: { kty: 'RSA', n: b64u(n), e: b64u(e) }, format: 'jwk' }) });
// The router's page pads with PKCS#1 v1.5 and writes hex.
const rsa = (k, text) => {
  const src = Buffer.from(text, 'utf8'), step = k.bytes - 11; let out = '';
  for (let i = 0; i < src.length; i += step) out += crypto.publicEncrypt({ key: k.key, padding: crypto.constants.RSA_PKCS1_PADDING }, src.subarray(i, i + step)).toString('hex');
  return out;
};
const digits = () => { let s = String(1 + crypto.randomInt(9)); while (s.length < 16) s += crypto.randomInt(10); return s; };
const name64 = s => { try { const t = Buffer.from(String(s || ''), 'base64').toString('utf8'); return /\uFFFD/.test(t) ? String(s) : t.trim(); } catch { return String(s || ''); } };
export const mac = s => String(s || '').replace(/[^0-9a-f]/gi, '').toUpperCase().replace(/(..)(?=.)/g, '$1:');
const wire = m => mac(m).replace(/:/g, '-');
// After signing in, -5002 no longer means a wrong password: the router has forgotten us and wants a new sign-in.
const gone = c => Number(c) === -5002 || /timeout/i.test(String(c));
const isErr = c => c !== undefined && c !== null && c !== 0 && c !== '0' && c !== '';

function normBand(raw, wired) {
  if (wired) return 'wired';
  const s = String(raw || '');
  if (/6g|band6/i.test(s)) return '6g';
  if (/5g|band5/i.test(s)) return '5g';
  if (/2\.?4|band2/i.test(s)) return '2.4g';
  return s ? 'wifi' : '';
}

export class RouterError extends Error { constructor(code, message, more = {}) { super(message); this.code = code; Object.assign(this, more); } }

export class Deco {
  constructor(host, { port, plain = false } = {}) {
    this.host = host; this.port = port || (plain ? 80 : 443); this.plain = plain;
    this.stok = null; this.cookie = ''; this.turn = 0; this.lines = {}; this.entering = null; this.kind = 'deco';
    this.lastMs = null; this.agent = null;
  }
  static flow = true;
  close() { this.agent?.destroy(); this.agent = null; }
  #pool() {
    if (!this.agent) this.agent = new (this.plain ? http : https).Agent({ keepAlive: true, keepAliveMsecs: 10000, maxSockets: 2, maxFreeSockets: 1, ...(this.plain ? {} : { rejectUnauthorized: false }) });
    return this.agent;
  }

  // Probes both HTTPS (443) and HTTP (80) unless caller explicitly chose plain/port, because Deco M4R/E4/S4 often serve LuCI over plain HTTP.
  static async probe(host, opt = {}) {
    const tries = opt.port || opt.plain !== undefined ? [opt] : [{ plain: false }, { plain: true }];
    const results = await Promise.all(tries.map(async o => {
      const d = new Deco(host, o);
      try {
        const k = await d.#open('/login?form=keys', { operation: 'read' }, 3200);
        return Array.isArray(k.result?.password) ? { kind: 'deco', plain: !!o.plain, port: o.port } : null;
      } catch { return null; }
    }));
    return results.find(Boolean) || null;
  }

  #raw(path, body, type, ms = 9000) {
    return new Promise((ok, no) => {
      const t0 = Date.now(), turn = this.turn, data = Buffer.from(body), lib = this.plain ? http : https;
      const q = lib.request({ host: this.host, port: this.port, method: 'POST', path: `/cgi-bin/luci/;stok=${this.stok || ''}${path}`, rejectUnauthorized: false, timeout: ms, agent: this.agent || false,
        headers: { 'Content-Type': type, 'Content-Length': data.length, ...(this.cookie ? { Cookie: this.cookie } : {}) } }, s => {
        const set = s.headers['set-cookie']; if (set && turn === this.turn) this.cookie = set.map(c => c.split(';')[0]).join('; ');
        const parts = []; s.on('data', c => parts.push(c)); s.on('end', () => {
          this.lastMs = Date.now() - t0;
          const text = Buffer.concat(parts).toString('utf8');
          if (s.statusCode === 403 || s.statusCode === 401) return no(new RouterError('session', 'signed out'));
          if (s.statusCode !== 200) return no(new RouterError('router', 'http ' + s.statusCode));
          try { ok(JSON.parse(text)); } catch { no(new RouterError(text.trim() ? 'router' : 'session', 'no json')); }
        });
      });
      q.on('timeout', () => q.destroy(new RouterError('away', 'timeout'))); q.on('error', e => no(e instanceof RouterError ? e : new RouterError('away', e.code || e.message))); q.end(data);
    });
  }
  #open(path, obj, ms) { return this.#raw(path, JSON.stringify(obj), 'application/json', ms); }

  async #sealed(path, obj, login, ms) {
    const aes = this.aes, c = crypto.createCipheriv('aes-128-cbc', aes.key, aes.iv);
    const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]).toString('base64');
    const s = this.seq + data.length, sign = rsa(this.signKey, (login ? `k=${aes.key}&i=${aes.iv}&` : '') + `h=${this.hash}&s=${s}`);
    // Announced as JSON, as the router's own page does. As a form the router answers "no such callback".
    const r = await this.#raw(path, `sign=${sign}&data=${encodeURIComponent(data)}`, 'application/json', ms);
    if (!r.data) {
      const ec = r.error_code ?? r.errorcode;
      if (isErr(ec)) throw new RouterError(gone(ec) ? 'session' : 'router', String(ec));
      throw new RouterError('session', 'empty');
    }
    const d = crypto.createDecipheriv('aes-128-cbc', aes.key, aes.iv);
    let out; try { out = JSON.parse(Buffer.concat([d.update(Buffer.from(r.data, 'base64')), d.final()]).toString('utf8')); } catch { throw new RouterError('session', 'cannot read answer'); }
    if (!login && gone(out.error_code ?? out.errorcode)) throw new RouterError('session', 'signed out');
    return out;
  }

  login(password) { const mine = this.#signIn(password).finally(() => { if (this.entering === mine) this.entering = null; }); return this.entering = mine; }
  async #signIn(password) {
    this.stok = null; this.cookie = ''; this.turn++; this.#pool();
    const keys = await this.#open('/login?form=keys', { operation: 'read' }), auth = await this.#open('/login?form=auth', { operation: 'read' });
    const pw = rsaKey(keys.result.password); this.signKey = rsaKey(auth.result.key); this.seq = Number(auth.result.seq);
    this.aes = { key: digits(), iv: digits() }; this.hash = crypto.createHash('md5').update('admin' + password).digest('hex');
    const r = await this.#sealed('/login?form=login', { params: { password: rsa(pw, password) }, operation: 'login' }, true);
    const ec = r.error_code ?? r.errorcode;
    if (isErr(ec) || !r.result?.stok) {
      const c = Number(ec), left = r.result?.attemptsAllowed;
      if (c === -5002) throw new RouterError('password', 'wrong password', { left });
      if (c === -5001) throw new RouterError('busy', 'someone else is signed in');
      if (c === -5003 || c === -5007) throw new RouterError('locked', 'too many tries');
      throw new RouterError('router', 'login ' + ec + (r.msg ? ' ' + r.msg : ''));
    }
    this.stok = r.result.stok; this.password = password; return true;
  }

  // Two lines, one for reading and one for orders, each with one question at a time. On a real Deco the list of devices takes 3 to 6 seconds,
  // and a short question is answered meanwhile: a press never waits behind a list.
  #line(name, job) { const mine = (this.lines[name] || Promise.resolve()).then(job); this.lines[name] = mine.catch(() => {}); return mine; }
  // The router keeps a single sign-in, so both lines share it: whoever finds it lost renews it, and the other one uses the new one.
  async #enter(old) {
    if (this.entering) await this.entering.catch(() => {});
    if (this.stok && this.stok !== old) return;
    if (this.entering) return this.entering;
    if (!this.password) throw new RouterError('password', 'not signed in');
    await this.login(this.password);
  }
  async #go(path, obj, ms) {
    if (!this.stok || this.entering) await this.#enter(null);
    const stok = this.stok;
    try { return await this.#sealed(path, obj, false, ms); }
    catch (e) { if (e.code !== 'session') throw e; await this.#enter(stok); return this.#sealed(path, obj, false, ms); }
  }
  async #ok(path, obj, ms) {
    const r = await this.#go(path, obj, ms);
    const ec = r.error_code ?? r.errorcode;
    if (isErr(ec)) throw new RouterError('router', String(ec));
    return r.result;
  }

  async clients() {
    const r = await this.#line('read', () => this.#ok('/admin/client?form=client_list', { operation: 'read', params: { device_mac: 'default' } }));
    return (Array.isArray(r?.client_list) ? r.client_list : []).map(c => {
      const rawBand = [].concat(c.connection_type || '').join(',');
      const wired = c.wire_type === 'wired' || /wired/i.test(rawBand);
      return {
        mac: mac(c.mac), ip: c.ip && c.ip !== 'UNKNOWN' ? c.ip : '', name: name64(c.name), type: c.client_type || '',
        online: c.online !== false,
        rates: [c.down_speed, c.up_speed].every(n => n != null && n !== '' && Number.isFinite(+n) && +n >= 0),
        down: Math.max(0, Number(c.down_speed) || 0), up: Math.max(0, Number(c.up_speed) || 0),
        wired, band: normBand(rawBand, wired), nodeMac: c.owner_mac ? mac(c.owner_mac) : '',
      };
    });
  }
  blocked(now = false) { return this.#line(now ? 'order' : 'read', () => this.#closed()); }
  async #closed() {
    const r = await this.#ok('/admin/client?form=black_list', { operation: 'list' }), l = r?.client_list;
    if (!Array.isArray(l)) { if (l && typeof l === 'object' && !Object.keys(l).length) return []; throw new RouterError('unsupported', 'no block list'); }
    return l.map(c => ({ mac: mac(c.mac), name: name64(c.name), type: c.client_type || '' }));
  }
  // Changes one or more devices, with firmware operation fallback and read-back verification.
  setBlocked(list, on, more) { return this.#line('order', () => this.#change(list, on, more)); }
  async #change(list, on, { onProgress } = {}) {
    const now = new Set((await this.#closed()).map(b => b.mac)), todo = list.filter(d => now.has(mac(d.mac)) !== on);
    if (todo.length) {
      const payload = on
        ? todo.map(d => ({ mac: wire(d.mac), name: Buffer.from(d.name || 'device', 'utf8').toString('base64'), client_type: d.type || 'other' }))
        : todo.map(d => wire(d.mac));
      try {
        await this.#ok('/admin/client?form=black_list', { operation: on ? 'block' : 'unblock', params: { client_list: payload } }, 15000);
      } catch (e) {
        // Fallback for Deco firmwares that expect 'add'/'remove' instead of 'block'/'unblock'.
        if (e.code === 'router') {
          await this.#ok('/admin/client?form=black_list', { operation: on ? 'add' : 'remove', params: { client_list: payload } }, 15000);
        } else throw e;
      }
      onProgress?.(todo.length, todo.length, mac(todo[todo.length - 1].mac));
    }
    const after = !todo.length ? now : new Set((await this.#closed()).map(b => b.mac));
    return { blocked: after, missed: list.filter(d => after.has(mac(d.mac)) !== on).map(d => mac(d.mac)) };
  }
  async nodes() {
    const r = await this.#line('read', () => this.#ok('/admin/device?form=device_list', { operation: 'read' }));
    return (r?.device_list || []).map(n => ({
      mac: mac(n.mac), ip: n.device_ip || '',
      name: n.custom_nickname ? name64(n.custom_nickname) : (n.nickname || '').replace(/_/g, ' '),
      model: n.device_model || '', main: n.role === 'master',
      online: n.group_status === 'connected' || n.inet_status === 'online',
    }));
  }
}
