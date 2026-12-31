// Keenetic (and Netcraze), through RCI: the interface its own web page uses.
import crypto from 'node:crypto';
import { Box, RouterError, ask, cookies, mac, tryJson } from './web.mjs';

const H = (kind, s) => crypto.createHash(kind).update(s).digest('hex');
export class Keenetic extends Box {
  static kind = 'keenetic'; static label = 'Keenetic'; static flow = true;
  static async probe(host, opt = {}) {
    for (const o of opt.port ? [opt] : [{ tls: false }, { tls: true }]) {
      const r = await ask(host, '/auth', { ...o, ms: 2500 }).catch(() => null), realm = r?.headers['x-ndm-realm'];
      if (realm || r?.headers['x-ndm-challenge']) return { name: /keenetic|netcraze/i.test(realm || '') ? String(realm).slice(0, 40) : 'Keenetic', ...o };
    }
    return null;
  }
  async #rci(path, body) {
    const r = await this.req('/rci/' + path, body === undefined ? { headers: { Cookie: this.jar || '' } } : { method: 'POST', body: JSON.stringify(body), headers: { Cookie: this.jar || '', 'Content-Type': 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new RouterError('session', 'signed out');
    if (r.status !== 200) throw new RouterError('router', `${path} ${r.status}`);
    return tryJson(r);
  }
  async signIn() {
    this.jar = ''; const a = await this.req('/auth'); this.jar = cookies(a);
    if (a.status === 200) return;
    const realm = a.headers['x-ndm-realm'] || '', ch = a.headers['x-ndm-challenge'] || '';
    const r = await this.req('/auth', { method: 'POST', body: JSON.stringify({ login: this.user, password: H('sha256', ch + H('md5', `${this.user}:${realm}:${this.password}`)) }), headers: { Cookie: this.jar, 'Content-Type': 'application/json' } });
    if (r.status === 429 || r.status === 423) throw new RouterError('locked', 'too many tries');
    if (r.status !== 200) throw new RouterError(r.status === 401 || r.status === 403 ? 'password' : 'router', 'auth ' + r.status);
    this.jar = cookies(r, this.jar);
  }
  async #hosts() { const r = await this.#rci('show/ip/hotspot'), l = Array.isArray(r) ? r : r?.host; if (!l) throw new RouterError('router', 'no hosts'); return [].concat(l); }
  async list() {
    return (await this.#hosts()).map(h => {
      const m = mac(h.mac), on = h.active === true || h.active === 'yes', wired = on && !h.ssid && !h.ap && !h.mws?.ap, band = /WifiMaster1/.test(h.ap || h.mws?.ap || '') ? '5g' : /WifiMaster0/.test(h.ap || h.mws?.ap || '') ? '2.4g' : wired ? 'wired' : 'wifi';
      return { mac: m, ip: h.ip === '0.0.0.0' ? '' : h.ip || '', name: h.name || h.hostname || '', type: '', online: on, ...this.rate(m, h.rxbytes, h.txbytes), wired, band };
    });
  }
  async rules() { return (await this.#hosts()).filter(h => h.access === 'deny').map(h => ({ mac: mac(h.mac), name: h.name || h.hostname || '', type: '' })); }
  async before(on) { this.snap = on ? await this.#hosts() : null; }
  async change(d, on) {
    const m = d.mac.toLowerCase();
    // A rule holds only for a device the router has written down.
    if (on && !this.noted?.has(m)) { const h = (this.snap || await this.#hosts()).find(x => mac(x.mac) === d.mac); if (!h || !h.registered) await this.#rci('known/host', { name: (h?.name || h?.hostname || d.name || d.mac).slice(0, 60), mac: m }).catch(e => { if (e.code === 'session') throw e; }); (this.noted ||= new Set()).add(m); }
    await this.#rci('ip/hotspot/host', { mac: m, [on ? 'deny' : 'permit']: true });
  }
  async after() { this.snap = null; await this.#rci('system/configuration/save', {}); }
  async restart() { await this.#rci('system/reboot', {}); return true; }
}