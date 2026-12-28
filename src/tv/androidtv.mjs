// Android TV / Google TV: the same local remote-control service the Google Home app uses.
// Pairing on port 6467 (the TV shows a code), commands on port 6466.
import tls from 'node:tls';
import crypto from 'node:crypto';

/* ---- the few protobuf pieces that are needed ---- */
const vint = n => { const o = []; n = Number(n); while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return Buffer.from(o); };
const num = (f, v) => Buffer.concat([vint(f * 8), vint(v)]);
const sub = (f, ...p) => { const b = Buffer.concat(p.map(x => typeof x === 'string' ? Buffer.from(x) : x)); return Buffer.concat([vint(f * 8 + 2), vint(b.length), b]); };
const readV = (b, i) => { let v = 0, m = 1; for (;;) { if (i >= b.length) return null; const c = b[i++]; v += (c & 127) * m; if (c < 128) return [v, i]; m *= 128; } };
export const parse = b => {
  const o = {}; let i = 0;
  while (i < b.length) {
    const t = readV(b, i); if (!t) break; i = t[1]; const f = Math.floor(t[0] / 8), w = t[0] % 8; let v;
    if (w === 0) { const r = readV(b, i); if (!r) break; [v, i] = r; } else if (w === 2) { const r = readV(b, i); if (!r) break; v = b.subarray(r[1], r[1] + r[0]); i = r[1] + r[0]; }
    else if (w === 5) { v = b.subarray(i, i + 4); i += 4; } else if (w === 1) { v = b.subarray(i, i + 8); i += 8; } else break;
    o[f] = v;
  }
  return o;
};
export { num, sub, vint };

export class TvError extends Error { constructor(code, m) { super(m || code); this.code = code; } }

const reader = on => { let buf = Buffer.alloc(0); return d => { buf = Buffer.concat([buf, d]); for (;;) { const r = readV(buf, 0); if (!r || buf.length < r[1] + r[0]) return; const m = buf.subarray(r[1], r[1] + r[0]); buf = Buffer.from(buf.subarray(r[1] + r[0])); on(parse(m)); } }; };
const dial = (host, port, id, wait = 6000) => new Promise((ok, no) => {
  const s = tls.connect({ host, port, key: id.key, cert: id.cert, rejectUnauthorized: false, checkServerIdentity: () => undefined });
  const t = setTimeout(() => { s.destroy(); no(new TvError('away', 'no answer')); }, wait);
  s.once('secureConnect', () => { clearTimeout(t); s.setNoDelay(true); ok(s); });
  s.once('error', e => { clearTimeout(t); no(new TvError(/ECONN|EHOST|ENET|ETIMEDOUT/.test(e.code || '') && !/RESET/.test(e.code) ? 'away' : 'pair', e.code || e.message)); });
});

/* ---- pairing ---- */
const big = hex => { let h = hex.replace(/^0+/, ''); if (h.length % 2) h = '0' + h; return Buffer.from(h, 'hex'); };
const numbers = pem => { const j = new crypto.X509Certificate(pem).publicKey.export({ format: 'jwk' }); return [big(Buffer.from(j.n, 'base64url').toString('hex')), big(Buffer.from(j.e, 'base64url').toString('hex'))]; };
const outer = (f, ...p) => { const b = Buffer.concat([num(1, 2), num(2, 200), sub(f, ...p)]); return Buffer.concat([vint(b.length), b]); };
export const secretFor = (clientPem, serverRaw, code) => {
  const h = crypto.createHash('sha256'); for (const p of [clientPem, serverRaw]) for (const n of numbers(p)) h.update(n);
  h.update(Buffer.from(code.slice(2), 'hex')); return h.digest();
};

