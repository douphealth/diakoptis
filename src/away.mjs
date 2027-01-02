// The home as seen from outside. The home itself calls the relay, so no door is opened on the router, and every phone has a key of its own that can be taken back.
import { answer, cleanCode, fresh, fromCode, newCode, NO, roomOf } from '../web/seal.js';
import { cleanSub, newVapid, post } from './webpush.mjs';
const fault = code => Object.assign(new Error(code), { code }), MOST = 20, PAIR = 600000, GAP = 900;

// One line to the relay. It calls again by itself, each time a little later.
class Line {
  constructor(url, secret, { data, gone, state = () => {}, Socket, beat = 30000, first = 1000 }) { Object.assign(this, { url, secret, data, gone, state, Socket, beat, first, wait: first, up: false }); this.#call(); }
  #call() {
    if (this.over) return; let ws; try { ws = this.ws = new this.Socket(this.url + '/v1/home', ['diakoptis', 'h.' + this.secret]); } catch { return this.#again(); }
    ws.binaryType = 'arraybuffer'; let heard = Date.now(), ended = false;
    const end = code => { if (ended) return; ended = true; clearInterval(beat); this.up = false; this.gone(null); this.state(false); try { ws.close(); } catch {} if (code === 4001) this.wait = 120000; this.#again(); }; // someone else answers as this home: step back for a while
    const beat = setInterval(() => { if (Date.now() - heard > this.beat * 2.5) return end(0); try { if (ws.readyState === 1) ws.send('ping'); } catch {} }, this.beat); beat.unref?.();
    ws.onopen = () => { heard = Date.now(); this.wait = this.first; this.up = true; this.state(true); };
    ws.onmessage = e => { heard = Date.now(); if (ended || e.data === 'pong') return; if (typeof e.data === 'string') { let o; try { o = JSON.parse(e.data); } catch { return; } if (Number.isInteger(o?.gone)) this.gone(o.gone); return; } const b = new Uint8Array(e.data); if (b.length > 4) this.data(new DataView(b.buffer, b.byteOffset).getUint32(0), b.subarray(4)); };
    ws.onclose = e => end(e.code); ws.onerror = () => end(0);
  }
  #again() { if (this.over) return; clearTimeout(this.t); this.t = setTimeout(() => this.#call(), this.wait * (.8 + Math.random() * .4)); this.t.unref?.(); this.wait = Math.min(60000, Math.max(this.first, this.wait * 1.8)); }
  send(c, b) { const o = new Uint8Array(b.length + 4); new DataView(o.buffer).setUint32(0, c); o.set(b, 4); try { if (this.up) this.ws.send(o); } catch {} }
  drop(c) { try { if (this.up) this.ws.send(JSON.stringify({ close: c })); } catch {} }
  stop() { this.over = true; clearTimeout(this.t); try { this.ws?.close(); } catch {} }
}

export class Away {
  // `enter(phone, me)` gives a phone its place in the house and `act(phone, body)` does what it asks.
  constructor(keep, { relay = '', page = 'https://diakoptis.pages.dev/app/', enter, act, leave = () => {}, changed = () => {}, Socket = globalThis.WebSocket, first } = {}) {
    Object.assign(this, { keep, relay: relay.replace(/\/+$/, ''), page, enter, act, leave, changed, Socket, first }); this.talk = new Map(); this.pairing = null;
    const d = keep.d; if (!d.away || typeof d.away !== 'object') d.away = { on: false }; if (!Array.isArray(d.away.phones)) d.away.phones = [];
  }
  get d() { return this.keep.d.away; }
  get can() { return !!this.relay && !!this.Socket; }
  get vapid() { if (!this.d.vapid) { this.d.vapid = newVapid(); this.keep.saveNow(); } return this.d.vapid; }
  start() { if (this.d.on && this.can && !this.line) { this.d.secret ||= fresh(); this.keep.saveNow(); this.line = this.#line(this.d.secret, this.talk, id => this.d.phones.find(p => p.id === id)?.key, (s, m) => this.#hear(s, m), up => { if (!up || this.was !== up) { this.was = up; this.changed(); } }); } }
  setOn(on) { if (on && !this.can) throw fault('unsupported'); this.d.on = !!on; this.keep.saveNow(); if (on) this.start(); else { this.stopPair(); this.#hang(); } this.changed(); return true; }
  #hang() { const l = this.line; this.line = null; for (const c of [...this.talk.keys()]) this.#end(this.talk, c); l?.stop(); }
  stop() { this.stopPair(); this.#hang(); }

  #line(secret, talk, keyOf, hear, state) {
    const line = new Line(this.relay, secret, { Socket: this.Socket, state, first: this.first, gone: c => { for (const k of c === null ? [...talk.keys()] : [c]) this.#end(talk, k); }, data: (c, b) => {
      const s = talk.get(c);
      if (b[0] === 0) { this.#end(talk, c); const me = { c, line, talk, queue: Promise.resolve() }; talk.set(c, me);
        me.queue = answer(b, keyOf).then(a => { if (talk.get(c) !== me) return; if (!a) { talk.delete(c); line.send(c, NO); return; } Object.assign(me, { id: a.id, seal: a.seal }); line.send(c, a.reply); }).catch(() => { if (talk.get(c) === me) talk.delete(c); line.drop(c); }); return; }
      // Nothing is done before the first sealed word opens: that is what proves the phone has the key.
      if (b[0] === 1 && s) s.queue = s.queue.then(async () => { if (!s.seal || talk.get(c) !== s) return; let m; try { m = await s.seal.open(b); } catch { this.#end(talk, c); line.drop(c); return; } hear(s, m); }).catch(e => console.error('away:', e.message));
    } });
    return line;
  }
  #end(talk, c) { const s = talk.get(c); if (!s) return; talk.delete(c); clearTimeout(s.t); if (s.place) { this.leave(s.place); s.place = null; const p = this.d.phones.find(x => x.id === s.id); if (p) { p.seen = Date.now(); this.keep.save(5000); } this.changed(); } }
  async #tell(s, o) { const b = await s.seal.lock(o); if (s.talk.get(s.c) === s) s.line.send(s.c, b); }
  // Many things change at once in a house. A phone far away hears the newest picture about once a second, not all of them.
  #show(s, v) { s.next = v; if (s.t) return; const go = () => { s.t = null; if (!s.next) return; const n = s.next; s.next = null; s.at = Date.now(); this.#tell(s, { k: 'view', v: n }).catch(() => {}); }, left = GAP - (Date.now() - (s.at || 0)); if (left <= 0) go(); else { s.t = setTimeout(go, left); s.t.unref?.(); } }

  #hear(s, m) {
    const p = this.d.phones.find(x => x.id === s.id); if (!p || !m) return;
    if (m.k === 'hi') { if (s.place) return; s.seal.squeeze = !!m.z; p.seen = Date.now(); s.place = this.enter(p, { send: t => this.#show(s, t), end: () => { this.#end(s.talk, s.c); s.line.drop(s.c); } }); this.changed(); return; }
    if (!s.place) return;
    if (m.k === 'do' && m.b && typeof m.b === 'object' && Number.isInteger(m.n)) this.act(p, m.b).then(r => this.#tell(s, { k: 're', n: m.n, ...r })).catch(() => {});
    else if (m.k === 'push') { const sub = m.sub && cleanSub(m.sub); if (m.sub && !sub) return void this.#tell(s, { k: 're', n: m.n, code: 409, o: { error: 'invalid' } }); if (sub) p.push = sub; else delete p.push; this.keep.saveNow(); this.changed(); this.#tell(s, { k: 're', n: m.n, code: 200, o: { ok: true, result: true } }).catch(() => {}); }
  }

  /* ---- messages: to the parents' phones, or to one child's ---- */
  pushView(id) { return { key: this.vapid.pub, on: !!this.d.phones.find(p => p.id === id)?.push }; }
  async #post(p, note, urgent) { const sub = p.push; if (!sub) return false; try { if (await (this.post || post)(this.vapid, sub, note, { urgent }) === 'gone') { if (p.push === sub) delete p.push; this.keep.saveNow(); this.changed(); return false; } return true; } catch (e) { console.error('push:', e.message); return false; } }
  async note({ type, title, body }, kid = '') {
    if (!this.d.on) return 0; const i = this.keep.d.prefs.lang === 'en' ? 1 : 0, l = this.d.phones.filter(p => p.push && (p.kid || '') === kid);
    return (await Promise.all(l.map(p => this.#post(p, { title: title[i], body: body?.[i] || '', tag: type }, /^(ask|answer|soon|new|guard)$/.test(type))))).filter(Boolean).length;
  }
  async try(id, en) { const p = this.d.phones.find(x => x.id === id); if (!p?.push || !await this.#post(p, { title: en ? 'Homeswitch' : 'Διακόπτης', body: en ? 'It works. This is how messages from home will look.' : 'Λειτουργεί. Έτσι θα έρχονται τα μηνύματα από το σπίτι.', tag: 'try' }, true)) throw fault('push'); return true; }

  /* ---- a new phone ---- */
  async pair({ name = '', kid = '' } = {}) {
    if (!this.can) throw fault('unsupported'); if (this.d.phones.length >= MOST) throw fault('phones'); if (!this.d.on) this.setOn(true);
    this.stopPair(); const id = fresh(6), code = newCode(), { secret, key } = await fromCode(code), me = this.pairing = { id, code, name: String(name).trim().slice(0, 30), kid, until: Date.now() + PAIR, talk: new Map() };
    me.line = this.#line(secret, me.talk, id => id === 'pair' && Date.now() < me.until ? key : null, (s, m) => this.#welcome(me, s, m), () => {});
    me.t = setTimeout(() => { if (this.pairing === me) { this.stopPair(); this.changed(); } }, PAIR); me.t.unref?.(); this.changed();
    return this.pairView;
  }
  get pairView() { const p = this.pairing; return p && !p.used ? { id: p.id, code: p.code, link: `${this.page}#p=${p.code}`, until: p.until, kid: p.kid } : null; }
  async #welcome(me, s, m) {
    if (m?.k !== 'pair' || me.used || this.pairing !== me) return; me.used = true;
    const p = { id: fresh(9), key: fresh(), name: me.name || String(m.name || '').replace(/[^\p{L}\p{N} .,'’()-]/gu, '').trim().slice(0, 30) || 'Κινητό', ...(me.kid ? { kid: me.kid } : {}), at: Date.now() };
    this.d.phones.push(p); this.keep.saveNow(); await this.#tell(s, { k: 'paired', room: await roomOf(this.d.secret), id: p.id, key: p.key, kid: !!me.kid });
    this.last = p.id; this.lastPair = { id: me.id, phoneId: p.id, at: Date.now() }; const t = setTimeout(() => { if (this.pairing === me) this.stopPair(); }, 4000); t.unref?.(); this.changed();
  }
  stopPair() { const p = this.pairing; this.pairing = null; if (!p) return true; clearTimeout(p.t); p.line.stop(); return true; }
  #out(id) { for (const [c, s] of [...this.talk]) if (s.id === id) { this.#end(this.talk, c); s.line.send(c, NO); s.line.drop(c); } }
  remove(id) { const n = this.d.phones.length; this.d.phones = this.d.phones.filter(p => p.id !== id); if (n === this.d.phones.length) throw fault('notfound'); this.keep.saveNow(); this.#out(id); this.changed(); return true; }
  rename(id, name) { const p = this.d.phones.find(x => x.id === id), n = String(name || '').trim().slice(0, 30); if (!p) throw fault('notfound'); if (!n) throw fault('invalid'); p.name = n; this.keep.saveNow(); this.changed(); return true; }
  forgetKid(pid) { for (const p of this.d.phones.filter(x => x.kid === pid)) this.remove(p.id); }
  view() {
    const live = new Set([...this.talk.values()].filter(s => s.place).map(s => s.id));
    const p = this.pairing && !this.pairing.used ? { id: this.pairing.id, until: this.pairing.until, kid: this.pairing.kid } : null;
    return { can: this.can, on: !!this.d.on, up: !!this.line?.up, pairStatus: p, paired: this.lastPair || null, phones: this.d.phones.map(p => ({ id: p.id, name: p.name, kid: p.kid || '', at: p.at, seen: p.seen || 0, live: live.has(p.id), push: !!p.push })) };
  }
}
export { cleanCode };
