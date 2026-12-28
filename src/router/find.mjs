// Finds the central router of the house: the one the line comes into, even when another router (a mesh set, for example) stands in between.
import { execFile } from 'node:child_process';
import { Deco } from './deco.mjs';
import { Speedport } from './speedport.mjs';

const own = ip => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
// The home addresses on the way out, nearest first.
export const wayOut = () => new Promise(r => { const [f, a] = process.platform === 'win32' ? ['tracert', ['-d', '-h', '3', '-w', '400', '1.1.1.1']] : ['traceroute', ['-n', '-m', '3', '-q', '1', '-w', '1', '1.1.1.1']]; execFile(f, a, { windowsHide: true, timeout: 9000 }, (e, o) => { const out = []; for (const l of String(o || '').split(/\r?\n/)) { const m = /^\s*\d+\s.*?(\d+\.\d+\.\d+\.\d+)/.exec(l); if (!m) continue; if (!own(m[1])) break; out.push(m[1]); } r(out); }); });

export async function findCentral(gate, { kept = '', way = wayOut, speedport = {}, deco = {} } = {}) {
  const known = async h => { const s = await Speedport.probe(h, speedport); return s && { host: h, name: s.name, kind: 'speedport', box: new Speedport(h, speedport) }; };
  // The usual address first, because asking for the whole way takes a few seconds.
  const quick = [...new Set([gate, kept, '192.168.1.1'].filter(Boolean))], a = (await Promise.all(quick.map(known))).filter(Boolean); let c = a.find(x => x.host === gate) || a[0], hops = [];
  const d = c?.host === gate ? null : await Deco.probe(gate, deco);
  if (!c) { hops = (await way()).filter(h => h !== gate); c = (await Promise.all(hops.filter(h => !quick.includes(h)).map(known))).find(Boolean); }
  if (c) return { ...c, behind: c.host !== gate, between: c.host === gate ? '' : d ? 'TP-Link Deco' : '' };
  return d ? { host: gate, name: 'TP-Link Deco', kind: 'deco', box: new Deco(gate, deco), behind: false, between: '' } : null;
}
