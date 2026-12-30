// Discovers the complete home router topology: both the central ISP router (e.g. Speedport Plus 2)
// AND any secondary / mesh router (e.g. TP-Link Deco in Router Mode OR Access Point Mode).
import http from 'node:http';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { Deco } from './deco.mjs';
import { Speedport } from './speedport.mjs';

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
export async function probeTitle(host) {
  for (const [lib, port] of [[https, 443], [http, 80]]) {
    const title = await new Promise(res => {
      const q = lib.request({ host, port, path: '/', method: 'GET', rejectUnauthorized: false, timeout: 2000 }, s => {
        let b = ''; s.on('data', c => { b += c; if (b.length > 8192) q.destroy(); });
        s.on('end', () => {
          const t = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(b) || [])[1]?.replace(/\s+/g, ' ').trim() || '';
          res(t.slice(0, 60));
        });
      });
      q.on('timeout', () => { q.destroy(); res(''); }); q.on('error', () => res('')); q.end();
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

// Discovers BOTH primary (central ISP) router and optional secondary/mesh router (Deco) simultaneously.
// Returns { primary, mesh, behind, between } — backwards-compatible with single-router callers via findCentral().
export async function findTopology(gate, { kept = '', keptMesh = '', manual = '', manualMesh = '', way = wayOut, speedport = {}, deco = {} } = {}) {
  let primary = null, mesh = null;

  // 1. Check explicit manual overrides first
  if (manual && own(manual)) {
    primary = (await probeSpeedport(manual, speedport)) || (await probeDeco(manual, deco));
  }
  if (manualMesh && own(manualMesh) && manualMesh !== primary?.host) {
    mesh = await probeDeco(manualMesh, deco);
  }

  // 2. Fast parallel probe of gateway, remembered central IP, and 192.168.1.1
  if (!primary) {
    const quick = [...new Set([gate, kept, '192.168.1.1'].filter(Boolean))];
    const spFound = (await Promise.all(quick.map(h => probeSpeedport(h, speedport)))).filter(Boolean);
    primary = spFound.find(x => x.host === gate) || spFound[0] || null;

    // Also probe local gateway as Deco (for Router-Mode Deco behind Speedport, OR standalone Deco!)
    const gateDeco = primary?.host === gate ? null : await probeDeco(gate, deco);

    // If no Speedport on quick IPs, trace upstream hops to find a central Speedport behind Deco
    if (!primary) {
      const hops = (await way()).filter(h => h !== gate && !quick.includes(h));
      primary = (await Promise.all(hops.map(h => probeSpeedport(h, speedport)))).find(Boolean) || null;
    }

    if (primary && gateDeco && gateDeco.host !== primary.host) {
      // DUAL-ROUTER DOUBLE-NAT MODE: Speedport upstream + Deco at our local gateway!
      mesh ||= gateDeco;
    } else if (!primary && gateDeco) {
      // Standalone Deco is our primary router
      primary = gateDeco;
    }
  }

  // 3. If primary is Speedport and we still don't have a Deco mesh router, check remembered mesh IP (e.g. Deco in Access Point mode on 192.168.1.x!)
  if (primary && primary.kind === 'speedport' && !mesh && keptMesh && own(keptMesh) && keptMesh !== primary.host) {
    mesh = await probeDeco(keptMesh, deco);
  }

  // If primary is on another subnet (e.g. 192.168.1.1) and our local gateway is Deco (192.168.68.1):
  // behind = true ONLY if we don't have a controllable mesh router handling our subnet!
  // We keep `doubleNat` true so UI knows we are bridging two subnets with Dual-Router orchestration.
  const doubleNat = !!(primary && primary.host !== gate);
  const between = doubleNat ? (mesh ? mesh.name : '') : '';
  return {
    primary,
    mesh,
    doubleNat,
    behind: doubleNat && !mesh,
    between,
  };
}

// Backwards-compatible single-router helper
export async function findCentral(gate, opts = {}) {
  const t = await findTopology(gate, opts);
  if (!t.primary) return null;
  return { ...t.primary, behind: t.doubleNat, between: t.between, mesh: t.mesh };
}
