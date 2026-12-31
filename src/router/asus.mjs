// ASUS (AsusWRT, also Merlin), through the interface of its own app. Closing uses the router's Parental Controls, "Block" for a device.
import { Box, RouterError, ask, mac, plain, tryJson } from './web.mjs';

const UA = 'asusrouter-Android-DUTUtil-1.0.0.245', ALWAYS = '2', TIMED = '1', OFF = '0', WEEK = 'W03E21000700<W04122000800';
const K = { all: 'MULTIFILTER_ALL', type: 'MULTIFILTER_ENABLE', mac: 'MULTIFILTER_MAC', name: 'MULTIFILTER_DEVICENAME', time: 'MULTIFILTER_MACFILTER_DAYTIME_V2' };
// The router writes > as &#62 with no end mark, so "1>2" arrives as "1&#622": exactly these two are read first.
const cell = s => plain(String(s ?? '').replace(/&#62;?/g, '>').replace(/&#60;?/g, '<'));
export class Asus extends Box {
  static kind = 'asus'; static label = 'ASUS';
  static async probe(host, opt = {}) {
    for (const o of opt.port ? [opt] : [{ tls: false }, { tls: true, port: 8443 }, { tls: true }]) {
      const r = await ask(host, '/Main_Login.asp', { ...o, ms: 2500 }).catch(() => null); if (!r || r.status !== 200) continue;
      if (/ASUS Login|asus_token|login_authorization/i.test(r.text)) { const m = /(?:prod_titlename[^>]*>|ModelName\s*=\s*["'])\s*([\w .+-]{3,30})/.exec(r.text)?.[1]?.trim(); return { name: m ? `ASUS ${m.replace(/^ASUS /i, '')}` : 'ASUS', ...o }; }
    }
    return null;
  }
  async #send(path, body) {
    const r = await this.req('/' + path, { ...(body === undefined ? {} : { method: 'POST', body }), headers: { 'User-Agent': UA, ...(this.token ? { Cookie: `asus_token=${this.token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }) } });
    if (r.status !== 200) throw new RouterError('router', `${path.split('?')[0]} ${r.status}`);
    const e = /"error_status"\s*:\s*"?(\d+)/.exec(r.text)?.[1];
    if (e) throw new RouterError(e === '3' ? 'password' : e === '7' || e === '10' ? 'locked' : e === '9' ? 'busy' : this.token ? 'session' : 'router', 'status ' + e);
    return r;
  }
  async signIn() {
    this.token = ''; const j = tryJson(await this.#send('login.cgi', 'login_authorization=' + encodeURIComponent(Buffer.from(`${this.user}:${this.password}`).toString('base64'))));
    if (!j?.asus_token) throw new RouterError('router', 'no token'); this.token = j.asus_token;
  }
  async #get(...hooks) { const j = tryJson(await this.#send('appGet.cgi?hook=' + encodeURIComponent(hooks.join(';')))); if (!j) throw new RouterError('session', 'no answer'); return j; }
  async list() {
    const l = (await this.#get('get_clientlist()')).get_clientlist || {};
    return Object.values(l).filter(c => c && typeof c === 'object' && c.mac).map(c => { const w = Number(c.isWL) || 0; return { mac: mac(c.mac), ip: c.ip || '', name: plain(c.nickName || c.name), type: '', online: String(c.isOnline) === '1', down: 0, up: 0, wired: !w, band: ['wired', '2.4g', '5g'][w] || 'wifi' }; });
  }
  // The rules are five columns that lie side by side: every change writes all of them, so nothing of the owner's gets lost.
  async #table() {
    const r = await this.#get(...Object.values(K).map(k => `nvram_get(${k})`)), col = k => { const s = cell(r[k]); return s === '' ? [] : s.split('>'); };
    if (r[K.mac] === undefined) throw new RouterError('unsupported', 'parental control');
    const m = col(K.mac), n = col(K.name), y = col(K.type), t = col(K.time);
    return { on: String(r[K.all]) === '1', rows: m.map((x, i) => ({ mac: mac(x), raw: x, name: n[i] || '', type: y[i] || OFF, time: t[i] || WEEK })) };
  }
  async rules() { const t = await this.#table(); return t.on ? t.rows.filter(r => r.type === ALWAYS).map(r => ({ mac: r.mac, name: r.name, type: '' })) : []; }
  async before() { this.sheet = await this.#table(); if (!this.sheet.on) for (const r of this.sheet.rows) r.type = OFF; } // rules that slept while the feature was off keep sleeping
  async change(d, on) {
    const rows = this.sheet.rows, old = rows.find(r => r.mac === d.mac);
    if (on) { if (old) { (this.was ||= new Map()).set(d.mac, old.type); old.type = ALWAYS; } else rows.push({ mac: d.mac, raw: d.mac, name: String(d.name || d.mac).replace(/[<>&"'\\]/g, ' ').slice(0, 32), type: ALWAYS, time: WEEK }); }
    else if (old) { if (old.time !== WEEK) old.type = this.was?.get(d.mac) ?? TIMED; // the owner’s own hours come back as they were
      else rows.splice(rows.indexOf(old), 1); }
  }
  async after() {
    const c = k => this.sheet.rows.map(r => r[k]).join('>');
    await this.#send('applyapp.cgi', encodeURIComponent(JSON.stringify({ action_mode: 'apply', rc_service: 'restart_firewall', [K.all]: '1', [K.type]: c('type'), [K.mac]: c('raw'), [K.name]: c('name'), [K.time]: c('time') })));
    for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, i ? 700 : 250)); const t = await this.#table().catch(() => null); if (t && t.rows.length === this.sheet.rows.length) break; }
  }
  async restart() { await this.#send('applyapp.cgi', encodeURIComponent(JSON.stringify({ action_mode: 'reboot' }))); return true; }
}