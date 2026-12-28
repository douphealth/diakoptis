// Samsung televisions of 2014 and 2015 (H and J series): four-digit code on the TV, then sealed remote-control keys.
// The numbers below are fixed parts of that TV generation's pairing, the same in every Samsung remote app.
import http from 'node:http';
import crypto from 'node:crypto';
import { TvError } from './androidtv.mjs';

const PUB = '2cb12bb2cbf7cec713c0fff7b59ae68a96784ae517f41d259a45d20556177c0ffe951ca60ec03a990c9412619d1bee30adc7773088c5721664cffcedacf6d251cb4b76e2fd7aef09b3ae9f9496ac8d94ed2b262eee37291c8b237e880cc7c021fb1be0881f3d0bffa4234d3b8e6a61530c00473ce169c025f47fcc001d9b8051';
const PRIV = '2fd6334713816fae018cdee4656c5033a8d6b00e8eaea07b3624999242e96247112dcd019c4191f4643c3ce1605002b2e506e7f1d1ef8d9b8044e46d37c0d5263216a87cd783aa185490436c4a0cb2c524e15bc1bfeae703bcbc4b74a0540202e8d79cadaae85c6f9c218bc1107d1f5b4b9bd87160e782f4e436eeb17485ab4d';
const PRIME = 'b361eb0ab01c3439f2c16ffda7b05e3e320701ebee3e249123c3586765fd5bf6c1dfa88bb6bb5da3fde74737cd88b6a26c5ca31d81d18e3515533d08df619317063224cf0943a2f29a5fe60c1c31ddf28334ed76a6478a1122fb24c4a94c8711617ddfe90cf02e643cd82d4748d6d4a7ca2f47d88563aa2baf6482e124acd7dd';
const WB = Buffer.from('abbb120c09e7114243d1fa0102163b27', 'hex'), TRANS = Buffer.from('6c9474469ddf7578f3e5ad8a4c703d99', 'hex');
const USER = '654321', APP = '12345';
const sha = (...b) => { const h = crypto.createHash('sha1'); b.forEach(x => h.update(x)); return h.digest(); };
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const aes = (mode, enc, key, data, pad = false) => { const c = (enc ? crypto.createCipheriv : crypto.createDecipheriv)(mode, key, mode.endsWith('ecb') ? null : Buffer.alloc(16)); c.setAutoPadding(pad); return Buffer.concat([c.update(data), c.final()]); };
const minimal = n => { let h = n.toString(16); if (h.length % 2) h = '0' + h; return Buffer.from(h, 'hex'); };
const modpow = (b, e, m) => { let r = 1n; b %= m; while (e) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };

/* The TV derives its session key with AES cut down to three rounds; the platform has no such thing, so here it is. */
const S = (() => { const s = new Uint8Array(256); let p = 1, q = 1; const rot = (x, n) => ((x << n) | (x >> (8 - n))) & 255;
  do { p = (p ^ (p << 1) ^ (p & 128 ? 0x11b : 0)) & 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; s[p] = q ^ rot(q, 1) ^ rot(q, 2) ^ rot(q, 3) ^ rot(q, 4) ^ 0x63; } while (p !== 1); s[0] = 0x63; return s; })();
const x2 = v => ((v << 1) ^ (v & 128 ? 0x1b : 0)) & 255;
export function threeRounds(block, key = TRANS) {
  const w = [...key]; for (let i = 16, rc = 1; i < 64; i += 4) { let t = w.slice(i - 4, i); if (i % 16 === 0) { t = [S[t[1]] ^ rc, S[t[2]], S[t[3]], S[t[0]]]; rc = x2(rc); } for (let k = 0; k < 4; k++) w.push(w[i - 16 + k] ^ t[k]); }
  let s = [...block].map((v, i) => v ^ w[i]);
  for (let r = 1; r <= 3; r++) {
    const t = s.map((_, i) => S[s[(i + 4 * (i % 4)) % 16]]);
    if (r < 3) for (let c = 0; c < 16; c += 4) { const [a, b, d, e] = t.slice(c, c + 4), all = a ^ b ^ d ^ e; t[c] = a ^ all ^ x2(a ^ b); t[c + 1] = b ^ all ^ x2(b ^ d); t[c + 2] = d ^ all ^ x2(d ^ e); t[c + 3] = e ^ all ^ x2(e ^ a); }
    s = t.map((v, i) => v ^ w[16 * r + i]);
  }
  return Buffer.from(s);
}

export function hello(pin) {
  const key = sha(pin).subarray(0, 16), sealed = aes('aes-128-ecb', true, WB, aes('aes-128-cbc', true, key, Buffer.from(PUB, 'hex')));
  const body = Buffer.concat([u32(USER.length), Buffer.from(USER), sealed]);
  return { key, hash: sha(body), message: Buffer.concat([Buffer.from([1, 2, 0, 0, 0, 0, 0]), u32(USER.length + 132), body, Buffer.alloc(5)]).toString('hex').toUpperCase() };
}
export function answer(clientHex, h) {
  const d = Buffer.from(clientHex, 'hex'), n = d.readUInt32BE(11), id = d.subarray(15, 15 + n), g = d.subarray(15 + n, 143 + n);
  const gx = aes('aes-128-cbc', false, h.key, aes('aes-128-ecb', false, WB, g)), secret = minimal(modpow(BigInt('0x' + gx.toString('hex')), BigInt('0x' + PRIV), BigInt('0x' + PRIME)));
  if (!d.subarray(143 + n, 163 + n).equals(sha(id, secret))) return null;
  const sk = sha(id, USER, gx, Buffer.from(PUB, 'hex'), secret);
  return { sk, token: threeRounds(sha(sk, Buffer.from([0])).subarray(0, 16)).toString('hex') };
}
export const ack = (sk, n) => '010' + (n + 2) + '000000000000000014' + sha(sk, Buffer.from([n])).toString('hex').toUpperCase() + '0000000000';

