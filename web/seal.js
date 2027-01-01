// The lock between a phone and the home. Both sides use this same file. The relay in the middle carries the bytes and cannot read them:
// each phone shares one secret key with the home, every connection adds two fresh keys on top, and every message is sealed with AES-GCM.
const S = globalThis.crypto.subtle, te = new TextEncoder(), td = new TextDecoder(), CURVE = { name: 'ECDH', namedCurve: 'P-256' };
export const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const fresh = (n = 32) => b64(globalThis.crypto.getRandomValues(new Uint8Array(n)));
const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const hash = async s => new Uint8Array(await S.digest('SHA-256', typeof s === 'string' ? te.encode(s) : s));

// The room on the relay comes from the home's secret, so only who knows the secret can answer as the home.
export const roomOf = async secret => b64(await hash('diakoptis room ' + secret)).slice(0, 32);

// A code to type: no letters that look alike, twelve of them, good for ten minutes and for one phone.
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', LONG = 12;
export const newCode = () => [...globalThis.crypto.getRandomValues(new Uint8Array(LONG))].map(x => ABC[x & 31]).join('');
export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return c.length === LONG && [...c].every(x => ABC.includes(x)) ? c : ''; };
export const showCode = c => String(c).replace(/(.{4})(?=.)/g, '$1-');
export const fromCode = async code => ({ secret: b64(await hash('diakoptis pair room ' + code)), key: b64(await hash('diakoptis pair key ' + code)) });

const pack = async (o, squeeze) => {
  const b = te.encode(JSON.stringify(o)); if (!squeeze || b.length < 700) return join(new Uint8Array([0]), b);
  return join(new Uint8Array([1]), new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()));
};
const unpack = async (b, open) => {
  if (b[0] === 0) return JSON.parse(td.decode(b.subarray(1)));
  if (!open) throw new Error('squeezed'); // the home never opens something squeezed from outside
  return JSON.parse(await new Response(new Blob([b.subarray(1)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
};
export const canSqueeze = () => { try { return !!new DecompressionStream('deflate-raw'); } catch { return false; } };

// Messages leave and arrive in order, and each has its own number. One that is missing, repeated or changed does not open, and the line starts again.
class Seal {
  constructor(out, into, home) { Object.assign(this, { out, into, home, n: 0, m: 0, squeeze: false, w: Promise.resolve(), r: Promise.resolve() }); }
  static iv(n) { const v = new DataView(new ArrayBuffer(12)); v.setBigUint64(4, BigInt(n)); return new Uint8Array(v.buffer); }
  lock(o) { const p = this.w.then(async () => { const b = await pack(o, this.squeeze); return join(new Uint8Array([1]), new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: Seal.iv(this.n++) }, this.out, b))); }); this.w = p.catch(() => {}); return p; }
  open(b) { const p = this.r.then(async () => unpack(new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: Seal.iv(this.m++) }, this.into, b.subarray(1))), !this.home)); this.r = p.catch(() => {}); return p; }
}
async function keys(mine, theirs, key, hello, reply, home) {
  const pub = await S.importKey('raw', unb64(theirs), CURVE, false, []), both = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: pub }, mine, 256)), psk = unb64(key);
  if (psk.length !== 32) throw new Error('key');
  const base = await S.importKey('raw', join(both, psk), 'HKDF', false, ['deriveKey']), salt = await hash(join(hello, reply));
  const one = (way, use) => S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('diakoptis 1 ' + way) }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
  const up = await one('to home', home ? 'decrypt' : 'encrypt'), down = await one('to phone', home ? 'encrypt' : 'decrypt');
  return new Seal(home ? down : up, home ? up : down, home);
}
const pair = async () => { const k = await S.generateKey(CURVE, false, ['deriveBits']); return { priv: k.privateKey, pub: b64(await S.exportKey('raw', k.publicKey)) }; };
const say = o => join(new Uint8Array([0]), te.encode(JSON.stringify(o))), hear = b => { if (b[0] !== 0 || b.length > 1000) throw new Error('hello'); const o = JSON.parse(td.decode(b.subarray(1))); if (o?.v !== 1 || typeof o.e !== 'string') throw new Error('hello'); return o; };

// The phone speaks first and says who it is. The home looks for that phone's key and answers.
export async function greet(id, key) { const k = await pair(), hello = say({ v: 1, id, e: k.pub }); return { hello, finish: async reply => keys(k.priv, hear(reply).e, key, hello, reply, false) }; }
export async function answer(hello, keyOf) {
  const h = hear(hello), key = typeof h.id === 'string' && keyOf(h.id); if (!key) return null;
  const k = await pair(), reply = say({ v: 1, e: k.pub }); return { id: h.id, reply, seal: await keys(k.priv, h.e, key, hello, reply, true) };
}
export const NO = new Uint8Array([2]); // "I do not know this phone"
