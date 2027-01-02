// Looks around the home network: who is there, and what each device says about itself.
import dgram from 'node:dgram';
import net from 'node:net';
import http from 'node:http';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { mac as cleanMac } from './router/deco.mjs';

const run = (f, a) => new Promise(r => execFile(f, a, { windowsHide: true, timeout: 8000 }, (e, o) => r(String(o || ''))));
const wait = ms => new Promise(r => setTimeout(r, ms));
const isHome = ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

// Fast TCP latency probe (returns ms or null if unreachable). Zero telemetry, pure socket connect.
export function tcpPing(host, port, ms = 2000) {
  return new Promise(r => {
    const t0 = Date.now();
    const c = net.connect({ host, port });
    const timer = setTimeout(() => { c.destroy(); r(null); }, ms);
    c.on('connect', () => { clearTimeout(timer); c.destroy(); r(Math.max(1, Date.now() - t0)); });
    c.on('error', () => { clearTimeout(timer); r(null); });
  });
}

// Safe wrapper: sandboxed or restricted environments may throw on os.networkInterfaces().
export function safeNetworkInterfaces(reader = os.networkInterfaces) {
  try { return reader() || {}; } catch { return null; }
}

// The home address of this computer and the router, also when a VPN is on.
export async function whereAmI({ interfaces = os.networkInterfaces } = {}) {
  const raw = safeNetworkInterfaces(interfaces);
  if (!raw) return null;
  const own = Object.entries(raw).flatMap(([n, l]) => (l || []).filter(a => a.family === 'IPv4' && !a.internal && isHome(a.address)).map(a => ({ ...a, card: n })));
  if (!own.length) return null;
  let ways = [];
  if (process.platform === 'win32') ways = [...(await run('route', ['print', '-4', '0.0.0.0'])).matchAll(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)(?:\s+(\d+))?/gm)].sort((a, b) => (Number(a[3]) || 9999) - (Number(b[3]) || 9999)).map(m => [m[1], m[2]]);
  else { const t = await run(process.platform === 'darwin' ? 'route' : 'ip', process.platform === 'darwin' ? ['-n', 'get', 'default'] : ['-4', 'route', 'show', 'default']), g = /(?:gateway:|via)\s*(\d+\.\d+\.\d+\.\d+)/.exec(t); if (g) ways = [[g[1], '']]; }
  for (const [gate, via] of ways) { const a = own.find(x => x.address === via) || own.find(x => x.address.split('.').slice(0, 3).join('.') === gate.split('.').slice(0, 3).join('.')); if (a && isHome(gate)) return { ip: a.address, mac: cleanMac(a.mac), router: gate }; }
  return own[0] ? { ip: own[0].address, mac: cleanMac(own[0].mac), router: own[0].address.replace(/\d+$/, '1') } : null;
}

const door = (host, port, ms = 700) => new Promise(r => { const c = net.connect({ host, port }), t = setTimeout(() => { c.destroy(); r(false); }, ms); c.on('connect', () => { clearTimeout(t); c.destroy(); r(true); }); c.on('error', () => { clearTimeout(t); r(false); }); });
const page = (url, ms = 2500) => new Promise(r => { try { const q = http.get(url, { timeout: ms }, s => { let b = ''; s.on('data', c => { b += c; if (b.length > 60000) q.destroy(); }); s.on('end', () => r(b)); }); q.on('timeout', () => { q.destroy(); r(''); }); q.on('error', () => r('')); } catch { r(''); } });

export async function arpTable(me) {
  const t = process.platform === 'win32' ? await run('arp', ['-a', '-N', me]) : await run('arp', ['-an']), base = me.replace(/\d+$/, '');
  return new Map([...t.matchAll(/(\d+\.\d+\.\d+\.\d+)\)?\s+(?:at\s+)?([0-9a-f]{1,2}(?:[-:][0-9a-f]{1,2}){5})/gi)].map(m => [m[1], cleanMac(m[2].split(/[-:]/).map(x => x.padStart(2, '0')).join(''))]).filter(([i, m]) => i.startsWith(base) && !/^(FF:FF|01:00)/.test(m)));
}

