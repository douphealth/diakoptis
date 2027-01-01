// The real rooms of the relay (relay/house.js) in memory, with sockets that behave like WebSocket.
import { Rooms } from '../relay/house.js';
import { roomOf } from '../web/seal.js';
export function fakeRelay() {
  const houses = new Map(), seen = [], copy = m => typeof m === 'string' ? m : new Uint8Array(m instanceof ArrayBuffer ? m : m.buffer.slice(m.byteOffset, m.byteOffset + m.byteLength)).buffer;
  const houseOf = room => { let h = houses.get(room); if (!h) { const l = []; h = { rooms: new Rooms({ acceptWebSocket: (w, tags) => l.push({ w, tags }), getWebSockets: t => l.filter(x => x.tags.includes(t)).map(x => x.w) }), list: l }; houses.set(room, h); } return h; };
  const relay = { down: false, seen, houses, tamper: null, kill: () => { for (const h of houses.values()) for (const { w } of h.list) w.close(1012); } };
  relay.Socket = class {
    constructor(url, words) { this.readyState = 0; this.url = url; queueMicrotask(async () => {
      if (relay.down) { this.readyState = 3; this.onerror?.({}); return this.onclose?.({ code: 1006 }); }
      const role = url.endsWith('/v1/home') ? 'home' : 'phone', room = role === 'home' ? await roomOf(words[1].slice(2)) : url.split('/').at(-1), h = this.h = houseOf(room), me = this;
      this.far = { readyState: 1, serializeAttachment(x) { this.a = structuredClone(x); }, deserializeAttachment() { return this.a; }, send(m) { const c = copy(m); if (typeof c !== 'string') seen.push(Buffer.from(c)); setImmediate(() => { if (me.readyState === 1) me.onmessage?.({ data: relay.tamper && typeof c !== 'string' ? relay.tamper(c) : c }); }); }, close(code = 1000) { if (this.readyState === 3) return; this.readyState = 3; me.readyState = 3; setImmediate(() => { h.rooms.gone(this); me.onclose?.({ code }); }); } };
      this.readyState = 1; this.onopen?.({}); if (!h.rooms.join(this.far, role)) { this.readyState = 3; this.onclose?.({ code: 1013 }); }
    }); }
    send(m) { if (this.readyState !== 1) throw new Error('closed'); const c = copy(m); if (c === 'ping') return setImmediate(() => this.onmessage?.({ data: 'pong' })); if (typeof c !== 'string') seen.push(Buffer.from(c)); setImmediate(() => this.h.rooms.message(this.far, c)); }
    close() { this.far?.close(1000); this.readyState = 3; }
  };
  return relay;
}
