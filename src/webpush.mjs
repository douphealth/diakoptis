// A message to the phone's own notification service (Google, Apple, Mozilla, Microsoft), sealed so that only the phone can read it. RFC 8291 and RFC 8292.
import crypto from 'node:crypto';
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;
const u = b => Buffer.from(b).toString('base64url'), hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const grow = (salt, ikm, info, n) => hmac(hmac(salt, ikm), Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, n);

export function newVapid() { const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }), j = publicKey.export({ format: 'jwk' }); return { pub: u(Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')])), key: privateKey.export({ format: 'jwk' }) }; }
// Only what a browser really gives, and only to the services browsers really use: the home never posts to an address of someone's choice.
export function cleanSub(s) {
  try {
    const url = new URL(s.endpoint), p = Buffer.from(String(s.keys.p256dh), 'base64url'), a = Buffer.from(String(s.keys.auth), 'base64url');
    if (url.protocol !== 'https:' || url.port || url.username || !HOSTS.test(url.hostname) || s.endpoint.length > 1000 || p.length !== 65 || p[0] !== 4 || a.length !== 16) return null;
    return { endpoint: url.href, keys: { p256dh: u(p), auth: u(a) } };
  } catch { return null; }
}
export function seal(sub, text, { salt = crypto.randomBytes(16), own = null } = {}) {
  if (!own) { own = crypto.createECDH('prime256v1'); own.generateKeys(); }
  const pub = own.getPublicKey(), theirs = Buffer.from(sub.keys.p256dh, 'base64url'), ikm = grow(Buffer.from(sub.keys.auth, 'base64url'), own.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, pub]), 32);
  const key = grow(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), iv = grow(salt, ikm, 'Content-Encoding: nonce\0', 12), c = crypto.createCipheriv('aes-128-gcm', key, iv), head = Buffer.alloc(21);
  salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = pub.length;
  return Buffer.concat([head, pub, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
export function pass(vapid, endpoint, now = Date.now()) {
  const h = u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), b = u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: 'https://diakoptis.pages.dev' }));
  return `vapid t=${h}.${b}.${u(crypto.sign('sha256', Buffer.from(`${h}.${b}`), { key: crypto.createPrivateKey({ key: vapid.key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}, k=${vapid.pub}`;
}
// Says 'gone' when the phone does not want them any more.
export async function post(vapid, sub, note, { send = globalThis.fetch, urgent = false } = {}) {
  const r = await send(sub.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000), body: seal(sub, JSON.stringify(note)), headers: { Authorization: pass(vapid, sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: urgent ? 'high' : 'normal' } });
  if (r.status === 404 || r.status === 410) return 'gone'; if (!r.ok) throw Object.assign(new Error('push ' + r.status), { code: 'push' }); return 'sent';
}
