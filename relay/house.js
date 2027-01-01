// One home on the relay: passes sealed bytes between the home and its phones. It keeps nothing and can read nothing.
const MOST_PHONES = 12, BIG_UP = 65536, BIG_DOWN = 524288, BURST = 150, SPAN = 10000;
export class Rooms {
  constructor(ctx) { this.ctx = ctx; this.pace = new WeakMap(); }
  get home() { return this.ctx.getWebSockets('home').find(w => w.readyState === 1); }
  phones() { return this.ctx.getWebSockets('phone').filter(w => w.readyState === 1); }
  #tell(w, o) { try { w?.send(JSON.stringify(o)); } catch {} }
  join(ws, role) {
    if (role === 'home') {
      for (const w of this.ctx.getWebSockets('home')) { w.serializeAttachment({ role: 'old' }); try { w.close(4001, 'replaced'); } catch {} }
      this.ctx.acceptWebSocket(ws, ['home']); ws.serializeAttachment({ role });
      for (const p of this.phones()) { this.#tell(ws, { open: p.deserializeAttachment().c }); this.#tell(p, { home: true }); }
      return true;
    }
    if (this.phones().length >= MOST_PHONES) return false;
    const c = crypto.getRandomValues(new Uint32Array(1))[0];
    this.ctx.acceptWebSocket(ws, ['phone', 'c' + c]); ws.serializeAttachment({ role, c });
    const home = this.home; this.#tell(home, { open: c }); this.#tell(ws, { home: !!home });
    return true;
  }
  #calm(ws) { const now = Date.now(), p = this.pace.get(ws) || { at: now, n: 0 }; if (now - p.at > SPAN) { p.at = now; p.n = 0; } p.n++; this.pace.set(ws, p); return p.n <= BURST; }
  message(ws, m) {
    const me = ws.deserializeAttachment() || {}; if (me.role === 'old') return;
    if (me.role === 'phone') {
      if (typeof m === 'string') return;
      if (m.byteLength > BIG_UP || !this.#calm(ws)) { try { ws.close(4008, 'too much'); } catch {} return this.gone(ws); }
      const home = this.home; if (!home) return this.#tell(ws, { home: false });
      const b = new Uint8Array(m.byteLength + 4); new DataView(b.buffer).setUint32(0, me.c); b.set(new Uint8Array(m), 4); try { home.send(b); } catch {}
      return;
    }
    if (typeof m === 'string') { let c; try { c = JSON.parse(m).close; } catch {} if (Number.isInteger(c)) for (const p of this.ctx.getWebSockets('c' + c)) { p.serializeAttachment({ role: 'old' }); try { p.close(4003, 'closed'); } catch {} } return; }
    if (m.byteLength < 5 || m.byteLength > BIG_DOWN) return;
    const p = this.ctx.getWebSockets('c' + new DataView(m).getUint32(0)).find(w => w.readyState === 1); try { p?.send(m.slice(4)); } catch {}
  }
  gone(ws) {
    const me = ws.deserializeAttachment() || {}; if (me.role === 'old') return; ws.serializeAttachment({ role: 'old' });
    if (me.role === 'phone') this.#tell(this.home, { gone: me.c }); else if (!this.home) for (const p of this.phones()) this.#tell(p, { home: false });
  }
}
