// NETGEAR (Nighthawk, Orbi), through the SOAP interface of its own app. Closing uses the router's Access Control.
import { Box, RouterError, ask, mac, plain, tag, tags, xml } from './web.mjs';

const ID = 'A7D88AE69687E58D9A00', SVC = 'urn:NETGEAR-ROUTER:service:', WAYS = [{ port: 5555, tls: true }, { port: 443, tls: true }, { port: 5000, tls: false }, { port: 80, tls: false }];
const none = s => { const t = plain(plain(s ?? '')); return /^(<?unknown>?|--)$/i.test(t) ? '' : t; };
export class Netgear extends Box {
  static kind = 'netgear'; static label = 'NETGEAR';
  static async probe(host, opt = {}) {
    for (const o of opt.port ? [opt] : [{ tls: false }, { tls: true }]) {
      const r = await ask(host, '/currentsetting.htm', { ...o, ms: 2500 }).catch(() => null), m = r?.status === 200 && /^Model=(.+)$/m.exec(r.text)?.[1]?.trim();
      if (m && /Firmware=/.test(r.text)) return { name: `NETGEAR ${m.slice(0, 24)}`, ways: opt.port ? [opt] : WAYS };
    }
    return null;
  }
  constructor(host, o) { super(host, o); this.ways = o?.ways || WAYS; this.shut = new Set(); }
  async #soap(service, method, params = {}, bare = false) {
    const body = `<?xml version="1.0" encoding="utf-8" standalone="no"?>\n<SOAP-ENV:Envelope xmlns:SOAPSDK1="http://www.w3.org/2001/XMLSchema" xmlns:SOAPSDK2="http://www.w3.org/2001/XMLSchema-instance" xmlns:SOAPSDK3="http://schemas.xmlsoap.org/soap/encoding/" xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/">\n<SOAP-ENV:Header>\n<SessionID>${ID}</SessionID>\n</SOAP-ENV:Header>\n<SOAP-ENV:Body>\n${bare ? `<${method}>` : `<M1:${method} xmlns:M1="${SVC}${service}">`}\n${Object.entries(params).map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('\n')}\n${bare ? `</${method}>` : `</M1:${method}>`}\n</SOAP-ENV:Body>\n</SOAP-ENV:Envelope>`;
    const r = await this.req('/soap/server_sa/', { method: 'POST', body, ms: 15000, headers: { SOAPAction: `${SVC}${service}#${method}`, 'Cache-Control': 'no-cache', 'User-Agent': 'Homeswitch', 'Content-Type': 'multipart/form-data', ...(this.jar ? { Cookie: this.jar } : {}) } });
    const c = Number(tag(r.text, 'ResponseCode') ?? NaN);
    if (r.status === 401 || c === 401) throw new RouterError('session', method); if (r.status !== 200 || !(c >= 0 && c <= 3)) throw new RouterError(c === 501 || c === 404 ? 'unsupported' : 'router', `${method} ${Number.isNaN(c) ? r.status : c}`);
    return r;
  }
  async signIn() {
    let worst = null;
    for (const w of this.way ? [this.way] : this.ways) {
      Object.assign(this, w, { jar: '' });
      // One wrong password must not count as eight: a door that said a clear no is the right door, and nobody knocks on the next one.
      try { const r = await this.#soap('DeviceConfig:1', 'SOAPLogin', { Username: this.user, Password: this.password }); const k = r.headers['set-cookie']; if (k) { this.jar = k.map(x => x.split(';')[0]).join('; '); this.way = w; return; } } catch (e) { if (e.code === 'session') throw new RouterError('password', 'refused'); worst ||= e; if (e.code === 'away') continue; }
      // Older models: the address of this computer is what gets signed in.
      try { this.jar = ''; await this.#soap('ParentalControl:1', 'Authenticate', { NewUsername: this.user, NewPassword: this.password }, true); await this.#soap('DeviceInfo:1', 'GetInfo'); this.way = w; return; } catch (e) { if (e.code === 'session') throw new RouterError('password', 'refused'); worst ||= e; }
    }
    throw worst || new RouterError('router', 'no way in');
  }
  async #seen() {
    if (!this.old) try {
      const r = await this.#soap('DeviceInfo:1', 'GetAttachDevice2'), l = tags(tag(r.text, 'NewAttachDevice') || '', 'Device');
      return l.map(d => { const f = k => none(tag(d, k)); return { mac: mac(f('MAC')), ip: f('IP'), name: f('Name'), link: f('ConnectionType'), node: f('ConnAPMAC'), shut: f('AllowOrBlock') === 'Block' }; });
    } catch (e) { if (e.code === 'session' || e.code === 'away') throw e; this.old = true; }
    const t = plain(tag((await this.#soap('DeviceInfo:1', 'GetAttachDevice')).text, 'NewAttachDevice') || '');
    return t.split('@').slice(1).map(e => e.split(';')).filter(e => e.length >= 4).map(e => ({ ip: none(e[1]), name: none(e[2]), mac: mac(e[3]), link: none(e[4]), node: '', shut: e[7]?.trim() === 'Block' }));
  }
  async list() { return (await this.#seen()).map(d => { const w = /wired/i.test(d.link); return { mac: d.mac, ip: d.ip, name: d.name, type: '', online: true, down: 0, up: 0, wired: w, band: w ? 'wired' : /2\.4/.test(d.link) ? '2.4g' : /5/.test(d.link) ? '5g' : /6/.test(d.link) ? '6g' : 'wifi', nodeMac: d.node ? mac(d.node) : '' }; }); }
  // Only devices that are connected are shown, so those closed while away are remembered here.
  async rules() { const l = await this.#seen(); for (const d of l) d.shut ? this.shut.add(d.mac) : this.shut.delete(d.mac); return [...this.shut].map(m => ({ mac: m, name: l.find(d => d.mac === m)?.name || '', type: '' })); }
  async before(on) {
    await this.#soap('DeviceConfig:1', 'ConfigurationStarted', { NewSessionID: ID });
    if (on) { const s = await this.#soap('DeviceConfig:1', 'GetBlockDeviceEnableStatus').then(r => tag(r.text, 'NewBlockDeviceEnable')?.trim(), e => { if (e.code === 'session') throw e; return null; }); if (s !== '1') await this.#soap('DeviceConfig:1', 'SetBlockDeviceEnable', { NewBlockDeviceEnable: '1' }); }
  }
  async change(d, on) { await this.#soap('DeviceConfig:1', 'SetBlockDeviceByMAC', { NewAllowOrBlock: on ? 'Block' : 'Allow', NewMACAddress: d.mac }); on ? this.shut.add(d.mac) : this.shut.delete(d.mac); }
  async after() { await this.#soap('DeviceConfig:1', 'ConfigurationFinished', { NewStatus: 'ChangesApplied' }); }
  async restart() { await this.before(false); await this.#soap('DeviceConfig:1', 'Reboot'); return true; }
}