const ask = (host, port, method, path, body) => new Promise((ok, no) => {
  const q = http.request({ host, port, method, path, timeout: 6000, headers: { 'Content-Type': 'text/plain', 'Content-Length': body ? Buffer.byteLength(body) : 0 } }, s => { let t = ''; s.on('data', c => t += c); s.on('end', () => ok({ status: s.statusCode, text: t })); });
  q.on('timeout', () => q.destroy(new TvError('away', 'no answer'))); q.on('error', e => no(e instanceof TvError ? e : new TvError('away', e.code))); q.end(body);
});

export class SamsungPairing {
  static async start(host, id, { port = 8080 } = {}) {
    const p = new SamsungPairing(); Object.assign(p, { host, port, device: id.device });
    const now = await ask(host, port, 'GET', '/ws/apps/CloudPINPage'); if (/state>\s*stopped/i.test(now.text)) await ask(host, port, 'POST', '/ws/apps/CloudPINPage', 'pin4');
    return p;
  }
  #step(n, body, more = '') { return ask(this.host, this.port, body ? 'POST' : 'GET', `/ws/pairing?step=${n}&app_id=${APP}&device_id=${this.device}${more}`, body); }
  async finish(code) {
    const pin = String(code).replace(/\D/g, ''); if (pin.length !== 4) throw new TvError('code', 'four digits');
    await this.#step(0, null, '&type=1'); const h = hello(pin);
    const one = (await this.#step(1, `{"auth_Data":{"auth_type":"SPC","GeneratorServerHello":"${h.message}"}}`)).text;
    const m = /GeneratorClientHello[^0-9a-f]*([0-9a-f]{100,})/i.exec(one.replace(/\\/g, '')); if (!m) throw new TvError('code', 'the TV did not accept the code');
    const a = answer(m[1], h); if (!a) throw new TvError('code', 'wrong code');
    const two = (await this.#step(2, `{"auth_Data":{"auth_type":"SPC","request_id":"0","ServerAckMsg":"${ack(a.sk, 1)}"}}`)).text.replace(/\\/g, '');
    const k = /ClientAckMsg[^0-9a-f]*([0-9a-f]{40,})/i.exec(two), s = /session_id\D*(\d+)/i.exec(two); if (!k || !s) throw new TvError('expired', 'the code expired');
    if (k[1].toUpperCase() !== ack(a.sk, 2)) throw new TvError('code', 'the TV answered something else');
    ask(this.host, this.port, 'DELETE', '/ws/apps/CloudPINPage/run').catch(() => {});
    return { token: a.token, session: s[1] };
  }
  close() { ask(this.host, this.port, 'DELETE', '/ws/apps/CloudPINPage/run').catch(() => {}); }
}

export function sealKey(cred, key) {
  const text = JSON.stringify({ method: 'POST', body: { plugin: 'RemoteControl', param1: 'uuid:12345', param2: 'Click', param3: key, param4: false, api: 'SendRemoteKey', version: '1.000' } }).replace(/":/g, '": ').replace(/,"/g, ', "');
  return `5::/com.samsung.companion:{"name":"callCommon","args":[{"Session_Id":${cred.session},"body":"[${[...aes('aes-128-ecb', true, Buffer.from(cred.token, 'hex'), Buffer.from(text), true)].join(',')}]"}]}`;
}

// Opens the TV's socket, presses the keys, closes it again.
export async function press(host, cred, keys, { port = 8000 } = {}) {
  const r = await ask(host, port, 'GET', '/socket.io/1/?t=' + Date.now()), sid = r.text.split(':')[0]; if (!sid || r.status !== 200) throw new TvError('away', 'no socket');
  await new Promise((ok, no) => {
    const ws = new WebSocket(`ws://${host}:${port}/socket.io/1/websocket/${sid}`), t = setTimeout(() => { ws.close(); no(new TvError('away', 'socket silent')); }, 9000);
    ws.onerror = () => { clearTimeout(t); no(new TvError('away', 'socket')); };
    ws.onopen = async () => { ws.send('1::/com.samsung.companion'); await new Promise(z => setTimeout(z, 600)); for (const k of keys) { ws.send(sealKey(cred, k)); await new Promise(z => setTimeout(z, 700)); } clearTimeout(t); ws.close(); ok(); };
  });
}
export const reachable = (host, port = 8001) => ask(host, port, 'GET', '/api/v2/').then(r => { try { return JSON.parse(r.text).device || true; } catch { return true; } }, () => false);
