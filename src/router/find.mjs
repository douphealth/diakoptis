// Finds the central router of the house: the one the line comes into, even when another router (a mesh set, for example) stands in between.
import http from 'node:http';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { Deco } from './deco.mjs';
import { Speedport } from './speedport.mjs';

const own = ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
// The home addresses on the way out, nearest first.
export const wayOut = () => new Promise(r => { const [f, a] = process.platform === 'win32' ? ['tracert', ['-d', '-h', '3', '-w', '400', '1.1.1.1']] : ['traceroute', ['-n', '-m', '3', '-q', '1', '-w', '1', '1.1.1.1']]; execFile(f, a, { windowsHide: true, timeout: 9000 }, (e, o) => { const out = []; for (const l of String(o || '').split(/\r?\n/)) { const m = /^\s*\d+\s.*?(\d+\.\d+\.\d+\.\d+)/.exec(l); if (!m) continue; if (!own(m[1])) break; out.push(m[1]); } r(out); }); });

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

export async function findCentral(gate, { kept = '', manual = '', way = wayOut, speedport = {}, deco = {} } = {}) {
  const known = async h => {
    const s = await Speedport.probe(h, speedport);
    return s && { host: h, name: s.name, kind: 'speedport', box: new Speedport(h, speedport) };
  };
  // If user configured a manual router IP, check it first (both Speedport and Deco).
  if (manual && own(manual)) {
    const [sp, dc] = await Promise.all([known(manual), Deco.probe(manual, deco)]);
    if (sp) return { ...sp, behind: sp.host !== gate, between: sp.host === gate ? '' : '' };
    if (dc) return { host: manual, name: 'TP-Link Deco', kind: 'deco', box: new Deco(manual, deco), behind: false, between: '' };
  }
  // The usual address first, because asking for the whole way takes a few seconds.
  const quick = [...new Set([gate, kept, '192.168.1.1'].filter(Boolean))];
  const a = (await Promise.all(quick.map(known))).filter(Boolean);
  let c = a.find(x => x.host === gate) || a[0];
  const d = c?.host === gate ? null : await Deco.probe(gate, deco);
  if (!c) {
    const hops = (await way()).filter(h => h !== gate);
    c = (await Promise.all(hops.filter(h => !quick.includes(h)).map(known))).find(Boolean);
  }
  if (c) return { ...c, behind: c.host !== gate, between: c.host === gate ? '' : d ? 'TP-Link Deco' : '' };
  if (d) return { host: gate, name: 'TP-Link Deco', kind: 'deco', box: new Deco(gate, deco), behind: false, between: '' };
  return null;
}
