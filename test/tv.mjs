import assert from 'node:assert/strict';
import { makeCert } from '../src/tv/cert.mjs';
import { num, sub, parse, secretFor } from '../src/tv/androidtv.mjs';
import { threeRounds, hello, ack, sealKey } from '../src/tv/samsung-h.mjs';

// 1. Self-signed cert generation
{
  const c = makeCert('Test Remote');
  assert.ok(c.key.includes('BEGIN PRIVATE KEY'));
  assert.ok(c.cert.includes('BEGIN CERTIFICATE'));
}

// 2. Android TV protobuf encode/decode
{
  const msg = Buffer.concat([num(1, 2), num(2, 200), sub(10, sub(1, 'atvremote'), sub(2, 'Home Remote'))]);
  const p = parse(msg);
  assert.equal(p[1], 2);
  assert.equal(p[2], 200);
  const inner = parse(p[10]);
  assert.equal(inner[1].toString(), 'atvremote');
  assert.equal(inner[2].toString(), 'Home Remote');
}

// 3. Samsung H-series 3-round AES & key sealing
{
  const out = threeRounds(Buffer.alloc(16, 0x11));
  assert.equal(out.length, 16);
  const h = hello('1234');
  assert.equal(h.key.length, 16);
  assert.ok(h.message.length > 200);
  const a = ack(Buffer.alloc(20, 0x22), 1);
  assert.ok(a.startsWith('0103'));
  const sealed = sealKey({ session: 42, token: '00112233445566778899aabbccddeeff' }, 'KEY_POWEROFF');
  assert.ok(sealed.includes('"Session_Id":42'));
}

console.log('tv tests passed');
