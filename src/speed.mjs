// A short, opt-in measurement from the computer at home. No router data, URL or
// request size comes from the client. Only the last five completed runs live in RAM.
import { randomBytes } from 'node:crypto';

const origin = 'https://speed.cloudflare.com';
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function transfer(direction, bytes, signal) {
  const upload = direction === 'up';
  const options = {
    signal, redirect: 'error', cache: 'no-store',
    headers: { 'Accept-Encoding': 'identity', 'Cache-Control': 'no-store' },
    ...(upload ? { method: 'POST', body: randomBytes(bytes) } : {}),
  };
  const path = upload ? '/__up' : '/__down?bytes=' + bytes;
  const r = await fetch(origin + path, options);
  // A captive portal, compressed response or truncated download is not a sample.
  if (r.status !== 200 || !['identity', null].includes(r.headers.get('content-encoding')) ||
      (!upload && !r.headers.get('content-type')?.startsWith('application/octet-stream'))) {
    await r.body?.cancel();
    throw new Error('response');
  }
  let read = 0;
  if (r.body) for await (const chunk of r.body) {
    read += chunk.byteLength;
    if (read > (upload ? 4096 : bytes)) throw new Error('length');
  }
  if (!upload && read !== bytes) throw new Error('incomplete');
}

// Wall-clock goodput including HTTP overhead. A small first sample sizes two
// concurrent streams for each round. At most 44.25 MB down + 18.125 MB up.
export async function measure(signal, report, send = transfer, now = () => performance.now()) {
  const batch = async (direction, bytes, count) => {
    signal.throwIfAborted();
    const start = now();
    await Promise.all(Array.from({ length: count }, () => send(direction, bytes, signal)));
    signal.throwIfAborted();
    return Math.max(0.1, now() - start);
  };
  await batch('down', 0, 2); // DNS, TCP and TLS warm-up
  const samples = [];
  for (let i = 0; i < 5; i++) samples.push(await batch('down', 0, 1));
  const result = { ping: Math.max(1, Math.round(median(samples))) };
  for (const dir of ['down', 'up']) {
    report({ stage: dir, ...result });
    const first = dir === 'down' ? 250000 : 125000;
    const cap = dir === 'down' ? 11000000 : 4500000;
    let rate = first / (await batch(dir, first, 1));
    let bytes = 0, ms = 0;
    for (let i = 0; i < 2; i++) {
      const size = Math.min(cap, Math.max(16000, Math.round(rate * 500)));
      const elapsed = await batch(dir, size, 2);
      rate = size * 2 / elapsed;
      bytes += size * 2;
      ms += elapsed;
      report({ stage: dir, ...result, sample: rate * 8 / 1000 });
    }
    result[dir] = bytes * 8 / ms / 1000;
  }
  return result;
}

export class SpeedTest {
  view = { stage: 'idle', history: [] };
  constructor(changed, run = measure, timeout = 35000) {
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
