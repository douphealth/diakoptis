// Ubiquiti UniFi: a gateway that runs UniFi OS, or the Network application on its own (port 8443). Wants a local account without two-step sign-in.
import { Box, RouterError, ask, cookies, mac, tryJson } from './web.mjs';

export class Unifi extends Box {
  static kind = 'unifi'; static label = 'UniFi'; static flow = true;
  static async probe(host, opt = {}) {
    const [a, b] = await Promise.all([
      ask(host, '/api/system', { port: opt.port || 443, tls: opt.tls ?? true, ms: 2500 }).catch(() => null),
      opt.port ? null : ask(host, '/status', { port: 8443, tls: true, ms: 2500 }).catch(() => null)]);
    const s = a?.status === 200 && tryJson(a); if (s?.hardware) return { name: `UniFi ${s.hardware.shortname || s.name || ''}`.trim().slice(0, 40), port: opt.port || 443, tls: opt.tls ?? true, os: true };
    const c = b?.status === 200 && tryJson(b); return c?.meta?.server_version ? { name: 'UniFi Network', port: 8443, tls: true, os: false } : null;
  }
  constructor(host, o) { super(host, o); this.os = o?.os !== false; }
  async #api(path, body, open) {
    const r = await this.req(path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : null, headers: { Cookie: this.jar || '', ...(this.csrf ? { 'X-CSRF-Token': this.csrf } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) } });
    this.csrf = r.headers['x-updated-csrf-token'] || r.headers['x-csrf-token'] || this.csrf;
    if (open) return r;
    if (r.status === 401) throw new RouterError('session', 'signed out'); if (r.status === 403) throw new RouterError('rights', path);
    const j = tryJson(r); if (r.status !== 200 || j?.meta?.rc !== 'ok') throw new RouterError(/LoginRequired/.test(j?.meta?.msg || '') ? 'session' : /NoPermission/.test(j?.meta?.msg || '') ? 'rights' : 'router', `${path} ${j?.meta?.msg || r.status}`);
    return j.data || [];
  }
  #site(p) { return `${this.os ? '/proxy/network' : ''}/api/s/default/${p}`; }
  async signIn() {
    this.jar = ''; this.csrf = '';
    const r = await this.#api(this.os ? '/api/auth/login' : '/api/login', { username: this.user, password: this.password, rememberMe: true }, true);
    if (r.status === 499) throw new RouterError('mfa', 'two-step sign-in'); if (r.status === 429) throw new RouterError('locked', 'too many tries');
    if (r.status !== 200) throw new RouterError([400, 401, 403].includes(r.status) ? 'password' : 'router', 'login ' + r.status);
    this.jar = cookies(r);
  }
  async list() {
    return (await this.#api(this.#site('stat/sta'))).map(c => { const w = !!c.is_wired, p = w ? 'wired-' : '', kb = k => (Number(c[`${p}${k}_bytes-r`]) || 0) / 1000;
      return { mac: mac(c.mac), ip: c.ip || c.last_ip || '', name: c.name || c.hostname || '', type: '', online: true, down: kb('tx'), up: kb('rx'),
        rates: ['tx', 'rx'].every(k => { const n = c[`${p}${k}_bytes-r`]; return n != null && n !== '' && Number.isFinite(+n) && +n >= 0; }), wired: w, band: w ? 'wired' : { ng: '2.4g', na: '5g', '6e': '6g' }[c.radio] || 'wifi', nodeMac: c.ap_mac ? mac(c.ap_mac) : '' }; });
  }
  async rules() { return (await this.#api(this.#site('rest/user'))).filter(c => c.blocked).map(c => ({ mac: mac(c.mac), name: c.name || c.hostname || '', type: '' })); }
  async change(d, on) { await this.#api(this.#site('cmd/stamgr'), { cmd: on ? 'block-sta' : 'unblock-sta', mac: d.mac.toLowerCase() }); }
}
