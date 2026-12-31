// AVM FRITZ!Box, through TR-064: the interface AVM documents for apps. Needs "Allow access for apps", which is on from the factory.
import { Box, RouterError, ask, digest, mac, plain, tag, tags, xml } from './web.mjs';

const S = { device: 'urn:dslforum-org:service:DeviceInfo:1', users: 'urn:dslforum-org:service:LANConfigSecurity:1', hosts: 'urn:dslforum-org:service:Hosts:1', filter: 'urn:dslforum-org:service:X_AVM-DE_HostFilter:1', config: 'urn:dslforum-org:service:DeviceConfig:1' };
export class Fritz extends Box {
  static kind = 'fritz'; static label = 'FRITZ!Box'; static user = '';
  static async probe(host, { port = 49000 } = {}) {
    const r = await ask(host, '/tr64desc.xml', { port, ms: 2500 }).catch(() => null), model = r?.status === 200 ? plain(tag(r.text, 'modelName') || '') : '';
    return /FRITZ!?Box/i.test(model) ? { name: model.slice(0, 40), port } : null;
  }
  constructor(host, o) { super(host, { port: 49000, ...o }); this.plainPort = this.port; }

  async #call(service, action, args = {}, open = false) {
    if (!this.paths) {
      const d = await ask(this.host, '/tr64desc.xml', { port: this.plainPort }); this.paths = {};
      for (const s of tags(d.text, 'service')) this.paths[tag(s, 'serviceType')] = tag(s, 'controlURL');
    }
    const path = this.paths[service]; if (!path) throw new RouterError('unsupported', action);
    const body = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${service}">${Object.entries(args).map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('')}</u:${action}></s:Body></s:Envelope>`;
    const send = auth => this.req(path, { method: 'POST', body, headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `${service}#${action}`, ...(auth ? { Authorization: auth } : {}) } });
    let r = await send();
    if (r.status === 401 && !open) { r = await send(digest(String(r.headers['www-authenticate'] || ''), { user: this.name4, password: this.password, method: 'POST', path })); if (r.status === 401) throw new RouterError('password', 'refused'); }
    if (r.status !== 200) { const c = tag(r.text, 'errorCode'); throw new RouterError(c === '606' ? 'rights' : 'router', `${action} ${c || r.status}`); }
    return k => plain(tag(r.text, k) ?? '');
  }
  async signIn() {
    // The password should not travel in the open: the box says on which port it speaks TLS.
    if (!this.tls) { const p = Number(await this.#call(S.device, 'GetSecurityPort', {}, true).then(f => f('NewSecurityPort')).catch(() => 0)); if (p) { this.port = p; this.tls = true; } }
    // Newer boxes want a user name. Most people never chose one: the box itself says who signed in last.
    const l = await this.#call(S.users, 'X_AVM-DE_GetUserList', {}, true).then(f => f('NewX_AVM-DE_UserList')).catch(() => '');
    const all = [...l.matchAll(/<Username([^>]*)>([^<]*)</g)].map(m => ({ last: /last_user="1"/.test(m[1]), name: plain(m[2]) }));
    const asked = this.user === 'admin' && !all.some(u => u.name === 'admin') ? '' : this.user;
    this.name4 = asked || (all.find(u => u.last) || all[0])?.name || 'dslf-config';
    await this.#call(S.hosts, 'X_AVM-DE_GetHostListPath');
  }
  async #hosts() {
    const p = (await this.#call(S.hosts, 'X_AVM-DE_GetHostListPath'))('NewX_AVM-DE_HostListPath'), r = await this.req(p);
    if (r.status !== 200) throw new RouterError('router', 'host list ' + r.status);
    return tags(r.text, 'Item').map(i => { const f = k => plain(tag(i, k) ?? ''); return { mac: mac(f('MACAddress')), ip: f('IPAddress'), name: f('X_AVM-DE_FriendlyName') || f('HostName'), online: f('Active') === '1', wire: /ethernet/i.test(f('InterfaceType')), wifi: /802\.11/.test(f('InterfaceType')), shut: /denied/.test(f('X_AVM-DE_WANAccess')) || f('X_AVM-DE_Disallow') === '1' }; });
  }
  async list() { const l = await this.#hosts(); this.ips = new Map(l.map(h => [h.mac, h.ip])); return l.map(h => ({ mac: h.mac, ip: h.ip, name: h.name, type: '', online: h.online, down: 0, up: 0, wired: h.wire, band: h.wire ? 'wired' : h.wifi ? 'wifi' : '' })); }
  async rules() { const l = await this.#hosts(); this.ips = new Map(l.map(h => [h.mac, h.ip])); return l.filter(h => h.shut).map(h => ({ mac: h.mac, name: h.name, type: '' })); }
  async change(d, on) { const ip = this.ips?.get(d.mac); if (!ip) throw new RouterError('router', 'no address'); await this.#call(S.filter, 'DisallowWANAccessByIP', { NewIPv4Address: ip, NewDisallow: on ? 1 : 0 }); }
  async restart() { await this.#call(S.config, 'Reboot'); return true; }
}