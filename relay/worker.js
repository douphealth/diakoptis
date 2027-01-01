// The relay: lets a phone reach the home from anywhere without opening a door on the router. Cloudflare Worker with one Durable Object for each home.
import { DurableObject } from 'cloudflare:workers';
import { roomOf } from '../web/seal.js';
import { Rooms } from './house.js';

export class House extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); this.rooms = new Rooms(ctx); }
  fetch(q) {
    const { 0: theirs, 1: ours } = new WebSocketPair();
    if (!this.rooms.join(ours, q.headers.get('x-role'))) return new Response('full', { status: 503 });
    return new Response(null, { status: 101, webSocket: theirs, headers: { 'Sec-WebSocket-Protocol': 'diakoptis' } });
  }
  webSocketMessage(ws, m) { this.rooms.message(ws, m); }
  webSocketClose(ws) { this.rooms.gone(ws); }
  webSocketError(ws) { this.rooms.gone(ws); }
}
const no = (status, text) => new Response(text + '\n', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
export default {
  async fetch(q, env) {
    const url = new URL(q.url), words = (q.headers.get('sec-websocket-protocol') || '').split(',').map(s => s.trim());
    if (url.pathname === '/') return no(200, 'Homeswitch relay. It carries sealed messages between a home and its own phones.');
    if (q.headers.get('upgrade')?.toLowerCase() !== 'websocket' || !words.includes('diakoptis')) return no(426, 'websocket only');
    if (env.PACE && !(await env.PACE.limit({ key: q.headers.get('cf-connecting-ip') || 'x' })).success) return no(429, 'slow down');
    let room = '', role = '';
    if (url.pathname === '/v1/home') { const s = words.find(w => /^h\.[\w-]{43}$/.test(w)); if (!s) return no(401, 'who?'); room = await roomOf(s.slice(2)); role = 'home'; }
    else { const m = /^\/v1\/phone\/([\w-]{32})$/.exec(url.pathname); if (!m) return no(404, 'nothing here'); const from = q.headers.get('origin'), own = (env.PAGES || '').split(' ').filter(Boolean); if (from && own.length && !own.includes(from)) return no(403, 'origin'); room = m[1]; role = 'phone'; }
    return env.HOUSE.get(env.HOUSE.idFromName(room)).fetch(new Request('https://house/', { headers: { 'x-role': role, upgrade: 'websocket' } }));
  },
};
