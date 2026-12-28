// Televisions: published test values for the 2014 Samsung pairing, and a make-believe Android TV that behaves like a real one.
import tls from 'node:tls';
import crypto from 'node:crypto';
import http from 'node:http';
import { hello, answer, ack, sealKey, threeRounds, SamsungPairing } from '../src/tv/samsung-h.mjs';
import { makeCert } from '../src/tv/cert.mjs';
import { Pairing, AndroidTv, parse, num, sub, vint, secretFor, KEYS } from '../src/tv/androidtv.mjs';

let bad = 0; const is = (n, a, b = true) => { const ok = a === b; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `\n     got  ${String(a).slice(0, 200)}\n     want ${String(b).slice(0, 200)}`)); };

/* ---- Samsung 2014 ---- */
const samples = process.env.SAMSUNG ? JSON.parse(await (await import('node:fs/promises')).readFile(process.env.SAMSUNG, 'utf8')) : null;
{
  // With all ten rounds the small cipher must equal the platform's AES; checked through its first rounds by a known vector below.
  const h = hello('0997');
  is('Samsung hello, published value', h.message, '010200000000000000008A000000063635343332317CAF9CBDC06B666D23EBCA615E0666FEB2B807091BF507404DDD18329CD64A91E513DC704298CCE49C4C5656C42141A696354A7145127BCD94CDD2B0D632D87E332437F86EBE5A50A1512F3F54C71B791A88ECBAF562FBABE2731F27D851A764CA114DBE2C2C965DF151CFC7401920FAA04636B356B97DBE1DA3A090004F81830000000000');
  if (samples) {
    const a = answer(samples.clientHello, h); is('Samsung token, published value', a?.token, '545a596ab96b289c60896255e8690288');
    is('Samsung server ack, published value', ack(a.sk, 1), '01030000000000000000145F38EAFF0F6A6FF062CA652CD6CBAD9AF1EC62470000000000');
    is('Samsung TV ack is recognised', samples.clientAck.toUpperCase(), ack(a.sk, 2)); is('Samsung wrong code is refused', answer(samples.clientHello, hello('1234')), null);
    // The whole conversation against a small copy of the TV's pairing service.
    const seen = []; const srv = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { seen.push(q.method + ' ' + q.url.split('&')[0]);
      if (q.url === '/ws/apps/CloudPINPage') return s.end(q.method === 'GET' ? '<service><state>stopped</state></service>' : 'http:///run'); if (/step=1/.test(q.url)) return s.end(samples.raw1); if (/step=2/.test(q.url)) return s.end(samples.raw2); s.end('{"auth_data":""}'); }); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r)); const p = await SamsungPairing.start('127.0.0.1', { device: 'x' }, { port: srv.address().port });
    const c = await p.finish('0997'); is('Samsung whole pairing', c.token + ' ' + c.session, '545a596ab96b289c60896255e8690288 1'); is('Samsung asked the TV to show the code', seen.includes('POST /ws/apps/CloudPINPage'));
    let err; try { await p.finish('1111'); } catch (e) { err = e.code; } is('Samsung whole pairing, wrong code', err, 'code'); await new Promise(r => setTimeout(r, 100)); srv.close(); srv.closeAllConnections();
    is('Samsung sealed key, published value', sealKey({ token: samples.token, session: samples.session }, 'KEY_POWER').startsWith('5::/com.samsung.companion:{"name":"callCommon","args":[{"Session_Id":1,"body":"[36,178,255,123,141,203,175,38,44,80,238,135,196,244,171,173,168,203,242,52,81,131,19,209,43,150,125,3,229,60,22,185,94,51,71,133,63,60,116,56,119,181'));
  } else console.log('skip  Samsung answer values (set SAMSUNG=<file>)');
  is('three-round cipher gives 16 bytes', threeRounds(Buffer.alloc(16)).length, 16);
}

