import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Keep } from '../src/keep.mjs';
import { Home, scheduleWindowKey } from '../src/home.mjs';
import { serve } from '../src/server.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-test-'));

// Mock router implementing the exact driver contract
class MockRouter {
  static flow = true;
  constructor() {
    this.kind = 'deco'; this.name = 'Mock Deco'; this.port = 443; this.lastMs = 4;
    this.list = [
      { mac: 'AA:00:00:00:00:01', ip: '192.168.1.10', name: 'MyPC', type: 'pc', online: true, down: 100, up: 10, wired: true, band: 'wired' },
      { mac: 'AA:00:00:00:00:02', ip: '192.168.1.21', name: 'PlayStation', type: 'console', online: true, down: 1500, up: 40, wired: true, band: 'wired' },
      { mac: 'AA:00:00:00:00:03', ip: '192.168.1.22', name: 'iPad', type: 'tablet', online: true, down: 300, up: 12, wired: false, band: '5g' },
      { mac: 'AA:00:00:00:00:04', ip: '192.168.1.60', name: 'Reolink Cam', type: 'camera', online: true, down: 80, up: 120, wired: false, band: '2.4g' },
      { mac: 'AA:00:00:00:00:05', ip: '192.168.1.41', name: 'iPhone', type: 'phone', online: true, down: 20, up: 5, wired: false, band: '5g' },
    ];
    this.bl = new Set();
    this.setBlockedCalls = 0;
  }
  async login(pw) { if (pw !== 'ok') throw Object.assign(new Error('bad'), { code: 'password' }); this.in = true; return true; }
  async clients() { return this.list.map(c => ({ ...c, online: c.online && !this.bl.has(c.mac) })); }
  async blocked() { return [...this.bl].map(m => ({ mac: m, name: m, type: '' })); }
  async nodes() { return [{ mac: 'AA:00:00:00:00:FE', ip: '192.168.1.1', name: 'Living Deco', model: 'X50', main: true, online: true }]; }
  async setBlocked(want, on, { onProgress } = {}) {
    this.setBlockedCalls++;
    let done = 0;
    for (const d of want) {
      if (on) this.bl.add(d.mac); else this.bl.delete(d.mac);
      done++; onProgress?.(done, want.length, d.mac);
    }
    return { blocked: new Set(this.bl), missed: [] };
  }
}

