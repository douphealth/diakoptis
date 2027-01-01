// The real program and the real screen, in front of a make-believe router and televisions. Password: let-me-in, TV code: 4A7F2C.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fakeDeco, HOUSE } from './fake-deco.mjs';
import { Deco } from '../src/router/deco.mjs';
import { Home } from '../src/home.mjs';
import { Keep } from '../src/keep.mjs';
import { serve } from '../src/server.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-play-')), box = await fakeDeco({ clients: HOUSE.map(c => ({ ...c })), nodes: [{ mac: '84-D8-1B-10-20-6C', device_ip: '192.168.50.1', nickname: 'living_room', device_model: 'M4', role: 'master', group_status: 'connected' }] });
const me = { ip: '192.168.50.107', mac: '02:11:22:33:44:55', router: '192.168.50.1' }, tvHints = { droid: true, text: { fn: 'Bedroom TV', md: 'MiTV-AESP0' }, upnp: { maker: 'Xiaomi', model: 'MiTV-AESP0' } };
const scan = async () => { await new Promise(r => setTimeout(r, 900)); return new Map([['105', { ip: '192.168.50.105', mac: '60:35:73:10:20:3B', hints: tvHints }], ['1', { ip: '192.168.50.1', mac: '84:D8:1B:10:20:6C', hints: {} }]]); };
const keep = new Keep(dir), home = new Home(keep, { router: new Deco('127.0.0.1', { port: box.port }), where: async () => me, scan, table: async () => new Map() });
let on = true; const bad = c => Object.assign(new Error(), { code: c }); home.pairStart = async () => ({ way: 'androidtv', length: 6 }); home.pairStop = () => {}; home.pairCode = async (m, c) => { if (String(c).toUpperCase() !== '4A7F2C') throw bad('code'); keep.d.tv[m] = { way: 'androidtv' }; home.tvs.set(m, { host: '192.168.50.105', linked: true, on, retry() {}, stop() {}, async power(x) { this.on = on = x; return true; } }); home.push(); return true; };
setInterval(() => { for (const c of box.state.clients) c.down_speed = Math.round((HOUSE.find(h => h.mac === c.mac)?.down_speed || 0) * (.6 + Math.random() * .8)); }, 1500);
const away = []; http.createServer((q, r) => { const l = box.state.clients; if (q.url === '/leave') { const i = l.findIndex(c => c.mac.startsWith('6A')); if (i >= 0) away.push(...l.splice(i, 1)); } if (q.url === '/back') l.push(...away.splice(0)); r.end('ok'); }).listen((Number(process.argv[2]) || 8797) + 1, '127.0.0.1');
const s = serve(home, keep, { relay: '', port: Number(process.argv[2]) || 8797 }); console.log('http://127.0.0.1:' + await s.listen() + '/'); await home.start(); if (process.argv[3]) setTimeout(() => { s.close(); home.stop(); box.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }, Number(process.argv[3]) * 1000);
