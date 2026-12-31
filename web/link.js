// The wire between the screen and the small program at home.
export function takeKey(KEY = 'diakoptis.key') { const k = location.hash.slice(1); if (/^[\w-]{16,64}$/.test(k)) { try { localStorage.setItem(KEY, k); } catch {} history.replaceState(null, '', location.pathname + location.search); return k; } try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }

export class Link {
  constructor(onView, onDown, keyName) { this.key = takeKey(keyName); this.onView = onView; this.onDown = onDown; this.wait = 800; this.#open(); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sleep = setTimeout(() => this.stop?.abort(), 60000); } else { clearTimeout(this.sleep); if (!this.up) { clearTimeout(this.t); this.#open(); } } }); }
  get #head() { return { 'X-Home': '1', ...(this.key ? { 'X-Key': this.key } : {}) }; }
  async #open() {
    if (this.opening) return; this.opening = true; const c = this.stop = new AbortController(); let why = 'away';
    try {
      const r = await fetch('api/live', { headers: this.#head, signal: c.signal }); if (r.status === 401) { why = 'key'; throw 0; } if (!r.ok) throw 0; this.up = true; this.wait = 800; const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let b = '', last = Date.now(); const dead = setInterval(() => { if (Date.now() - last > 40000) c.abort(); }, 5000);
      try { for (;;) { const { done, value } = await rd.read(); if (done) break; last = Date.now(); b += value; let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = b.slice(0, i); b = b.slice(i + 2); if (m.startsWith('data: ')) this.onView(JSON.parse(m.slice(6))); } } } finally { clearInterval(dead); }
    } catch {}
    this.up = false; this.opening = false; if (why === 'key') { this.onDown('key'); return; } if (document.hidden) return; this.t = setTimeout(() => this.#open(), this.wait); this.wait = Math.min(15000, this.wait * 1.8); if (this.wait > 1500) this.onDown('away');
  }
  async act(act, body = {}) { let r; try { r = await fetch('api/do', { method: 'POST', headers: { ...this.#head, 'Content-Type': 'application/json' }, body: JSON.stringify({ act, ...body }) }); } catch { throw { error: 'program' }; } const j = await r.json().catch(() => ({ error: 'failed' })); if (!r.ok) throw j; return j.result; }
}
