// Cosmote Speedport Plus 2: speaks to the router's own web pages inside the home. Nothing goes to the internet.
import https from 'node:https';
import http from 'node:http';
import crypto from 'node:crypto';
import { RouterError, mac } from './deco.mjs';

const md5 = s => crypto.createHash('md5').update(s).digest('hex');
// The sign-in page locks what is typed: AES-256-CBC, key = md5 of a word the page carries, then "text::iv" in base64.
export function seal(text, word) {
  const iv = crypto.randomBytes(16).toString('base64').slice(0, 16), c = crypto.createCipheriv('aes-256-cbc', Buffer.from(md5(word)), Buffer.from(iv));
  return Buffer.from(Buffer.concat([c.update(text, 'utf8'), c.final()]).toString('base64') + '::' + iv).toString('base64');
}
const plain = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const MAC = /\b[0-9A-F]{2}(?::[0-9A-F]{2}){5}\b/i;
const cell = (row, head) => plain((new RegExp(`<td[^>]*headers=['"]${head}['"][^>]*>([\\s\\S]*?)</td>`, 'i').exec(row) || [])[1]);
const list = (html, name) => { try { return JSON.parse(new RegExp(`\\b${name}\\s*=\\s*(\\[[^\\]]*\\])`).exec(html)[1]); } catch { return null; } };

export function normalizeBand(raw, wired = false) {
  const s = String(raw || '');
  if (wired || /ethernet|\blan\b|wired/i.test(s)) return 'wired';
  if (/6\s*g/i.test(s)) return '6g';
  if (/5\s*g/i.test(s)) return '5g';
  if (/2\.?4\s*g/i.test(s)) return '2.4g';
  if (/wi-?fi|wlan|wireless/i.test(s)) return 'wifi';
  return '';
}

