// OpenWrt (and routers built on it), through ubus: the interface LuCI itself uses. Closing is one firewall rule for each device.
import { Box, RouterError, TAG, ask, mac, tryJson } from './web.mjs';

const NOBODY = '0'.repeat(32), say = (sid, obj, method, args) => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params: [sid, obj, method, args] }), JS = { 'Content-Type': 'application/json' };
export class Openwrt extends Box {
  static kind = 'openwrt'; static label = 'OpenWrt'; static user = 'root';
  static async probe(host, opt = {}) {
    for (const o of opt.port ? [opt] : [{ tls: true }, { tls: false }]) {
      const r = await ask(host, '/ubus', { ...o, method: 'POST', body: say(NOBODY, 'session', 'access', {}), headers: JS, ms: 2500 }).catch(() => null), j = r?.status === 200 && tryJson(r);
      if (j?.jsonrpc === '2.0') return { name: 'OpenWrt', ...o };
    }
    return null;
  }
  async #call(obj, method, args = {}) {
    const j = tryJson(await this.req('/ubus', { method: 'POST', body: say(this.sid, obj, method, args), headers: JS })); if (!j) throw new RouterError('router', 'no ubus');
    if (j.error) throw new RouterError(j.error.code === -32002 ? (this.checked ? 'session' : 'rights') : 'router', `${obj} ${method} ${j.error.message}`);
    const [c, v] = j.result || []; if (c) throw new RouterError(c === 6 ? 'rights' : c === 4 || c === 3 ? 'unsupported' : 'router', `${obj} ${method} ${c}`); return v || {};
  }
  async signIn() {
    this.sid = NOBODY; this.checked = false; let r; const user = this.user === 'admin' ? 'root' : this.user;
    try { r = await this.#call('session', 'login', { username: user, password: this.password }); } catch (e) { throw e.code === 'rights' ? new RouterError('password', 'refused') : e; }
    if (!r.ubus_rpc_session) throw new RouterError('password', 'refused'); this.sid = r.ubus_rpc_session; this.checked = true;
    const b = await this.#call('luci-rpc', 'getBoardJSON').catch(() => null); if (b?.model?.name) this.name = b.model.name.slice(0, 40);
  }
  #soft(...a) { return this.#call(...a).catch(e => { if (e.code === 'session' || e.code === 'away') throw e; return {}; }); }
  async #radios() { const w = await this.#soft('luci-rpc', 'getWirelessDevices'); return Object.values(w).flatMap(r => (r?.interfaces || []).map(i => ({ dev: i.ifname, hz: Number(i.iwinfo?.frequency || 0), band: r.config?.band || '' }))).filter(i => i.dev); }
  async list() {
    const leases = (await this.#soft('luci-rpc', 'getDHCPLeases')).dhcp_leases || [], hints = await this.#soft('luci-rpc', 'getHostHints'), near = String((await this.#soft('file', 'exec', { command: '/sbin/ip', params: ['-4', 'neigh', 'show'] })).stdout || ''), out = new Map();
    const at = m => { m = mac(m); if (!out.has(m)) { const h = hints[m] || {}; out.set(m, { mac: m, ip: [].concat(h.ipaddrs || h.ipv4 || [])[0] || '', name: h.name || '', type: '', online: false, down: 0, up: 0, wired: true, band: 'wired' }); } return out.get(m); };
    for (const l of leases) if (l.macaddr) { const d = at(l.macaddr); d.ip = l.ipaddr || d.ip; d.name = l.hostname || d.name; }
    this.where = new Map();
    for (const r of await this.#radios()) for (const s of (await this.#soft('iwinfo', 'assoclist', { device: r.dev })).results || []) { const d = at(s.mac); this.air.add(d.mac); this.where.set(d.mac, r.dev); Object.assign(d, { online: true, wired: false, band: r.band === '6g' || r.hz > 5900 ? '6g' : r.band === '5g' || r.hz > 4900 ? '5g' : r.band === '2g' || r.hz ? '2.4g' : 'wifi' }); }
    // A wired device shows only as a neighbour. One we have met on the Wi-Fi counts by the Wi-Fi alone, or it would look at home long after it left.
    for (const m of near.matchAll(/^(\d+\.\d+\.\d+\.\d+) dev (\S+) .*?lladdr ([0-9a-f:]{17}) .*?(REACHABLE|STALE|DELAY|PROBE|PERMANENT)/gim)) { if (/^(wan|eth0\.2|pppoe|wwan)/.test(m[2]) || (leases.length && !out.has(mac(m[3])) && !/^br/.test(m[2]))) continue; const d = at(m[3]); d.ip ||= m[1]; if (!this.air.has(d.mac)) d.online = true; }
    for (const d of out.values()) if (this.air.has(d.mac) && d.wired) Object.assign(d, { wired: false, band: 'wifi' });
    return [...out.values()];
  }
  async #ours() { const r = await this.#call('uci', 'get', { config: 'firewall', type: 'rule' }); return Object.entries(r.values || {}).filter(([, v]) => String(v.name || '').startsWith(TAG)).map(([id, v]) => ({ id, mac: mac([].concat(v.src_mac || [])[0]), on: v.enabled !== '0' })); }
  async rules() { return (await this.#ours()).filter(r => r.on).map(r => ({ mac: r.mac, name: '', type: '' })); }
  async before() { this.snap = await this.#ours(); }
  async change(d, on) {
    const list = this.snap || await this.#ours();
    for (const r of list.filter(r => r.mac === d.mac)) await this.#call('uci', 'delete', { config: 'firewall', section: r.id });
    if (on) await this.#call('uci', 'add', { config: 'firewall', type: 'rule', values: { name: TAG + d.mac, src: '*', dest: 'wan', proto: 'all', src_mac: [d.mac], target: 'REJECT' } });
  }
  // The firewall lets go on what had already begun. On the Wi-Fi the device is dropped once; for the rest the router is asked to end its open connections, if it can.
  async after(todo, on) {
    this.snap = null;
    await this.#call('uci', 'apply', { rollback: false, timeout: 10 });
    for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 400)); const o = new Set((await this.#ours().catch(() => [])).map(r => r.mac)); if (todo.every(d => o.has(d.mac) === on)) break; }
    // A video that is already playing would play on: the Wi-Fi drops the device once, and it comes back without internet.
    if (on) for (const d of todo) { const dev = this.where?.get(d.mac); if (dev) await this.#soft('hostapd.' + dev, 'del_client', { addr: d.mac.toLowerCase(), deauth: true, reason: 5, ban_time: 0 }); const ip = this.known.get(d.mac)?.ip; if (/^[\d.]+$/.test(ip || '')) await this.#soft('file', 'exec', { command: '/usr/sbin/conntrack', params: ['-D', '-s', ip] }); }
  }
}