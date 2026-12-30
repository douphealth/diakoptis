import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { Speedport, seal, readHosts, readRules, normalizeBand } from '../src/router/speedport.mjs';

const md5 = s => crypto.createHash('md5').update(s).digest('hex');
function unseal(b64, word) {
  const [ct, iv] = Buffer.from(b64, 'base64').toString('utf8').split('::');
  const d = crypto.createDecipheriv('aes-256-cbc', Buffer.from(md5(word)), Buffer.from(iv));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}

// 1. Encryption roundtrip
{
  const word = 'TestSecretWord42';
  const enc = seal('{"username":"admin","password":"secret"}', word);
  assert.equal(unseal(enc, word), '{"username":"admin","password":"secret"}');
}

// 2. Band normalization & HTML host parsing
{
  assert.equal(normalizeBand('Wi-Fi 5GHz'), '5g');
  assert.equal(normalizeBand('Wi-Fi 2.4GHz'), '2.4g');
  assert.equal(normalizeBand('Ethernet'), 'wired');
  const html = `
    <script>var onlineHostMAC = ["AA:BB:CC:11:22:33", "AA:BB:CC:44:55:66"];</script>
    <table>
      <tr><td headers="host-name"><u>PlayStation</u></td><td>192.168.1.31 AA:BB:CC:11:22:33</td><td headers="connection-type">Ethernet</td></tr>
      <tr><td headers="host-name"><u>iPhone</u></td><td>192.168.1.41 AA:BB:CC:44:55:66</td><td headers="connection-type">Wi-Fi 5GHz</td></tr>
      <tr id="offline"><td headers="offline-device-host-name">OldTab</td><td>192.168.1.99 AA:BB:CC:77:88:99</td><td headers="offline-device-connection-type">Wi-Fi 2.4GHz</td></tr>
    </table>`;
  const hosts = readHosts(html);
  assert.equal(hosts.length, 3);
  const ps = hosts.find(h => h.mac === 'AA:BB:CC:11:22:33');
  assert.equal(ps.wired, true);
  assert.equal(ps.band, 'wired');
  assert.equal(ps.online, true);
  const iph = hosts.find(h => h.mac === 'AA:BB:CC:44:55:66');
  assert.equal(iph.band, '5g');
  assert.equal(iph.wired, false);
  const old = hosts.find(h => h.mac === 'AA:BB:CC:77:88:99');
  assert.equal(old.online, false);
  assert.equal(old.band, '2.4g');
}

// 3. Mock Speedport server: login, session expiry auto-recovery inside #set, shifting row IDs on delete, progress, priority queue
{
  let authed = false, expireNextPost = true, loginCount = 0;
  let rules = [];
  const word = 'SpeedWord99';
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      if (req.url === '/login.php') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(`<title>Speedport Plus 2</title><form action="check.php"><input id="enc_data"></form><script>var oNORy36t65 = '${word}';</script>`);
      }
      if (req.url === '/check.php') {
        const p = new URLSearchParams(body);
        const outer = JSON.parse(unseal(p.get('enc_data'), word));
        const u = unseal(outer.username, word), pw = unseal(outer.password, word);
        if (u === 'admin' && pw === 'pass123') {
          authed = true; loginCount++;
          res.writeHead(200, { 'Set-Cookie': ['PHPSESSID=ok1', 'csrfp_token=tok1'] });
          return res.end('ok');
        }
        res.writeHead(200); return res.end('<script>alert("Incorrect password");</script>');
      }
      if (!authed) { res.writeHead(302, { Location: '/login.php' }); return res.end('Please Login First'); }
      if (req.url === '/connected_devices_computers.php') {
        res.writeHead(200);
        return res.end(`<script>var onlineHostMAC=["AA:BB:CC:11:22:33","AA:BB:CC:44:55:66"];</script><table>
          <tr><td headers="host-name"><u>PS5</u></td><td>192.168.1.31 AA:BB:CC:11:22:33</td><td headers="connection-type">Ethernet</td></tr>
          <tr><td headers="host-name"><u>Phone</u></td><td>192.168.1.41 AA:BB:CC:44:55:66</td><td headers="connection-type">Wi-Fi 5GHz</td></tr>
        </table>`);
      }
      if (req.url === '/managed_devices.php') {
        const rows = rules.map((r, idx) => `<tr><td headers="blocked-device-name">${r.name}</td><td headers="blocked-mac-address">${r.mac}</td><td headers="blocked-time">Always</td><td><a id="delete_${idx + 1}">del</a></td></tr>`).join('');
        res.writeHead(200);
        return res.end(`<script>var jsEnableMD = true; var jsAllowAll = true;</script><table>${rows}</table>`);
      }
      if (req.url === '/actionHandler/ajax_managed_devices.php') {
        if (expireNextPost) {
          expireNextPost = false; authed = false;
          res.writeHead(200); return res.end('Please Login First');
        }
        const f = new URLSearchParams(body);
        if (f.get('add') === 'true') {
          rules.push({ mac: f.get('mac'), name: f.get('name') });
        } else if (f.get('del')) {
          const idx = Number(f.get('del')) - 1;
          if (idx >= 0 && idx < rules.length) rules.splice(idx, 1);
        }
        res.writeHead(200); return res.end('"Success"');
      }
      res.writeHead(404); res.end();
    });
  });

  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  try {
    const probed = await Speedport.probe('127.0.0.1', { port, plain: true });
    assert.equal(probed?.kind, 'speedport');
    const sp = new Speedport('127.0.0.1', { port, plain: true });
    await assert.rejects(() => sp.login('wrong', 'admin'), e => e.code === 'password');
    await sp.login('pass123', 'admin');
    assert.equal(loginCount, 1);

    // Block two devices — first POST triggers session expiry and MUST auto-relogin & succeed!
    const progress = [];
    const r1 = await sp.setBlocked(
      [{ mac: 'AA:BB:CC:11:22:33', name: 'PS5' }, { mac: 'AA:BB:CC:44:55:66', name: 'Phone' }],
      true,
      { onProgress: (done, total) => progress.push([done, total]) }
    );
    assert.equal(loginCount, 2, 'Speedport should auto-relogin when #set hits expired session');
    assert.equal(r1.missed.length, 0);
    assert.equal(r1.blocked.size, 2);
    assert.deepEqual(progress, [[1, 2], [2, 2]]);

    // Unblock both devices — descending delete handles row index shifting cleanly!
    const r2 = await sp.setBlocked(
      [{ mac: 'AA:BB:CC:11:22:33', name: 'PS5' }, { mac: 'AA:BB:CC:44:55:66', name: 'Phone' }],
      false
    );
    assert.equal(r2.missed.length, 0);
    assert.equal(r2.blocked.size, 0);
  } finally {
    server.close();
  }
}

console.log('speedport tests passed');