function ssdp(me, found) {
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  s.on('error', () => s.gone?.()); s.on('message', (m, i) => { const l = /^location:\s*(\S+)/im.exec(m.toString()); if (l) (found.get(i.address) || found.set(i.address, new Set()).get(i.address)).add(l[1]); });
  return new Promise(r => { s.gone = () => r(s); s.bind(0, me, () => { for (const st of ['upnp:rootdevice', 'urn:dial-multiscreen-org:service:dial:1', 'urn:schemas-upnp-org:device:MediaRenderer:1', 'roku:ecp']) s.send(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`, 1900, '239.255.255.250', () => {}); r(s); }); });
}

const label = (b, o) => { const out = []; let end = -1, n = 0; while (n++ < 60 && o < b.length) { const l = b[o]; if (!l) { if (end < 0) end = o + 1; break; } if ((l & 0xc0) === 0xc0) { if (end < 0) end = o + 2; o = ((l & 0x3f) << 8) | b[o + 1]; continue; } out.push(b.toString('utf8', o + 1, o + 1 + l)); o += l + 1; } return [out.join('.'), end < 0 ? o : end]; };
export function readMdns(b) {
  const r = { services: new Set(), text: {}, names: new Set() }; let o = 12; if (!(b[2] & 0x80)) return r; // questions repeat what others said; only a device's own answers count
  for (let k = b.readUInt16BE(4); k--;) o = label(b, o)[1] + 4;
  for (let k = b.readUInt16BE(6) + b.readUInt16BE(8) + b.readUInt16BE(10); k-- && o < b.length;) {
    const [n, x] = label(b, o), type = b.readUInt16BE(x), len = b.readUInt16BE(x + 8), at = x + 10;
    if (type === 12 && !/_dns-sd/.test(n)) { r.services.add(n.replace(/\.local$/, '')); r.names.add(label(b, at)[0].split('._')[0]); }
    if (type === 16) for (let p = at; p < at + len;) { const l = b[p], kv = b.toString('utf8', p + 1, p + 1 + l), i = kv.indexOf('='); if (i > 0) r.text[kv.slice(0, i).toLowerCase()] = kv.slice(i + 1); p += l + 1; }
    o = at + len;
  }
  return r;
}
const SERVICES = ['_googlecast._tcp.local', '_androidtvremote2._tcp.local', '_airplay._tcp.local', '_raop._tcp.local', '_ipp._tcp.local', '_printer._tcp.local', '_hap._tcp.local', '_companion-link._tcp.local', '_spotify-connect._tcp.local', '_samsungmsf._tcp.local', '_webos-second-screen._tcp.local', '_amzn-wplay._tcp.local', '_sonos._tcp.local', '_smb._tcp.local'];
function mdns(me, found) {
  const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  s.on('error', () => {}); s.on('message', (m, i) => { try { const r = readMdns(m), e = found.get(i.address) || { services: new Set(), text: {}, names: new Set() }; r.services.forEach(x => e.services.add(x)); r.names.forEach(x => e.names.add(x)); Object.assign(e.text, r.text); found.set(i.address, e); } catch {} });
  const ask = () => SERVICES.forEach(v => { const h = Buffer.alloc(12); h.writeUInt16BE(1, 4); s.send(Buffer.concat([h, ...v.split('.').map(p => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)])), Buffer.from([0, 0, 12, 0, 1])]), 5353, '224.0.0.251', () => {}); });
  return new Promise(r => { setTimeout(() => r(s), 3000).unref(); s.on('error', () => r(null)); s.bind(5353, () => { try { s.addMembership('224.0.0.251', me); s.setMulticastInterface(me); ask(); setTimeout(() => { try { ask(); } catch {} }, 1500); } catch {} r(s); }); });
}

const tag = (x, n) => (new RegExp(`<${n}>([^<]*)<`, 'i').exec(x) || [])[1]?.trim() || '';

// One full look. Returns ip → { mac, hints }. When routers already report known IPs, only probe those gently instead of sweeping the whole /24.
export async function look(me, { knownIps = [] } = {}) {
  const said = new Map(), locs = new Map(), a = await ssdp(me, locs), b = await mdns(me, said), base = me.replace(/\d+$/, '');
  const arp = new Map(await arpTable(me));
  const targets = [...new Set(knownIps.filter(ip => ip && ip.startsWith(base) && ip !== me))];
  const knock = dgram.createSocket('udp4'); await new Promise((r, no) => { knock.on('error', e => no(e)); knock.bind(0, me, r); }).catch(e => { try { a.close(); b?.close(); } catch {} throw e; });
  if (targets.length) {
    for (let round = 0; round < 2; round++) {
      for (const ip of targets) if (!arp.has(ip)) knock.send(Buffer.alloc(1), 9, ip, () => {});
      await wait(700);
      for (const [i, m] of await arpTable(me)) arp.set(i, m);
    }
  } else {
    // Only sweep the subnet when no router is connected yet to tell us who is home.
    for (let round = 0; round < 3; round++) { for (let i = 1; i < 255; i++) { if (!arp.has(base + i)) knock.send(Buffer.alloc(1), 9, base + i, () => {}); if (i % 32 === 0) await wait(50); } await wait(round < 2 ? 900 : 1200); for (const [i, m] of await arpTable(me)) arp.set(i, m); }
  }
  for (const x of [knock, a, b]) try { x?.close(); } catch {}
  const out = new Map();
  await Promise.all([...arp].map(async ([ip, m]) => {
    const e = said.get(ip), h = { services: [...(e?.services || [])], text: e?.text || {}, names: [...(e?.names || [])] };
    const [droid, sam, lg, roku, cast, deco] = await Promise.all([6466, 8001, 3000, 8060, 8008, 20001].map(p => door(ip, p)));
    Object.assign(h, { droid, sam, lg, roku, cast, deco });
    if (sam) try { h.samsung = JSON.parse(await page(`http://${ip}:8001/api/v2/`)).device; } catch {}
    for (const u of [...(locs.get(ip) || [])].filter(u => { try { return new URL(u).hostname === ip; } catch { return false; } }).slice(0, 3)) { const x = await page(u); if (x) { h.upnp ||= { name: tag(x, 'friendlyName'), maker: tag(x, 'manufacturer'), model: tag(x, 'modelName'), type: tag(x, 'deviceType') }; if (h.upnp.model) break; } }
    out.set(ip, { ip, mac: m, hints: h });
  }));
  return out;
}

// Knocks on a few known addresses, so the computer's own table says who is still there.
export async function nudge(me, ips) {
  if (!ips.length) return;
  const s = dgram.createSocket('udp4'); s.on('error', () => {});
  await Promise.race([new Promise(r => s.bind(0, me, r)), wait(500)]);
  for (let i = 0; i < 2; i++) { for (const ip of ips) try { s.send(Buffer.alloc(1), 9, ip, () => {}); } catch {} await wait(500); }
  try { s.close(); } catch {}
}

// Wakes a sleeping device, when it allows it.
export function wake(m, me) { const b = Buffer.concat([Buffer.alloc(6, 255), ...Array(16).fill(Buffer.from(m.replace(/:/g, ''), 'hex'))]), s = dgram.createSocket('udp4'); return new Promise(r => { s.on('error', () => { try { s.close(); } catch {} r(); }); s.bind(0, me, () => { s.setBroadcast(true); let n = 3; const go = () => { s.send(b, 9, me.replace(/\d+$/, '255'), () => { if (--n) setTimeout(go, 200); else { s.close(); r(); } }); }; go(); }); }); }
