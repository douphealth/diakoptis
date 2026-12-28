// A self-signed certificate, made on this computer. Android TVs recognise their remote by it.
import crypto from 'node:crypto';

const len = n => n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255]);
const der = (tag, ...c) => { const b = Buffer.concat(c); return Buffer.concat([Buffer.from([tag]), len(b.length), b]); };
const seq = (...c) => der(0x30, ...c), oid = hex => der(6, Buffer.from(hex, 'hex'));
const time = y => der(0x17, Buffer.from(`${String(y % 100).padStart(2, '0')}0101000000Z`));

export function makeCert(name = 'Home Remote') {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const who = seq(der(0x31, seq(oid('550403'), der(0x0c, Buffer.from(name))))), alg = seq(oid('2a864886f70d01010b'), der(5));
  const serial = crypto.randomBytes(8); serial[0] = (serial[0] & 0x7f) | 1;
  const tbs = seq(der(0xa0, der(2, Buffer.from([2]))), der(2, serial), alg, who, seq(time(2024), time(2049)), who, publicKey.export({ type: 'spki', format: 'der' }));
  const cert = seq(tbs, alg, der(3, Buffer.from([0]), crypto.sign('sha256', tbs, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}
