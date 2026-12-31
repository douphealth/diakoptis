// Finds the router of a home, whatever its make, and a second one behind or in front of it (for example a Deco behind the box of the provider).
import http from 'node:http';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { Deco } from './deco.mjs';
import { Speedport } from './speedport.mjs';
import { Fritz } from './fritz.mjs';
import { Keenetic } from './keenetic.mjs';
import { Unifi } from './unifi.mjs';
import { Asus } from './asus.mjs';
import { Netgear } from './netgear.mjs';
import { Mikrotik } from './mikrotik.mjs';
import { Openwrt } from './openwrt.mjs';

// Every router the program can control. A new make is one file in this folder and one word here (see docs/ROUTERS.md).
export const DRIVERS = [Fritz, Keenetic, Unifi, Asus, Netgear, Mikrotik, Openwrt];

const own = ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

// The home addresses on the way out, nearest first.
export const wayOut = () => new Promise(r => {
  const [f, a] = process.platform === 'win32'
    ? ['tracert', ['-d', '-h', '3', '-w', '400', '1.1.1.1']]
    : ['traceroute', ['-n', '-m', '3', '-q', '1', '-w', '1', '1.1.1.1']];
  execFile(f, a, { windowsHide: true, timeout: 9000 }, (e, o) => {
    const out = [];
    for (const l of String(o || '').split(/\r?\n/)) {
      const m = /^\s*\d+\s.*?(\d+\.\d+\.\d+\.\d+)/.exec(l);
      if (!m) continue;
      if (!own(m[1])) break;
      out.push(m[1]);
    }
    r(out);
  });
});

// Quick title sniff for unknown routers so the UI can show what router is there and link to it.
export async function probeTitle(host, doors = [[https, 443], [http, 80]]) {
  for (const [lib, port] of doors) {
    const title = await new Promise(res => {
      let done = false, b = '';
      const finish = () => {
        if (done) return; done = true;
        const t = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(b) || [])[1]?.replace(/\s+/g, ' ').trim() || '';
        res(t.slice(0, 60));
      };
      const q = lib.request({ host, port, path: '/', method: 'GET', rejectUnauthorized: false, timeout: 2000 }, s => {
        s.on('data', c => { b += c; if (/<\/title>/i.test(b) || b.length > 16384) { finish(); q.destroy(); } });
        s.on('end', finish);
      });
      q.on('timeout', () => { finish(); q.destroy(); }); q.on('error', finish); q.end();
    });
    if (title) return title;
  }
  return '';
}

async function probeSpeedport(h, opt) {
  const s = await Speedport.probe(h, opt);
  return s && { host: h, name: s.name, kind: 'speedport', box: new Speedport(h, opt) };
}

async function probeDeco(h, opt) {
  const d = await Deco.probe(h, opt);
  return d && { host: h, name: 'TP-Link Deco', kind: 'deco', plain: !!d.plain, box: new Deco(h, { ...opt, plain: d.plain }) };
}

const probeWith = async (D, h, opt) => { const r = await D.probe(h, opt).catch(() => null); return r && { host: h, name: r.name || D.label, kind: D.kind, box: new D(h, { ...opt, ...r }) }; };
// What stands at this address? The kind it was last time is asked first, so a known home costs one question.
export async function identify(h, { keptKind = '', speedport = {}, deco = {}, others = {} } = {}) {
  const ways = [['speedport', () => probeSpeedport(h, speedport)], ...DRIVERS.map(D => [D.kind, () => probeWith(D, h, others[D.kind])]), ['deco', () => probeDeco(h, deco)]];
  const first = ways.find(w => w[0] === keptKind), hit = first && await first[1](); if (hit) return hit;
  return (await Promise.all(ways.filter(w => w !== first).map(w => w[1]().catch(() => null)))).find(Boolean) || null;
}

// Finds the router the line comes into and, if there is one, a Deco with a network of its own.
// Returns { primary, mesh, doubleNat, behind, between }.
export async function findTopology(gate, { kept = '', keptKind = '', keptMesh = '', manual = '', manualMesh = '', way = wayOut, speedport = {}, deco = {}, others = {} } = {}) {
  let primary = null, mesh = null; const opt = { speedport, deco, others }, who = (h, k) => identify(h, { ...opt, keptKind: k });

  if (manual && own(manual)) primary = await who(manual, keptKind);
  if (manualMesh && own(manualMesh) && manualMesh !== primary?.host) mesh = await probeDeco(manualMesh, deco);

  if (!primary) {
    const here = await who(gate, kept === gate ? keptKind : '');
    if (here && here.kind !== 'deco') primary = here;
    else {
      // A Deco, or a router we cannot talk to: the box of the provider may stand further out.
      const near = [...new Set([kept, '192.168.1.1'])].filter(h => h && own(h) && h !== gate), found = (await Promise.all(near.map(h => h === kept ? who(h, keptKind) : probeSpeedport(h, speedport)))).filter(Boolean);
      primary = found.find(x => x.kind !== 'deco') || null;
      if (!primary) { const hops = (await way()).filter(h => h !== gate && !near.includes(h)); primary = (await Promise.all(hops.map(h => who(h, '')))).find(x => x && x.kind !== 'deco') || null; }
      if (primary && here) mesh ||= here; else primary ||= here;
    }
  }

  // A Deco that only spreads the Wi-Fi (access point mode) lives next to the main router; its address is remembered.
  if (primary && primary.kind !== 'deco' && !mesh && keptMesh && own(keptMesh) && keptMesh !== primary.host) mesh = await probeDeco(keptMesh, deco);

  // Two networks: the main router is not the one this computer goes through. A controller on the same network is not a second network.
  const net = ip => String(ip).split('.').slice(0, 3).join('.'), doubleNat = !!(primary && primary.host !== gate && (net(primary.host) !== net(gate) || primary.kind === 'speedport'));
  return { primary, mesh, doubleNat, behind: doubleNat && !mesh, between: doubleNat && mesh ? mesh.name : '' };
}

// Backwards-compatible single-router helper
export async function findCentral(gate, opts = {}) {
  const t = await findTopology(gate, opts);
  if (!t.primary) return null;
  return { ...t.primary, behind: t.doubleNat, between: t.between, mesh: t.mesh };
}