// Who is on the router: the page lists those connected now and, further down, those it remembers.
export function readHosts(html) {
  const on = list(html, 'onlineHostMAC')?.map(mac), split = html.search(/offline-device-host-name|id=['"]offline/i), out = new Map();
  for (const m of html.matchAll(/<tr[\s\S]*?<\/tr>/gi)) {
    const id = MAC.exec(m[0])?.[0]; if (!id) continue; const k = mac(id), online = on ? on.includes(k) : split < 0 || m.index < split; if (out.has(k) && !online) continue;
    const link = plain((/<u>([\s\S]*?)<\/u>/i.exec(m[0]) || [])[1]) || cell(m[0], 'host-name'), way = cell(m[0], '(?:offline-device-)?conn?ection-type');
    const wired = /ethernet|\blan\b/i.test(way);
    out.set(k, { mac: k, ip: /\b\d{1,3}(?:\.\d{1,3}){3}\b/.exec(plain(m[0]))?.[0] || '', name: MAC.test(link) || link === '*' ? '' : link, type: '', online, down: 0, up: 0, wired, band: normalizeBand(way, wired) });
  }
  const names = list(html, 'onlineHostNameArr') || []; on?.forEach((k, i) => { if (k && !out.has(k)) out.set(k, { mac: k, ip: '', name: MAC.test(names[i]) ? '' : plain(names[i]), type: '', online: true, down: 0, up: 0, wired: false, band: 'wifi' }); });
  if (!out.size && !on && !/host-name|connected.devices/i.test(html)) throw new RouterError('unsupported', 'no device list');
  return [...out.values()];
}
// The rules for devices: on or off, "everyone but the listed" or "only the listed", and the list itself.
export function readRules(html) {
  const flag = n => { const m = new RegExp(`\\b${n}\\s*=\\s*(true|false)`).exec(html); return m ? m[1] === 'true' : null; }, enabled = flag('jsEnableMD'), allowAll = flag('jsAllowAll');
  if (enabled === null || allowAll === null) throw new RouterError('unsupported', 'no block list'); const rules = [];
  for (const [row] of html.matchAll(/<tr[\s\S]*?<\/tr>/gi)) { const id = MAC.exec(cell(row, 'blocked-mac-address'))?.[0], del = /(?:[?&]del=|\bid=['"]delete_)([\d_]+)/.exec(row)?.[1] || ''; if (id) rules.push({ mac: mac(id), name: cell(row, 'blocked-device-name'), id: del, always: !/\d{1,2}:\d{2}/.test(cell(row, 'blocked-time')) }); }
  return { enabled, allowAll, rules };
}
const said = html => [...String(html).matchAll(/alert\(\s*(["'])([\s\S]*?)\1/g)].map(m => plain(m[2])).filter(Boolean).join(' ').slice(0, 120);
const outside = (html, to) => /login\.php|index\.php/.test(to || '') || /Please Login First/i.test(html) || (html.length < 1500 && /location\.(href|replace)[^;]*(index|login)\.php/.test(html)) || (/id=['"]enc_data['"]/.test(html) && /check\.php/.test(html));

// Priority queue so user button presses always run ahead of background polling.
class PriorityQueue {
  constructor() { this.hi = []; this.lo = []; this.busy = false; }
  run(job, high = false) {
    return new Promise((resolve, reject) => {
      (high ? this.hi : this.lo).push({ job, resolve, reject });
      this.#pump();
    });
  }
  async #pump() {
    if (this.busy) return;
    const item = this.hi.shift() || this.lo.shift();
    if (!item) return;
    this.busy = true;
    try { item.resolve(await item.job()); }
    catch (e) { item.reject(e); }
    finally { this.busy = false; this.#pump(); }
  }
}

export class Speedport {
  static flow = false; static oneByOne = true; // takes one device at a time, and slowly
  constructor(host, { port, plain = false } = {}) {
    this.host = host; this.port = port || (plain ? 80 : 443); this.plain = plain;
    this.jar = new Map(); this.q = new PriorityQueue(); this.in = false; this.kind = 'speedport';
    this.lastMs = null; this.agent = null;
  }
  close() { this.agent?.destroy(); this.agent = null; }
  #pool() {
    if (!this.agent) this.agent = new (this.plain ? http : https).Agent({ keepAlive: true, keepAliveMsecs: 10000, maxSockets: 2, maxFreeSockets: 1, ...(this.plain ? {} : { rejectUnauthorized: false }) });
    return this.agent;
  }

  static async probe(host, opt) {
    const s = new Speedport(host, opt);
    try {
      const p = await s.#ask('GET', '/login.php', null, 3500);
      const n = plain((/<title>([\s\S]*?)<\/title>/i.exec(p.text) || [])[1]);
      return /speedport/i.test(n) && /check\.php/.test(p.text) && /enc_data/.test(p.text) ? { kind: 'speedport', name: n } : null;
    } catch { return null; }
  }

  #ask(method, path, form, ms = 12000) {
    return new Promise((ok, no) => {
      const t0 = Date.now();
      const body = form ? Buffer.from(new URLSearchParams(form).toString()) : null, home = `${this.plain ? 'http' : 'https'}://${this.host}${[80, 443].includes(this.port) ? '' : ':' + this.port}`, set = path.includes('actionHandler/');
      const q = (this.plain ? http : https).request({ host: this.host, port: this.port, method, path, rejectUnauthorized: false, timeout: ms, agent: this.agent || false, headers: { Accept: '*/*', ...(this.jar.size ? { Cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Content-Length': body.length, Origin: home, Referer: home + (set ? '/managed_devices.php' : '/login.php') } : {}), ...(set ? { 'X-Requested-With': 'XMLHttpRequest', csrfp_token: this.jar.get('csrfp_token') || '' } : {}) } }, s => {
        for (const c of s.headers['set-cookie'] || []) { const i = c.indexOf('='), v = c.slice(i + 1).split(';')[0]; if (!v || v === 'deleted') this.jar.delete(c.slice(0, i)); else this.jar.set(c.slice(0, i), v); }
        const parts = []; s.on('data', x => parts.push(x)); s.on('end', () => {
          this.lastMs = Date.now() - t0;
          const text = Buffer.concat(parts).toString('utf8');
          if (s.statusCode >= 400) return no(new RouterError('router', 'http ' + s.statusCode));
          ok({ text, to: s.headers.location || '' });
        });
      });
      q.on('timeout', () => q.destroy(new RouterError('away', 'timeout'))); q.on('error', e => no(e instanceof RouterError ? e : new RouterError('away', e.code || e.message))); q.end(body || undefined);
    });
  }

  async login(password, user = 'admin') {
    this.in = false; this.jar.clear(); this.#pool(); const page = await this.#ask('GET', '/login.php'), word = /\bvar\s+oNORy36t65\s*=\s*['"]([^'"]+)['"]/.exec(page.text)?.[1]; if (!word) throw new RouterError('router', 'sign-in page changed');
    const r = await this.#ask('POST', '/check.php', { enc_data: seal(`{"username":"${seal(user, word)}","password":"${seal(password, word)}"}`, word) }, 20000), note = said(r.text), after = r.to + ' ' + (r.text.length < 4000 ? r.text : '');
    if (/lock|too many|minutes/i.test(note)) throw new RouterError('locked', note); if (/another|already|in use/i.test(note)) throw new RouterError('busy', note); if (/incorrect|wrong|denied|invalid|fail/i.test(note)) throw new RouterError('password', note);
    const see = await this.#ask('GET', '/connected_devices_computers.php'); if (/password_change|change_password|reset_pwd|wizard/i.test(after + ' ' + see.to)) throw new RouterError('newpassword', 'the router wants a new password first');
    if (outside(see.text, see.to)) throw new RouterError(note || /login\.php|history\.back/.test(after) ? 'password' : 'router', note || 'not signed in after check'); this.in = true; this.password = password; this.user = user; return true;
  }

  // One question at a time; signs in again once if the router forgot us.
  #run(job, high = false) { return this.q.run(job, high); }
  async #ensure() { if (!this.in) { if (!this.password) throw new RouterError('password', 'not signed in'); await this.login(this.password, this.user); } }
  async #page(path) {
    await this.#ensure();
    let r = await this.#ask('GET', path);
    if (outside(r.text, r.to)) {
      await this.login(this.password, this.user);
      r = await this.#ask('GET', path);
      if (outside(r.text, r.to)) throw new RouterError('session', 'signed out');
    }
    return r.text;
  }
  async #set(form) {
    await this.#ensure();
    let r = await this.#ask('POST', '/actionHandler/ajax_managed_devices.php', form, 45000);
    // Recover seamlessly if the router expired our session/CSRF token between reads and writes.
    if (outside(r.text, r.to)) {
      await this.login(this.password, this.user);
      await this.#ask('GET', '/managed_devices.php').catch(() => {});
      r = await this.#ask('POST', '/actionHandler/ajax_managed_devices.php', form, 45000);
      if (outside(r.text, r.to)) { this.in = false; throw new RouterError('session', 'signed out'); }
    }
    let a; try { a = JSON.parse(r.text); } catch { a = plain(r.text); } return String(a ?? '');
  }

  clients() { return this.#run(async () => readHosts(await this.#page('/connected_devices_computers.php')), false); }
  async #rules() { return readRules(await this.#page('/managed_devices.php')); }
  blocked() { return this.#run(async () => { const r = await this.#rules(); return r.enabled && r.allowAll ? r.rules.filter(x => x.always).map(x => ({ mac: x.mac, name: x.name, type: '' })) : []; }, false); }

  // Changes one or more devices with priority + progress + automatic retry if row IDs shift on delete.
  setBlocked(want, on, { onProgress } = {}) {
    return this.#run(async () => {
      const ids = want.map(d => mac(d.mac));
      let r = await this.#rules();
      if (on) {
        // "Only the listed may connect" would cut the whole house, and sleeping rules of the owner must not wake up by accident.
        if (!r.allowAll) throw new RouterError('rules', 'only listed devices are allowed');
        if (!r.enabled && r.rules.some(x => !ids.includes(x.mac))) throw new RouterError('rules', 'older rules are switched off');
        if (!r.enabled) await this.#set({ set: 'true', UMDStatus: 'Enabled' });
        const todo = want.filter(d => !r.rules.some(x => x.mac === mac(d.mac) && x.always));
        let done = 0;
        for (const d of todo) {
          await this.#set({ add: 'true', type: 'Block', name: String(d.name || 'device').normalize('NFKD').replace(/[^A-Za-z0-9 _.-]/g, '').trim().slice(0, 30) || 'device', mac: mac(d.mac), block: 'true' });
          done++;
          onProgress?.(done, todo.length, mac(d.mac));
        }
      } else {
        // Delete in descending ID order so row indices do not shift under us; verify and do one clean second pass if needed.
        const removePass = async (rules) => {
          const todo = rules.filter(x => ids.includes(x.mac) && x.always && x.id)
            .sort((a, b) => Number(b.id.split('_')[0] || 0) - Number(a.id.split('_')[0] || 0));
          let done = 0;
          for (const x of todo) {
            await this.#set({ del: x.id });
            done++;
            onProgress?.(done, todo.length, x.mac);
          }
          return todo.length;
        };
        const removed = await removePass(r.rules);
        if (removed > 0) {
          r = await this.#rules();
          const stillThere = r.rules.filter(x => ids.includes(x.mac) && x.always && x.id);
          if (stillThere.length) await removePass(r.rules);
        }
      }
      r = await this.#rules();
      const now = new Set(r.enabled && r.allowAll ? r.rules.filter(x => x.always).map(x => x.mac) : []);
      return { blocked: now, missed: ids.filter(m => now.has(m) !== on) };
    }, true);
  }
  async nodes() { return []; }
  // For fitting a new firmware: a page of the router as text, without anything that is a password.
  peek(name) { if (!['connected_devices_computers.php', 'managed_devices.php'].includes(name)) throw new RouterError('unsupported', 'page'); return this.#run(async () => (await this.#page('/' + name)).replace(/<input[^>]*(password|passphrase|psk|key)[^>]*>/gi, '<input hidden-here>').replace(/((?:pass|psk|key|secret|pin)\w*\s*[=:]\s*)(["'])[^"']*\2/gi, '$1$2…$2'), true); }
}
