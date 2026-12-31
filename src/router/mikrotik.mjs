// MikroTik with RouterOS 7, through its REST interface (services www or www-ssl). Closing is one firewall rule for each device, first in line.
import { Box, RouterError, TAG, ask, mac, tryJson } from './web.mjs';

const GONE = /failed|incomplete/;
export class Mikrotik extends Box {
  static kind = 'mikrotik'; static label = 'MikroTik';
  static async probe(host, opt = {}) {
    for (const o of opt.port ? [opt] : [{ tls: true }, { tls: false }]) {
      const r = await ask(host, '/rest/system/resource', { ...o, ms: 2500 }).catch(() => null), j = r && tryJson(r);
      if (r?.status === 401 && (Number(j?.error) === 401 || /RouterOS|mikrotik/i.test(String(r.headers['www-authenticate'] || '') + r.headers.server))) return { name: 'MikroTik', ...o };
    }
    return null;
  }
  async #rest(path, method = 'GET', body = null) {
    const r = await this.req('/rest/' + path, { method, body: body ? JSON.stringify(body) : null, headers: { Authorization: 'Basic ' + Buffer.from(`${this.user}:${this.password}`).toString('base64'), ...(body ? { 'Content-Type': 'application/json' } : {}) } });
    if (r.status === 401) throw new RouterError('password', 'refused');
    if (r.status >= 300) { const j = tryJson(r), w = String(j?.detail || j?.message || r.status); throw new RouterError(/permission|not enough/i.test(w) || r.status === 403 ? 'rights' : r.status === 404 ? 'unsupported' : 'router', `${path} ${w}`); }
    return r.text ? tryJson(r) : null;
  }
  async signIn() { const r = await this.#rest('system/resource'); if (!r?.version) throw new RouterError('router', 'no resource'); if (r['board-name']) this.name = `MikroTik ${r['board-name']}`.slice(0, 40); }
  async #maybe(path) { return this.#rest(path).then(l => Array.isArray(l) ? l : [], e => { if (e.code === 'unsupported' || e.code === 'router') return []; throw e; }); }
  async list() {
    const [leases, arp, a, b] = [await this.#maybe('ip/dhcp-server/lease'), await this.#maybe('ip/arp'), await this.#maybe('interface/wifi/registration-table'), await this.#maybe('interface/wireless/registration-table')], out = new Map();
    const at = m => { m = mac(m); if (!out.has(m)) out.set(m, { mac: m, ip: '', name: '', type: '', online: false, down: 0, up: 0, wired: true, band: 'wired' }); return out.get(m); };
    for (const l of leases) { const m = l['active-mac-address'] || l['mac-address']; if (!m) continue; const d = at(m); d.ip = l['active-address'] || l.address || ''; d.name = l.comment || l['host-name'] || ''; }
    for (const x of arp) if (x['mac-address'] && x.complete !== 'false' && !GONE.test(x.status || '') && !(leases.length && !out.has(mac(x['mac-address'])) && x.dynamic === 'false')) { const d = at(x['mac-address']); d.ip ||= x.address; d.online = !this.air.has(d.mac); }
    for (const x of [...a, ...b]) { if (!x['mac-address']) continue; const d = at(x['mac-address']), s = `${x.band || ''} ${x.interface || ''}`; this.air.add(d.mac); Object.assign(d, { online: true, wired: false, band: /6ghz/i.test(s) ? '6g' : /5ghz/i.test(s) ? '5g' : /2ghz/i.test(s) ? '2.4g' : 'wifi' }); }
    for (const d of out.values()) if (this.air.has(d.mac) && d.wired) Object.assign(d, { wired: false, band: 'wifi' });
    return [...out.values()];
  }
  async #ours(six) { return (await (six ? this.#maybe('ipv6/firewall/filter') : this.#rest('ip/firewall/filter')) || []); }
  async rules() { return (await this.#ours()).filter(r => String(r.comment || '').startsWith(TAG) && r.disabled !== 'true').map(r => ({ mac: mac(r['src-mac-address']), name: '', type: '' })); }
  async before() { this.rules4 = await this.#ours(false); this.rules6 = await this.#ours(true); }
  async change(d, on) {
    for (const [six, key] of [[false, 'rules4'], [true, 'rules6']]) {
      const base = six ? 'ipv6/firewall/filter' : 'ip/firewall/filter', all = this[key] || await this.#ours(six), mine = all.filter(r => String(r.comment || '').startsWith(TAG) && mac(r['src-mac-address']) === d.mac);
      try {
        for (const r of mine) await this.#rest(`${base}/${encodeURIComponent(r['.id'])}`, 'DELETE');
        if (this[key] && mine.length) this[key] = all.filter(r => !mine.includes(r));
        if (on) { const first = (this[key] || all).find(r => r.dynamic !== 'true' && !mine.includes(r)); await this.#rest(base, 'PUT', { chain: 'forward', action: 'drop', 'src-mac-address': d.mac, comment: TAG + d.mac, ...(first ? { 'place-before': first['.id'] } : {}) }); }
      } catch (e) { if (!six) throw e; }
    }
  }
  async after(todo, on) {
    this.rules4 = this.rules6 = null;
    // What is already flowing goes around the rules: those connections end now.
    if (!on) return;
    const ips = new Set(todo.map(d => this.known.get(d.mac)?.ip).filter(Boolean)); if (!ips.size) return;
    for (const c of (await this.#maybe('ip/firewall/connection')).filter(c => ips.has(String(c['src-address'] || '').split(':')[0])).slice(0, 200)) await this.#rest(`ip/firewall/connection/${encodeURIComponent(c['.id'])}`, 'DELETE').catch(() => {});
  }
  async restart() { await this.#rest('system/reboot', 'POST', {}); return true; }
}