try {
  // 1. Verify v0.2 backwards compatibility with existing home.json
  fs.writeFileSync(path.join(tmpDir, 'home.json'), JSON.stringify({
    devices: { 'AA:00:00:00:00:02': { name: 'PS5 Νίκου', room: 'kids' } },
    until: {}, usage: {}, tv: {}, phoneKey: 'existing-secret-key-1234', phone: false,
    sealed: 'DUMMY-SEALED-SECRET', forRouter: 'speedport', central: '192.168.1.1',
  }));

  const keep = new Keep(tmpDir);
  assert.equal(keep.d.phoneKey, 'existing-secret-key-1234');
  assert.equal(keep.d.devices['AA:00:00:00:00:02'].name, 'PS5 Νίκου');
  assert.equal(keep.d.scenes.length, 4, 'Default 4 one-tap scenes initialized');

  // Verify safe backup strips ALL secrets
  const backup = keep.exportSafe();
  const backupStr = JSON.stringify(backup);
  assert.ok(!backupStr.includes('DUMMY-SEALED-SECRET'), 'Backup must NEVER contain sealed password');
  assert.ok(!backupStr.includes('existing-secret-key-1234'), 'Backup must NEVER contain phoneKey');
  assert.ok(!backupStr.includes('BEGIN PRIVATE KEY'), 'Backup must NEVER contain TLS private key');

  // 2. Test scheduleWindowKey (daytime + overnight crossing midnight)
  {
    const daySch = { enabled: true, days: [1, 2, 3, 4, 5], start: '16:00', end: '18:00' };
    // Wed 2026-12-30 16:30
    assert.equal(scheduleWindowKey(daySch, new Date(2026, 11, 30, 16, 30)), '2026-12-30@16:00');
    assert.equal(scheduleWindowKey(daySch, new Date(2026, 11, 30, 18, 0)), null);
    // Overnight: Mon-Thu 22:00 -> 07:00
    const nightSch = { enabled: true, days: [1, 2, 3, 4], start: '22:00', end: '07:00' };
    // Thu 2026-12-31 23:15 -> active (Thu is day 4)
    assert.equal(scheduleWindowKey(nightSch, new Date(2026, 11, 31, 23, 15)), '2026-12-31@22:00');
    // Fri 2027-01-01 02:30 -> still active from Thu's window!
    assert.equal(scheduleWindowKey(nightSch, new Date(2027, 0, 1, 2, 30)), '2026-12-31@22:00');
    // Sat 2027-01-02 02:30 -> NOT active (Fri is day 5, not in [1,2,3,4])
    assert.equal(scheduleWindowKey(nightSch, new Date(2027, 0, 2, 2, 30)), null);
  }

  // 3. Home engine end-to-end tests
  let fakeNow = new Date(2026, 11, 30, 15, 0);
  const router = new MockRouter();
  const home = new Home(keep, {
    router,
    where: async () => ({ ip: '192.168.1.10', mac: 'AA:00:00:00:00:01', router: '192.168.1.1' }),
    scan: async () => new Map(),
    table: async () => new Map(),
    ping: async () => 5,
    clock: () => fakeNow,
  });

  await home.start();
  await home.login('ok', false);
  assert.equal(home.router.ready, true);

  // Mark security camera as protected
  home.edit('AA:00:00:00:00:04', { protected: true });
  assert.equal(home.view().devices.find(d => d.id === 'AA:00:00:00:00:04').protected, true);

  // Add family member "Νίκος" owning PS5 & iPad
  const nikos = home.savePerson({ name: 'Νίκος', color: 'gold', deviceIds: ['AA:00:00:00:00:02', 'AA:00:00:00:00:03'] });
  assert.equal(home.view().people.length, 1);
  assert.equal(home.view().devices.find(d => d.id === 'AA:00:00:00:00:02').owner, nikos.id);

  // Run built-in "study" scene -> should cut PS5 & iPad (console + tablet), NOT phone, NOT camera, NOT self PC!
  const scRes = await home.runScene('study');
  assert.equal(scRes.count, 2);
  assert.equal(home.blocked.has('AA:00:00:00:00:02'), true);
  assert.equal(home.blocked.has('AA:00:00:00:00:03'), true);
  assert.equal(home.blocked.has('AA:00:00:00:00:05'), false);
  assert.equal(home.blocked.has('AA:00:00:00:00:04'), false);
  assert.ok(keep.d.until['AA:00:00:00:00:02'] > Date.now(), 'Study scene sets 2h auto-open timer');

  // Extend timer without hitting router!
  const callsBefore = router.setBlockedCalls;
  const oldUntil = keep.d.until['AA:00:00:00:00:02'];
  home.extendTimer(['AA:00:00:00:00:02'], 30);
  assert.equal(router.setBlockedCalls, callsBefore, 'extendTimer must not hit router');
  assert.ok(keep.d.until['AA:00:00:00:00:02'] >= oldUntil + 29 * 60000);

  // Run "bedtime" scene -> cuts remaining non-protected (iPhone), STILL skips protected camera & self PC!
  await home.runScene('bedtime');
  assert.equal(home.blocked.has('AA:00:00:00:00:05'), true);
  assert.equal(home.blocked.has('AA:00:00:00:00:04'), false, 'Protected camera MUST survive bedtime!');
  assert.equal(home.blocked.has('AA:00:00:00:00:01'), false, 'Host PC MUST survive bedtime!');

  // Run "open-all" scene -> restores everything in 1 tap!
  const openRes = await home.runScene('open-all');
  assert.equal(openRes.count, 3);
  assert.equal(home.blocked.size, 0);

  // Test recurring schedule + manual override + auto-open after window ends
  const sch = home.saveSchedule({
    name: 'Διάβασμα', enabled: true, days: [0, 1, 2, 3, 4, 5, 6],
    start: '16:00', end: '18:00', target: { people: [nikos.id] }, shutTvs: false,
  });
  fakeNow = new Date(2026, 11, 30, 16, 15);
  await home.runSchedules();
  assert.equal(home.blocked.has('AA:00:00:00:00:02'), true, 'Schedule cuts PS5 at 16:15');
  assert.equal(home.blocked.has('AA:00:00:00:00:03'), true, 'Schedule cuts iPad at 16:15');

  // User manually opens iPad during the active schedule window -> override must prevent re-cutting!
  await home.net(['AA:00:00:00:00:03'], true, 0, { force: true, source: 'manual' });
  assert.equal(home.blocked.has('AA:00:00:00:00:03'), false);
  await home.runSchedules();
  assert.equal(home.blocked.has('AA:00:00:00:00:03'), false, 'Schedule must respect manual override during same window');
  assert.equal(home.blocked.has('AA:00:00:00:00:02'), true);

  // Window ends at 18:05 -> schedule automatically opens PS5!
  fakeNow = new Date(2026, 11, 30, 18, 5);
  await home.runSchedules();
  assert.equal(home.blocked.has('AA:00:00:00:00:02'), false, 'Schedule automatically restores PS5 after end time');

  // Health check
  const hc = await home.healthCheck();
  assert.equal(hc.routerOk, true);
  assert.equal(hc.wanOk, true);

  // 4. HTTP + SSE Server API & Security tests
  const srv = serve(home, keep, { port: 0, phonePort: 0 });
  const port = await srv.listen();
  const req = (method, urlPath, headers = {}, body = null) => new Promise((ok, no) => {
    const q = http.request({ host: '127.0.0.1', port, method, path: urlPath, headers }, s => {
      let t = ''; s.on('data', c => t += c); s.on('end', () => ok({ status: s.statusCode, headers: s.headers, text: t }));
    });
    q.on('error', no);
    q.end(body);
  });

  try {
    // Static files served with CSP & proper MIME types
    const idx = await req('GET', '/');
    assert.equal(idx.status, 200);
    assert.ok(idx.text.includes('Διακόπτης'));
    assert.ok(idx.headers['content-security-policy'].includes("default-src 'none'"));

    for (const f of ['/style.css', '/app.js', '/house.js', '/draw.js', '/demo.js', '/link.js']) {
      const r = await req('GET', f);
      assert.equal(r.status, 200, `${f} must serve 200`);
    }

    // Missing X-Home header rejected with 403
    const badHdr = await req('POST', '/api/do', { 'Content-Type': 'application/json' }, JSON.stringify({ act: 'health' }));
    assert.equal(badHdr.status, 403);

    // Valid API calls succeed
    const okHealth = await req('POST', '/api/do', { 'X-Home': '1', 'Content-Type': 'application/json' }, JSON.stringify({ act: 'health' }));
    assert.equal(okHealth.status, 200);
    assert.equal(JSON.parse(okHealth.text).ok, true);

    const okScene = await req('POST', '/api/do', { 'X-Home': '1', 'Content-Type': 'application/json' }, JSON.stringify({ act: 'runScene', id: 'study' }));
    assert.equal(okScene.status, 200);
    assert.equal(JSON.parse(okScene.text).result.count, 2);

    // Live SSE stream delivers valid v2 JSON payload
    const sseData = await new Promise((ok, no) => {
      const q = http.get({ host: '127.0.0.1', port, path: '/api/live', headers: { 'X-Home': '1' } }, s => {
        let buf = '';
        s.on('data', c => {
          buf += c;
          const i = buf.indexOf('\n\n');
          if (i >= 0) { q.destroy(); ok(buf.slice(0, i)); }
        });
      });
      q.on('error', no);
    });
    assert.ok(sseData.startsWith('data: '));
    const snap = JSON.parse(sseData.slice(6));
    assert.equal(snap.v, 2);
    assert.equal(snap.scenes.length, 4);
    assert.equal(snap.people.length, 1);
    assert.equal(snap.schedules.length, 1);
  } finally {
    srv.close();
    home.stop();
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log('home & server tests passed');
