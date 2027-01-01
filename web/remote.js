// The wire of the installed app: from anywhere, through the relay, sealed from end to end. Same shape as Link, so the screen does not notice.
import { canSqueeze, fromCode, greet, roomOf } from './seal.js';
const KEY = 'diakoptis.home', relay = () => document.querySelector('meta[name=relay]')?.content || '';
export const saved = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o?.room && o.key ? o : null; } catch { return null; } };
export const forgetHome = () => { try { localStorage.removeItem(KEY); } catch {} };

// One sealed line. `onState`: 'line' (no relay), 'home' (the home is not there), 'key' (not known there), 'on'.
function open(room, id, key, { onState, onMessage }) {
  let ws, seal = null, talk = null, over = false, beat; const heard = { at: Date.now() };
  const end = why => { if (over) return; over = true; clearInterval(beat); seal = null; try { ws.close(); } catch {} onState(why); };
  try { ws = new WebSocket(`${relay()}/v1/phone/${room}`, ['diakoptis']); } catch { queueMicrotask(() => end('line')); return { end, send: async () => { throw { error: 'program' }; } }; }
  ws.binaryType = 'arraybuffer';
  beat = setInterval(() => { if (Date.now() - heard.at > 45000) return end('line'); try { if (ws.readyState === 1) ws.send('ping'); } catch {} }, 15000);
  const hello = async () => { seal = null; const me = talk = await greet(id, key); if (talk === me && ws.readyState === 1) ws.send(me.hello); };
  let q = Promise.resolve();
  ws.onmessage = e => { heard.at = Date.now(); if (e.data === 'pong') return;
    if (typeof e.data === 'string') { let o; try { o = JSON.parse(e.data); } catch { return; } if (o.home === true) hello().catch(() => end('line')); else if (o.home === false) { seal = null; talk = null; onState('home'); } return; }
    const b = new Uint8Array(e.data);
    q = q.then(async () => { if (over) return; if (b[0] === 2) return end('key'); if (b[0] === 0 && talk) { const t = talk; talk = null; seal = await t.finish(b); onState('on'); return; } if (b[0] === 1 && seal) onMessage(await seal.open(b)); }).catch(() => end('line')); };
  ws.onclose = () => end('line'); ws.onerror = () => end('line');
  return { end, send: async o => { const s = seal; if (!s) throw { error: 'program' }; const b = await s.lock(o); if (seal !== s || ws.readyState !== 1) throw { error: 'program' }; ws.send(b); } };
}

export class Remote {
  constructor(onView, onDown) {
    Object.assign(this, { onView, onDown, home: saved(), wait: 800, n: 0, ask: new Map() }); this.#open();
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.sleep = setTimeout(() => this.#stop(), 45000); else { clearTimeout(this.sleep); if (!this.up) { this.wait = 800; this.#again(0); } } });
    addEventListener('online', () => { if (!this.up) this.#again(0); });
  }
  #stop() { const l = this.line; this.line = null; this.up = false; l?.end('off'); this.#drop(); }
  #drop() { for (const [, a] of this.ask) { clearTimeout(a.t); a.no({ error: 'program' }); } this.ask.clear(); }
  #again(ms) { clearTimeout(this.t); this.t = setTimeout(() => this.#open(), ms); }
  #open() {
    if (this.up || document.hidden && this.line) return; const old = this.line; this.line = null; old?.end('off'); const { room, id, key } = this.home;
    const line = this.line = open(room, id, key, {
      onState: s => { if (this.line !== line) return;
        if (s === 'on') { this.up = true; this.wait = 800; clearTimeout(this.late); line.send({ k: 'hi', z: canSqueeze() }).catch(() => {}); return; }
        this.up = false; this.#drop(); if (s === 'home') return this.onDown('home'); this.line = null; if (s === 'key') return this.onDown('key'); if (document.hidden) return;
        this.#again(this.wait); this.wait = Math.min(15000, this.wait * 1.8); if (this.wait > 1500) this.onDown('away'); },
      onMessage: m => { if (this.line !== line) return; if (m.k === 'view') this.onView(m.v); else if (m.k === 're') { const a = this.ask.get(m.n); if (!a) return; this.ask.delete(m.n); clearTimeout(a.t); m.code === 200 ? a.ok(m.o.result) : a.no(m.o); } },
    });
  }
  #send(o) { const n = ++this.n; return new Promise((ok, no) => { const t = setTimeout(() => { this.ask.delete(n); no({ error: 'program' }); }, 60000); this.ask.set(n, { ok, no, t }); if (!this.line) { this.ask.delete(n); clearTimeout(t); return no({ error: 'program' }); } this.line.send({ ...o, n }).catch(e => { this.ask.delete(n); clearTimeout(t); no(e); }); }); }
  act(act, body = {}) { return this.#send({ k: 'do', b: { ...body, act } }); }
  push(sub) { return this.#send({ k: 'push', sub }); }
}

// The code becomes this phone's own key. It works once.
export async function join(code, name) {
  const { secret, key } = await fromCode(code), room = await roomOf(secret);
  return new Promise((ok, no) => {
    let line, done = false; const fin = (f, v) => { if (done) return; done = true; clearTimeout(t); f(v); line?.end('off'); }, t = setTimeout(() => fin(no, { error: 'late' }), 15000);
    line = open(room, 'pair', key, { onState: s => { if (s === 'on') line.send({ k: 'pair', name }).catch(() => {}); else if (s === 'line') fin(no, { error: navigator.onLine === false ? 'offline' : 'relay' }); else if (s === 'home' || s === 'key') fin(no, { error: 'code' }); },
      onMessage: m => { if (m.k !== 'paired') return; const o = { room: m.room, id: m.id, key: m.key, kid: !!m.kid }; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { return fin(no, { error: 'store' }); } navigator.storage?.persist?.().catch(() => {}); fin(ok, o); } });
  });
}
