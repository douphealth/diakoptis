// Invented routers of every make, as strict as the real ones about signing in. They remember rules of their owner.
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

let at = '127.0.0.1'; export const standAt = ip => { at = ip; };
export const A = 'AA:BB:CC:00:00:01', B = 'AA:BB:CC:00:00:02', C = 'AA:BB:CC:00:00:03', PASS = 'right & <proper>';
const H = (k, s) => crypto.createHash(k).update(s).digest('hex');
const body = q => new Promise(r => { let t = ''; q.on('data', c => { t += c; }); q.on('end', () => r(t)); });
const js = t => { try { return JSON.parse(t); } catch { return null; } };
const make = handler => {
  const st = { drop: false, log: [] };
  const s = http.createServer(async (q, r) => {
    const t = await body(q), send = (c, o, h = {}) => { r.writeHead(c, h); r.end(typeof o === 'string' ? o : JSON.stringify(o)); };
    try { await handler({ q, t, send, st, url: new URL(q.url, 'http://x') }); } catch (e) { console.error(e); send(500, ''); }
  });
  return new Promise(k => s.listen(0, at, () => k({ st, port: s.address().port, close: () => { s.close(); s.closeAllConnections(); } })));
};
const soap = inner => `<?xml version="1.0"?><s:Envelope xmlns:s="x"><s:Body>${inner}</s:Body></s:Envelope>`;