/* ---- Android TV ---- */
const tv = makeCert('A television'), me = makeCert(), other = makeCert(); let on = true, code = null, paired = null; const keys = [];
is('own certificate reads back', new crypto.X509Certificate(me.cert).verify(new crypto.X509Certificate(me.cert).publicKey));
const frames = (s, f) => { let b = Buffer.alloc(0); s.on('data', d => { b = Buffer.concat([b, d]); while (b.length) { let l = 0, i = 0, m = 1; do { l += (b[i] & 127) * m; m *= 128; } while (b[i++] & 128); if (b.length < i + l) return; const x = b.subarray(i, i + l); b = b.subarray(i + l); f(parse(x)); } }); s.on('error', () => {}); };
const put = (s, ...p) => { const b = Buffer.concat(p); s.write(Buffer.concat([vint(b.length), b])); };
const pairSrv = tls.createServer({ key: tv.key, cert: tv.cert, requestCert: true, rejectUnauthorized: false }, s => frames(s, m => {
  const ok = (f, ...p) => put(s, num(1, 2), num(2, 200), sub(f, ...p));
  if (m[10]) ok(11, sub(1, 'TV')); else if (m[20]) ok(20, sub(2, num(1, 3), num(2, 6)), num(3, 2)); else if (m[30]) {
    const pem = s.getPeerCertificate(true).raw, tail = crypto.randomBytes(2).toString('hex'), first = secretFor(pem, new crypto.X509Certificate(tv.cert).raw, '00' + tail)[0]; code = first.toString(16).padStart(2, '0') + tail; s.want = secretFor(pem, new crypto.X509Certificate(tv.cert).raw, code); s.pem = pem; ok(31);
  } else if (m[40]) { if (parse(m[40])[1].equals(s.want)) { paired = s.pem; ok(41, sub(1, s.want)); } else put(s, num(1, 2), num(2, 402)); }
}));
const live = new Set();
const remSrv = tls.createServer({ key: tv.key, cert: tv.cert, requestCert: true, rejectUnauthorized: false }, s => {
  if (!paired || !s.getPeerCertificate(true).raw?.equals(paired)) return s.destroy(); live.add(s); s.on('close', () => live.delete(s));
  put(s, sub(1, num(1, 611), sub(2, sub(1, 'MiTV-TEST'), sub(2, 'Xiaomi'))));
  frames(s, m => { if (m[1]) put(s, sub(2, num(1, 611))); else if (m[2]) { put(s, sub(40, num(1, on ? 1 : 0))); put(s, sub(50, num(6, 100), num(7, 14))); put(s, sub(8, num(1, 77))); } else if (m[9]) keys.push('pong' + parse(m[9])[1]); else if (m[10]) { const k = parse(m[10])[1]; keys.push(k); if (k === KEYS.power) { on = !on; setTimeout(() => put(s, sub(40, ...(on ? [num(1, 1)] : []))), 150); } } });
});
await new Promise(r => pairSrv.listen(0, '127.0.0.1', r)); await new Promise(r => remSrv.listen(0, '127.0.0.1', r)); const pp = pairSrv.address().port, rp = remSrv.address().port;

const p1 = await Pairing.start('127.0.0.1', me, { port: pp }); is('Android TV shows a six-letter code', /^[0-9a-f]{6}$/.test(code)); let e1; const wrong = (parseInt(code.slice(0, 2), 16) ^ 1).toString(16).padStart(2, '0') + code.slice(2);
try { await p1.finish(wrong); } catch (e) { e1 = e.code; } is('Android TV wrong code is refused', e1, 'code'); is('Android TV right code is accepted after a wrong one', await p1.finish(code.toUpperCase()));
const a = new AndroidTv('127.0.0.1', me, { port: rp }); const until = async f => { for (let i = 0; i < 60 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
is('Android TV connects', await until(() => a.linked && a.on === true)); is('Android TV says what it is', a.info?.model, 'MiTV-TEST'); is('Android TV volume', await until(() => a.volume?.level === 14)); is('Android TV answers the heartbeat', await until(() => keys.includes('pong77')));
is('Android TV switches off', await a.power(false) && on === false); is('Asking for off again presses nothing', await a.power(false) && keys.filter(k => k === KEYS.power).length === 1); is('Android TV switches on', await a.power(true) && on === true);
live.forEach(s => s.destroy()); is('Notices a lost connection', await until(() => !a.linked)); a.retry(); is('Connects again by itself', await until(() => a.linked)); a.stop();
const b = new AndroidTv('127.0.0.1', other, { port: rp }); await new Promise(r => setTimeout(r, 500)); is('A stranger is not connected', b.linked, false); b.stop();
pairSrv.close(); remSrv.close(); console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
