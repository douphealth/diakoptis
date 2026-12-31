// A short, opt-in measurement from the computer at home. No router data, URL or
// request size comes from the client. Only the last five completed runs live in RAM.
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://speed.cloudflare.com';
const LANES = 4, SLICES = 20, MB = 1e6;
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const filler = randomBytes(2 * MB);

// One request. take(from, to, bytes) says when data really moved. The answer is the time the line itself
// took: this server often holds a reply for whole seconds, and says so in Server-Timing.
async function transfer(direction, bytes, signal, take) {
  const upload = direction === 'up', start = performance.now();
  const r = await fetch(origin + (upload ? '/__up' : '/__down?bytes=' + bytes), {
    signal, redirect: 'error', cache: 'no-store',
    headers: { 'Accept-Encoding': 'identity', 'Cache-Control': 'no-store' },
    ...(upload ? { method: 'POST', body: filler.subarray(0, bytes) } : {}),
  });
  // A captive portal, compressed response or truncated download is not a sample.
  if (r.status !== 200 || !['identity', null].includes(r.headers.get('content-encoding')) ||
      (!upload && !r.headers.get('content-type')?.startsWith('application/octet-stream'))) {
    await r.body?.cancel();
    throw new Error('response');
  }
  const answered = performance.now();
  let read = 0, last = answered;
  if (r.body) for await (const chunk of r.body) {
    read += chunk.byteLength;
    if (read > (upload ? 4096 : bytes)) throw new Error('length');
    if (!upload) { const at = performance.now(); take?.(last, at, chunk.byteLength); last = at; }
  }
  if (!upload && read !== bytes) throw new Error('incomplete');
  if (upload) take?.(start, answered, bytes);
  const held = [...(r.headers.get('server-timing') || '').matchAll(/cfSpeed\w+;dur=([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
  return answered - start - held;
}

// Bytes that moved between two moments, and whether anything was moving at all.
function moved(parts, from, to) {
  let bytes = 0, busy = false;
  for (const p of parts) {
    const shared = Math.min(p.to, to) - Math.max(p.from, from);
    if (shared < 0 || p.from >= to || p.to <= from) continue;
    busy = true;
    bytes += p.bytes * shared / Math.max(p.to - p.from, 1e-6);
  }
  return { bytes, busy };
}

// Mbps of the steady part: the slowest 30% of the time (start, one stuck request) and the fastest 10% are left out.
export function steady(parts, from, to) {
  const step = Math.max(to - from, 1) / SLICES, rates = [];
  for (let i = 0; i < SLICES; i++) {
    const s = moved(parts, from + i * step, from + (i + 1) * step);
    if (s.busy) rates.push(s.bytes * 8 / step / 1000);
  }
  if (!rates.length) return 0;
  rates.sort((a, b) => a - b);
  const kept = rates.slice(Math.floor(rates.length * .3), Math.max(Math.floor(rates.length * .3) + 1, Math.ceil(rates.length * .9)));
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

// Four requests side by side for a few seconds, so one that gets stuck does not become the result.
// At most 40 MB down and 18 MB up.
async function phase(dir, signal, tell, send, seconds) {
  const stop = new AbortController(), all = AbortSignal.any([signal, stop.signal]);
  const parts = [], begun = performance.now(), long = seconds * 1000;
  let budget = dir === 'down' ? 40 * MB : 18 * MB, open = LANES, finished = 0, closed = 0, failure;
  const take = (from, to, bytes) => { if (bytes) parts.push({ from, to: Math.max(to, from + .01), bytes }); };
  const lane = async () => {
    let size = dir === 'down' ? 8 * MB : 64000; // this server refuses downloads of 11 MB
    while (!closed && budget >= size) {
      budget -= size;
      const from = performance.now();
      await send(dir, size, all, take);
      if (dir === 'up' && performance.now() - from < 300) size = Math.min(size * 2, filler.length);
    }
    finished++;
  };
  const lanes = Array.from({ length: LANES }, () => lane().catch(e => { if (!all.aborted) failure ??= e; }).finally(() => { open--; }));
  const enough = dir === 'down' ? 2 : 1, first = () => parts.length ? parts.reduce((n, p) => Math.min(n, p.from), Infinity) : null;
  let told = 0;
  try {
    for (;;) {
      await Promise.race([wait(50, null, { signal }), Promise.all(lanes)]);
      signal.throwIfAborted();
      const now = performance.now(), from = first();
      if (!open || finished >= enough) break;
      if (now - (dir === 'down' && from !== null ? from : begun) >= long * (from === null ? 1.6 : 1)) break;
      if (from !== null && now - told >= 300) {
        told = now;
        const to = parts.reduce((n, p) => Math.max(n, p.to), 0), since = Math.max(from, to - 1500);
        if (to - since > 100) tell(moved(parts, since, to).bytes * 8 / (to - since) / 1000, Math.min(1, (now - from) / long));
      }
    }
    closed = performance.now();
    // Uploads count when they arrive, so those on the way may still finish.
    if (dir === 'up' && open) await Promise.race([Promise.all(lanes), wait(Math.min(3000, long), null, { signal })]);
    signal.throwIfAborted();
  } finally { stop.abort(); await Promise.all(lanes); }
  const from = first();
  if (from === null) throw failure || new Error('nothing');
  if (failure && !finished) throw failure; // every request broke before the time was up: the connection was lost
  return steady(parts, from, Math.max(closed, from + 1));
}

export async function measure(signal, report, send = transfer, seconds = 5) {
  const stop = new AbortController(), all = AbortSignal.any([signal, stop.signal]);
  const samples = [];
  try {
    await Promise.any(Array.from({ length: LANES }, () => send('down', 0, all))).catch(e => { throw e.errors?.[0] || e; }); // DNS, TCP and TLS
    const from = performance.now();
    while (samples.length < 7 && (!samples.length || performance.now() - from < 2500)) samples.push(await send('down', 0, all));
  } finally { stop.abort(); }
  signal.throwIfAborted();
  const result = { ping: Math.max(1, Math.round(median(samples))) };
  for (const dir of ['down', 'up']) {
    report({ stage: dir, ...result });
    result[dir] = await phase(dir, signal, (sample, part) => report({ stage: dir, ...result, sample, part }), send, seconds);
  }
  return result;
}

export class SpeedTest {
  view = { stage: 'idle', history: [] };
  constructor(changed, run = measure, timeout = 45000) {
    this.changed = changed;
    this.run = run;
    this.timeout = timeout;
  }
  start() {
    if (this.current) return false;
    const controller = this.current = new AbortController();
    const { signal } = controller;
    const history = this.view.history;
    const publish = state => {
      if (this.current !== controller) return;
      this.view = { history, ...state };
      this.changed();
    };
    publish({ stage: 'ping' });
    const timer = setTimeout(() => controller.abort('timeout'), this.timeout);
    this.done = (async () => {
      try {
        const result = await this.run(signal, publish);
        signal.throwIfAborted();
        const entry = { ...result, at: Date.now() };
        publish({ stage: 'done', ...entry, history: [entry, ...history].slice(0, 5) });
      } catch {
        const { stage, ping, down } = this.view;
        if (signal.reason === 'stop') publish({ stage: 'stopped' });
        else publish({ stage: 'error', failed: stage, ping, down });
      } finally {
        clearTimeout(timer);
        controller.abort();
        if (this.current === controller) this.current = null;
      }
    })();
    return true;
  }
  stop() {
    this.current?.abort('stop');
    return true;
  }
}