export class Pairing {
  // Asks the TV to show its six-letter code.
  static async start(host, id, { port = 6467, name = 'Home Remote' } = {}) {
    const p = new Pairing(); p.id = id; p.s = await dial(host, port, id); p.server = p.s.getPeerCertificate(true).raw;
    await new Promise((ok, no) => {
      const t = setTimeout(() => { p.close(); no(new TvError('away', 'the TV did not show a code')); }, 9000), bad = e => { clearTimeout(t); no(new TvError('pair', e?.message)); };
      p.fail = bad; p.s.on('error', e => p.fail(e)); p.s.on('close', () => { p.closed = true; p.fail(new Error('closed')); });
      p.s.on('data', reader(m => {
        if (m[2] !== 200) return p.fail(new Error('status ' + m[2]));
        if (m[11]) p.s.write(outer(20, sub(1, num(1, 3), num(2, 6)), num(3, 1)));
        else if (m[20]) p.s.write(outer(30, sub(1, num(1, 3), num(2, 6)), num(2, 1)));
        else if (m[31] !== undefined) { clearTimeout(t); ok(); }
        else if (m[41] !== undefined) p.done?.();
      }));
      p.s.write(outer(10, sub(1, 'atvremote'), sub(2, name)));
    });
    return p;
  }
  finish(code) {
    code = String(code).toUpperCase().replace(/\s/g, ''); if (!/^[0-9A-F]{6}$/.test(code)) throw new TvError('code', 'six characters 0-9 A-F');
    const secret = secretFor(this.id.cert, this.server, code); if (secret[0] !== parseInt(code.slice(0, 2), 16)) throw new TvError('code', 'wrong code');
    if (this.closed) throw new TvError('expired', 'the code expired');
    return new Promise((ok, no) => { const t = setTimeout(() => no(new TvError('away')), 9000); this.fail = () => { clearTimeout(t); no(new TvError('code')); }; this.done = () => { clearTimeout(t); this.fail = () => {}; this.close(); ok(true); }; this.s.write(outer(40, sub(1, secret))); });
  }
  close() { this.fail = () => {}; this.s?.destroy(); }
}

/* ---- the remote itself: stays connected and knows whether the TV is on ---- */
const PING = 1, KEY = 2, POWER = 32, VOLUME = 64, APP = 512;
export const KEYS = { power: 26, sleep: 223, wake: 224, volup: 24, voldown: 25, mute: 164, home: 3, back: 4 };

export class AndroidTv {
  constructor(host, id, { port = 6466, onState = () => {} } = {}) { Object.assign(this, { host, id, port, onState }); this.on = null; this.linked = false; this.stopped = false; this.pause = 2000; this.#open(); }
  #send(...p) { const b = Buffer.concat(p); this.s?.write(Buffer.concat([vint(b.length), b])); }
  async #open() {
    if (this.stopped) return;
    try { this.s = await dial(this.host, this.port, this.id); } catch (e) { this.linked = false; if (e.code === 'pair') { this.unpaired = true; } this.#later(); return; }
    let want = PING | KEY | POWER | VOLUME | APP;
    this.s.on('data', reader(m => {
      this.last = Date.now(); this.unpaired = false;
      if (m[1]) { const c = parse(m[1]); want &= Number(c[1]) || want; if (c[2]) { const d = parse(c[2]); this.info = { model: String(d[1] || ''), maker: String(d[2] || '') }; }
        this.#send(sub(1, num(1, want), sub(2, num(3, 1), sub(4, '1'), sub(5, 'atvremote'), sub(6, '1.0.0')))); }
      else if (m[2]) this.#send(sub(2, num(1, want)));
      else if (m[8]) this.#send(sub(9, num(1, parse(m[8])[1] || 0)));
      else if (m[40] !== undefined) { const on = !!parse(m[40])[1]; this.linked = true; this.pause = 2000; if (on !== this.on) { this.on = on; } this.onState(this); this.waiters?.splice(0).forEach(f => f()); }
      else if (m[50]) { const v = parse(m[50]); this.volume = { level: v[7] || 0, max: v[6] || 100, muted: !!v[8] }; this.onState(this); }
    }));
    this.last = Date.now(); clearInterval(this.beat); this.beat = setInterval(() => { if (Date.now() - this.last > 17000) this.s?.destroy(); }, 4000);
    this.s.on('error', e => { if (/alert|certificate/i.test(e.message)) this.unpaired = true; }); this.s.on('close', () => { clearInterval(this.beat); this.linked = false; this.onState(this); this.#later(); });
  }
  #later() { if (this.stopped) return; clearTimeout(this.t); this.t = setTimeout(() => this.#open(), this.pause); this.pause = Math.min(60000, this.pause * 1.7); }
  retry() { if (!this.linked) { this.pause = 1500; clearTimeout(this.t); this.#open(); } }
  key(code) { if (!this.linked) throw new TvError('away', 'not connected'); this.#send(sub(10, num(1, code), num(2, 3))); }
  // Presses the power key only when the TV is not already where we want it, then waits for the TV to say so itself.
  async power(on, wait = 7000) {
    if (!this.linked) throw new TvError('away', 'not connected'); if (this.on === on) return true;
    this.key(KEYS.power); const end = Date.now() + wait;
    while (Date.now() < end) { if (this.on === on || (!on && !this.linked)) return true; await new Promise(r => { const t = setTimeout(r, 250); (this.waiters ||= []).push(() => { clearTimeout(t); r(); }); }); }
    return this.on === on;
  }
  stop() { this.stopped = true; clearTimeout(this.t); clearInterval(this.beat); this.s?.destroy(); }
}
