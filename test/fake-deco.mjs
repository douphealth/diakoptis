// A make-believe TP-Link Deco: same questions, same sealing, its own private keys.
import https from 'node:https';
import crypto from 'node:crypto';
import { makeCert } from '../src/tv/cert.mjs';

export async function fakeDeco({ password = 'let-me-in', clients = [], nodes = [], noBlockList = false, port = 0 } = {}) {
  const make = bits => { const k = crypto.generateKeyPairSync('rsa', { modulusLength: bits }), j = k.publicKey.export({ format: 'jwk' }), hex = s => Buffer.from(s, 'base64url').toString('hex').toUpperCase(); return { priv: k.privateKey, bytes: bits / 8, pub: [hex(j.n), '010001'] }; };
  const open = (k, hex) => { let o = ''; for (let i = 0; i < hex.length; i += k.bytes * 2) o += crypto.privateDecrypt({ key: k.priv, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(hex.slice(i, i + k.bytes * 2), 'hex')).toString(); return o; };
  const pw = make(1024), au = make(512), hash = crypto.createHash('md5').update('admin' + password).digest('hex'), st = { clients, blocked: new Map(), log: [], logins: 0, tries: 0, seq: 343088733, stok: null, aes: null, ignoreBlock: false };
  const seal = o => { const c = crypto.createCipheriv('aes-128-cbc', st.aes.k, st.aes.i); return { data: Buffer.concat([c.update(JSON.stringify(o)), c.final()]).toString('base64') }; };
  const unseal = d => { const c = crypto.createDecipheriv('aes-128-cbc', st.aes.k, st.aes.i); return JSON.parse(Buffer.concat([c.update(Buffer.from(d, 'base64')), c.final()]).toString()); };
  const id = makeCert('deco'), srv = https.createServer({ key: id.key, cert: id.cert }, (q, s) => {
    let t = ''; q.on('data', c => t += c); q.on('end', () => {
      const u = q.url, out = (o, h) => { s.writeHead(200, { 'Content-Type': 'application/json', ...h }); s.end(JSON.stringify(o)); }, form = /form=(\w+)/.exec(u)?.[1], stok = /stok=([^/]*)/.exec(u)?.[1];
      if (form === 'keys') return out({ result: { username: '', password: pw.pub }, error_code: 0 }); if (form === 'auth') return out({ result: { key: au.pub, seq: st.seq }, error_code: 0 });
      const p = new URLSearchParams(t), sign = open(au, p.get('sign')), data = p.get('data'), f = Object.fromEntries(sign.split('&').map(x => x.split('=')));
      if (form === 'login') { st.aes = { k: f.k, i: f.i }; if (!/json/.test(q.headers['content-type'])) return out(seal({ error_code: 1, msg: 'no such callback' })); const b = unseal(data), good = open(pw, b.params.password) === password && f.h === hash && +f.s === st.seq + data.length; st.log.push('login ' + good); if (!good) { st.tries++; return out(seal({ error_code: -5002, result: { failureCount: st.tries, attemptsAllowed: 10 - st.tries } })); } st.logins++; st.stok = crypto.randomBytes(8).toString('hex'); return out(seal({ error_code: 0, result: { stok: st.stok } }), { 'Set-Cookie': 'sysauth=' + st.stok + '; path=/' }); }
      if (stok !== st.stok || !(q.headers.cookie || '').includes(st.stok) || f.h !== hash || +f.s !== st.seq + data.length) { s.writeHead(403); return s.end('no'); }
      if (st.expired) { const how = st.expired; st.expired = ''; st.stok = null; return out(how === 'plain' ? { error_code: -5002 } : seal({ error_code: -5002, result: {} })); }
      if (!/json/.test(q.headers['content-type'])) return out(seal({ error_code: 1, msg: 'no such callback' })); const b = unseal(data); st.log.push(form + ' ' + b.operation);
      if (form === 'client_list' && st.slow && !q.waited) { q.waited = true; st.lists = (st.lists || 0) + 1; return setTimeout(() => out(seal({ error_code: 0, result: { client_list: st.clients.map(c => ({ ...c, name: '', online: true })) } })), st.slow); }
      if (form === 'client_list') return out(seal({ error_code: 0, result: { client_list: st.clients.filter(c => !st.blocked.has(c.mac)).map(c => ({ ...c, name: Buffer.from(c.name).toString('base64'), online: true })) } }));
      if (form === 'device_list') return out(seal({ error_code: 0, result: { device_list: nodes } }));
      if (form === 'black_list') { if (noBlockList) return out(seal({ error_code: -1 })); if (b.operation === 'list') return out(seal({ error_code: 0, result: { client_list: st.blocked.size ? [...st.blocked.values()] : {} } }));
        if (!st.ignoreBlock) { if (b.operation === 'block') b.params.client_list.forEach(c => st.blocked.set(c.mac, c)); else if (b.operation === 'unblock') b.params.client_list.forEach(m => st.blocked.delete(m)); } return out(seal({ error_code: 0 })); }
      out(seal({ error_code: -1 }));
    });
  });
  await new Promise(r => srv.listen(port, '127.0.0.1', r)); return { ...st, nodes, state: st, port: srv.address().port, drop: () => { st.stok = null; }, close: () => { srv.close(); srv.closeAllConnections(); } };
}
export const HOUSE = [
  { mac: '60-35-73-10-20-3B', ip: '192.168.50.105', name: 'Bedroom TV', client_type: 'tv', down_speed: 1450, up_speed: 22, connection_type: ['band5'] }, { mac: '88-42-D0-10-20-C8', ip: '192.168.50.111', name: 'TV-Box', client_type: 'other', down_speed: 640, up_speed: 9, connection_type: ['band5'] },
  { mac: 'BC-CE-25-10-20-25', ip: '192.168.50.106', name: 'network device', client_type: 'game_console', down_speed: 12, up_speed: 3, connection_type: ['band2_4'] }, { mac: 'FE-10-20-30-40-A9', ip: '192.168.50.103', name: 'Galaxy-S23-Ultra', client_type: 'phone', down_speed: 88, up_speed: 14, connection_type: ['band5'] },
  { mac: '6A-10-20-30-40-0D', ip: '192.168.50.109', name: '', client_type: 'other', down_speed: 0, up_speed: 0, connection_type: ['band5'] }, { mac: '02-11-22-33-44-55', ip: '192.168.50.107', name: 'STELLA', client_type: 'pc', down_speed: 230, up_speed: 40, connection_type: ['band5'] } ];