export const FAKES = {
  fritz: () => {
    const shut = new Set(), nonces = new Set(), hosts = [[A, '192.168.178.20', 'Tablet', 1, '802.11'], [B, '192.168.178.21', 'TV &amp; Box', 1, 'Ethernet'], [C, '192.168.178.22', 'Old', 0, '']];
    return make(({ q, t, send, st, url }) => {
      if (url.pathname === '/tr64desc.xml') return send(200, `<root><device><modelName>FRITZ!Box 7590</modelName><serviceList>${[['DeviceInfo:1', 'deviceinfo'], ['LANConfigSecurity:1', 'lanconfigsecurity'], ['Hosts:1', 'hosts'], ['X_AVM-DE_HostFilter:1', 'x_hostfilter'], ['DeviceConfig:1', 'deviceconfig']].map(([a, b]) => `<service><serviceType>urn:dslforum-org:service:${a}</serviceType><controlURL>/upnp/control/${b}</controlURL></service>`).join('')}</serviceList></device></root>`);
      if (url.pathname === '/devicehostlist.lua') return url.searchParams.get('sid') === 'ok' ? send(200, `<List>${hosts.map(([m, ip, n, on, i], x) => `<Item><Index>${x}</Index><IPAddress>${ip}</IPAddress><MACAddress>${m}</MACAddress><Active>${on}</Active><HostName>${n}</HostName><InterfaceType>${i}</InterfaceType><X_AVM-DE_WANAccess>${shut.has(ip) ? 'denied' : 'granted'}</X_AVM-DE_WANAccess></Item>`).join('')}</List>`) : send(403, '');
      const act = q.headers.soapaction?.replace(/"/g, '').split('#')[1]; if (!act) return send(404, '');
      const out = o => send(200, soap(`<u:${act}Response xmlns:u="x">${o}</u:${act}Response>`));
      if (act === 'GetSecurityPort') return out('<NewSecurityPort>0</NewSecurityPort>');
      if (act === 'X_AVM-DE_GetUserList') return out('<NewX_AVM-DE_UserList>&lt;List&gt;&lt;Username last_user=&quot;0&quot;&gt;guest&lt;/Username&gt;&lt;Username last_user=&quot;1&quot;&gt;fritz1234&lt;/Username&gt;&lt;/List&gt;</NewX_AVM-DE_UserList>');
      const h = q.headers.authorization || '', f = k => new RegExp(`\\b${k}="?([^",]+)`).exec(h)?.[1];
      const good = nonces.has(f('nonce')) && f('username') === 'fritz1234' && f('response') === H('md5', `${H('md5', `fritz1234:F!Box SOAP-Auth:${PASS}`)}:${f('nonce')}:${f('nc')}:${f('cnonce')}:auth:${H('md5', `POST:${url.pathname}`)}`);
      if (!good) { const n = crypto.randomBytes(8).toString('hex'); nonces.add(n); return send(401, '', { 'WWW-Authenticate': `Digest realm="F!Box SOAP-Auth",nonce="${n}",algorithm=MD5,qop="auth"` }); }
      if (act === 'X_AVM-DE_GetHostListPath') return out('<NewX_AVM-DE_HostListPath>/devicehostlist.lua?sid=ok</NewX_AVM-DE_HostListPath>');
      if (act === 'DisallowWANAccessByIP') { const ip = /<NewIPv4Address>([^<]+)/.exec(t)[1]; if (/<NewDisallow>1/.test(t)) shut.add(ip); else shut.delete(ip); return out(''); }
      if (act === 'Reboot') { st.log.push('reboot'); return out(''); }
      send(500, soap('<errorCode>401</errorCode>'));
    });
  },
  keenetic: () => {
    const host = m => ({ mac: m.toLowerCase(), ip: '192.168.1.3' + m.slice(-1), hostname: 'dev' + m.slice(-1), name: m === A ? 'Tablet' : '', active: m !== C, registered: m === A, access: 'permit', rxbytes: 1e6, txbytes: 5e4, ...(m === A ? { ap: 'WifiMaster1/AccessPoint0', ssid: 'x' } : {}) });
    const hosts = [A, B, C].map(host); let ch = '', ok = new Set();
    return make(({ q, t, send, st, url }) => {
      const sid = /sid=(\w+)/.exec(q.headers.cookie || '')?.[1];
      if (st.drop) { st.drop = false; ok = new Set(); }
      if (url.pathname === '/auth') {
        if (q.method === 'POST') { const b = js(t); if (b.login === 'admin' && b.password === H('sha256', ch + H('md5', `admin:Keenetic Giga:${PASS}`))) { ok.add(sid); return send(200, ''); } return send(401, ''); }
        if (ok.has(sid)) return send(200, '');
        ch = crypto.randomBytes(8).toString('hex'); return send(401, '', { 'X-NDM-Realm': 'Keenetic Giga', 'X-NDM-Challenge': ch, 'Set-Cookie': `sid=${crypto.randomBytes(6).toString('hex')}; path=/` });
      }
      if (!ok.has(sid)) return send(401, '');
      if (url.pathname === '/rci/show/ip/hotspot') { for (const h of hosts) h.rxbytes += 4e5; return send(200, { host: hosts }); }
      const b = js(t);
      if (url.pathname === '/rci/known/host') { hosts.find(h => h.mac === b.mac).registered = true; return send(200, {}); }
      if (url.pathname === '/rci/ip/hotspot/host') { const h = hosts.find(x => x.mac === b.mac); if (h.registered) h.access = b.deny ? 'deny' : 'permit'; return send(200, {}); }
      if (url.pathname === '/rci/system/configuration/save') { st.log.push('save'); return send(200, {}); }
      if (url.pathname === '/rci/system/reboot') { st.log.push('reboot'); return send(200, {}); }
      send(404, '');
    });
  },
  unifi: () => {
    let token = ''; const users = [{ mac: A.toLowerCase(), name: 'Tablet' }, { mac: B.toLowerCase(), hostname: 'tv' }, { mac: C.toLowerCase(), hostname: 'old' }];
    return make(({ q, t, send, st, url }) => {
      const p = url.pathname, b = js(t), ok = x => send(200, { meta: { rc: 'ok' }, data: x }, { 'X-CSRF-Token': 'c1' });
      if (p === '/api/system') return send(200, { hardware: { shortname: 'UDMPRO' }, name: 'Home' });
      if (p === '/api/auth/login') { if (b.username !== 'admin' || b.password !== PASS) return send(403, {}); token = crypto.randomBytes(6).toString('hex'); return send(200, {}, { 'Set-Cookie': [`TOKEN=${token}; path=/; httponly`], 'X-CSRF-Token': 'c1' }); }
      if (st.drop) { st.drop = false; token = ''; }
      if (!token || !String(q.headers.cookie).includes(token)) return send(401, {});
      if (p === '/proxy/network/api/s/default/stat/sta') return ok(users.slice(0, 2).filter(u => !u.blocked).map((u, i) => ({ ...u, ip: '10.0.0.' + (i + 5), is_wired: !!i, radio: 'na', 'tx_bytes-r': 20480, 'rx_bytes-r': 5000, 'wired-tx_bytes-r': 1024 })));
      if (p === '/proxy/network/api/s/default/rest/user') return ok(users);
      if (p === '/proxy/network/api/s/default/cmd/stamgr') { if (q.headers['x-csrf-token'] !== 'c1') return send(403, {}); users.find(u => u.mac === b.mac).blocked = b.cmd === 'block-sta'; return ok([]); }
      send(404, {});
    });
  },
  asus: () => {
    const enc = s => s.replace(/>/g, '&#62').replace(/</g, '&#60'), nv = { MULTIFILTER_ALL: '0', MULTIFILTER_ENABLE: '1', MULTIFILTER_MAC: C, MULTIFILTER_DEVICENAME: 'Kid', MULTIFILTER_MACFILTER_DAYTIME_V2: 'W01E20002200' }; let token = '';
    return make(({ q, t, send, st, url }) => {
      if (url.pathname === '/Main_Login.asp') return send(200, '<title>ASUS Login</title><div class="prod_madelName" id="prod_titlename">RT-AX88U</div><form action="login.cgi"><input name="login_authorization">');
      if (url.pathname === '/login.cgi') { if (Buffer.from(decodeURIComponent(t.slice(t.indexOf('=') + 1).split('&')[0]), 'base64').toString() !== `admin:${PASS}`) return send(200, { error_status: '3' }); token = crypto.randomBytes(8).toString('hex'); return send(200, { asus_token: token }); }
      if (st.drop) { st.drop = false; token = ''; }
      if (!token || !String(q.headers.cookie).includes(`asus_token=${token}`) || !/^asusrouter/.test(q.headers['user-agent'])) return send(200, { error_status: '2' });
      if (url.pathname === '/appGet.cgi') {
        const h = url.searchParams.get('hook');
        if (h.includes('get_clientlist')) return send(200, { get_clientlist: { maclist: [A, B], ClientAPILevel: '2', [A]: { mac: A, ip: '192.168.50.5', name: 'iPad', nickName: 'Tablet', isOnline: '1', isWL: '2' }, [B]: { mac: B, ip: '192.168.50.6', name: 'tv', nickName: '', isOnline: '1', isWL: '0' }, [C]: { mac: C, name: 'Kid', isOnline: '0', isWL: '1' } } });
        return send(200, Object.fromEntries([...h.matchAll(/nvram_get\((\w+)\)/g)].map(m => [m[1], enc(nv[m[1]] ?? '')])));
      }
      if (url.pathname === '/applyapp.cgi') {
        const b = js(decodeURIComponent(t)); if (b.action_mode === 'reboot') { st.log.push('reboot'); return send(200, {}); }
        assert.equal(b.rc_service, 'restart_firewall'); for (const k in nv) if (k in b) nv[k] = b[k]; return send(200, { modify: '1', run_service: 'restart_firewall' });
      }
      send(404, '');
    }).then(f => { f.st.nv = nv; return f; });
  },
  netgear: () => {
    let cookie = '', on = '0', open = false; const shut = new Set();
    return make(({ q, t, send, st, url }) => {
      if (url.pathname === '/currentsetting.htm') return send(200, 'Firmware=V1.0.11.116\r\nRegionTag=X\r\nModel=R7000\r\nInternetConnectionStatus=Up\r\n');
      const act = q.headers.soapaction?.split('#')[1]; if (!act) return send(404, '');
      const out = (o = '', h) => send(200, soap(`<m:${act}Response xmlns:m="x">${o}</m:${act}Response><ResponseCode>000</ResponseCode>`), h), no = c => send(200, soap(`<ResponseCode>${c}</ResponseCode>`)), v = k => new RegExp(`<${k}[^>]*>([^<]*)`).exec(t)?.[1];
      const plain = s => String(s).replace(/&(#38|amp);/g, '&').replace(/&(#60|lt);/g, '<').replace(/&(#62|gt);/g, '>');
      if (act === 'SOAPLogin') { if (v('Username') !== 'admin' || plain(v('Password')) !== PASS) return no(401); cookie = 'jwt=' + crypto.randomBytes(6).toString('hex'); return out('', { 'Set-Cookie': cookie + '; Path=/; Secure' }); }
      if (act === 'Authenticate') return no(401);
      if (st.drop) { st.drop = false; cookie = ''; }
      if (!cookie || q.headers.cookie !== cookie) return no(401);
      if (act === 'GetAttachDevice2') return out(`<NewAttachDevice>${[[A, '192.168.1.5', 'Tablet', '5GHz'], [B, '192.168.1.6', '&lt;unknown&gt;', 'wired']].map(([m, i, n, c]) => `<Device><IP>${i}</IP><Name>${n}</Name><MAC>${m}</MAC><ConnectionType>${c}</ConnectionType><AllowOrBlock>${on === '1' && shut.has(m) ? 'Block' : 'Allow'}</AllowOrBlock></Device>`).join('')}</NewAttachDevice>`);
      if (act === 'GetBlockDeviceEnableStatus') return out(`<NewBlockDeviceEnable>${on}</NewBlockDeviceEnable>`);
      if (act === 'ConfigurationStarted') { open = true; return out(); }
      if (act === 'ConfigurationFinished') { open = false; return out(); }
      if (!open) return no(501);
      if (act === 'SetBlockDeviceEnable') { on = v('NewBlockDeviceEnable'); return out(); }
      if (act === 'SetBlockDeviceByMAC') { if (v('NewAllowOrBlock') === 'Block') shut.add(v('NewMACAddress')); else shut.delete(v('NewMACAddress')); return out(); }
      if (act === 'Reboot') { st.log.push('reboot'); return out(); }
      no(501);
    });
  },
  mikrotik: () => {
    let n = 10; const conns = [{ '.id': '*A1', 'src-address': '192.168.88.5:5000' }, { '.id': '*A2', 'src-address': '192.168.88.55:1' }];
    const rules = [{ '.id': '*0', chain: 'forward', action: 'passthrough', dynamic: 'true', comment: 'special dummy rule' }, { '.id': '*1', chain: 'forward', action: 'accept', 'connection-state': 'established' }, { '.id': '*2', chain: 'forward', action: 'drop', 'src-mac-address': C, comment: 'mine, keep' }];
    return make(({ q, t, send, st, url }) => {
      if (q.headers.authorization !== 'Basic ' + Buffer.from(`admin:${PASS}`).toString('base64')) return send(401, { error: 401, message: 'Unauthorized' });
      const p = url.pathname.slice(6), id = decodeURIComponent(p.split('/').pop());
      if (p === 'system/resource') return send(200, { version: '7.16', 'board-name': 'hAP ax3' });
      if (p === 'system/reboot') { st.log.push('reboot'); return send(200, []); }
      if (p === 'ip/dhcp-server/lease') return send(200, [{ 'mac-address': A, 'active-address': '192.168.88.5', 'host-name': 'Tablet' }, { 'mac-address': B, address: '192.168.88.6', comment: 'TV' }, { 'mac-address': C, address: '192.168.88.7' }]);
      if (p === 'ip/arp') return send(200, [{ 'mac-address': B, address: '192.168.88.6', complete: 'true', status: 'reachable' }, { 'mac-address': C, address: '192.168.88.7', status: 'failed' }]);
      if (p === 'interface/wifi/registration-table') return send(200, [{ 'mac-address': A, interface: 'wifi1', band: '5ghz-ax' }]);
      if (p.startsWith('ip/firewall/connection')) { if (q.method === 'DELETE') { conns.splice(conns.findIndex(c => c['.id'] === id), 1); return send(204, ''); } return send(200, conns); }
      if (p.startsWith('ip/firewall/filter')) {
        if (q.method === 'DELETE') { rules.splice(rules.findIndex(r => r['.id'] === id), 1); return send(204, ''); }
        if (q.method === 'PUT') { const { 'place-before': at, ...r } = js(t); if (at === '*0') return send(400, { error: 400, detail: 'can not place before dynamic' }); const o = { '.id': '*' + ++n, ...r }; rules.splice(rules.findIndex(x => x['.id'] === at), 0, o); return send(201, o); }
        return send(200, rules);
      }
      send(404, { error: 404, message: 'Not Found' });
    }).then(f => { Object.assign(f.st, { rules, conns }); return f; });
  },
  openwrt: () => {
    let sid = '', n = 0; const live = { r1: { '.type': 'rule', name: 'Allow-Ping', src: 'wan' } }, staged = {}, kicked = [];
    return make(({ t, send, st }) => {
      const b = js(t); if (!b?.params) return send(404, '');
      const [s, o, m, a] = b.params, ok = (v, c = 0) => send(200, { jsonrpc: '2.0', id: 1, result: v === undefined ? [c] : [c, v] }), no = () => send(200, { jsonrpc: '2.0', id: 1, error: { code: -32002, message: 'Access denied' } });
      if (o === 'session' && m === 'login') { if (a.username !== 'root' || a.password !== PASS) return ok(undefined, 6); sid = crypto.randomBytes(16).toString('hex'); return ok({ ubus_rpc_session: sid }); }
      if (st.drop) { st.drop = false; sid = ''; }
      if (s !== sid || !sid) return no();
      if (o === 'luci-rpc' && m === 'getBoardJSON') return ok({ model: { name: 'GL.iNet GL-MT6000' } });
      if (m === 'getDHCPLeases') return ok({ dhcp_leases: [{ macaddr: A, ipaddr: '192.168.1.5', hostname: 'Tablet' }, { macaddr: B, ipaddr: '192.168.1.6' }, { macaddr: C, ipaddr: '192.168.1.7' }] });
      if (m === 'getHostHints') return ok({ [B]: { ipaddrs: ['192.168.1.6'], name: 'tv' } });
      if (m === 'getWirelessDevices') return ok({ radio1: { config: { band: '5g' }, interfaces: [{ ifname: 'phy1-ap0' }] } });
      if (o === 'iwinfo') return ok({ results: [{ mac: A }] });
      if (o === 'file') return ok({ code: 0, stdout: `192.168.1.6 dev br-lan lladdr ${B.toLowerCase()} ref 1 used 0/0/0 probes 4 REACHABLE\n192.168.1.7 dev br-lan lladdr ${C.toLowerCase()} used 1 FAILED\n` });
      if (o === 'uci') {
        if (m === 'get') return ok({ values: live });
        if (m === 'add') { staged['cfg' + ++n] = { '.type': 'rule', ...a.values }; return ok({ section: 'cfg' + n }); }
        if (m === 'delete') { staged[a.section] = null; return ok({}); }
        if (m === 'apply') { for (const k in staged) { if (staged[k]) live[k] = staged[k]; else delete live[k]; delete staged[k]; } return ok(undefined); }
      }
      if (o === 'hostapd.phy1-ap0' && m === 'del_client') { kicked.push(a.addr); return ok(undefined); }
      ok(undefined, 4);
    }).then(f => { Object.assign(f.st, { live, kicked }); return f; });
  },
};

