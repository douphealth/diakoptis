import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Keep } from '../src/keep.mjs';
import { Home } from '../src/home.mjs';
import { readNow, readSaved, readCard } from '../src/wifi.mjs';
import { Deco } from '../src/router/deco.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-dual-'));

class MockBox {
  constructor(kind, host, list, { flow = false, nodes = [], failOnce = false } = {}) {
    this.kind = kind; this.host = host; this.name = kind === 'speedport' ? 'Speedport Plus 2' : 'TP-Link Deco M4R';
    this.list = list; this.bl = new Set(); this.nodeList = nodes; this.failOnce = failOnce;
    this.constructor = { flow };
  }
  async login() { this.in = true; return true; }
  async clients() { return this.list.map(c => ({ ...c, online: c.online !== false && !this.bl.has(c.mac) })); }
  async blocked() { return [...this.bl].map(m => ({ mac: m, name: m, type: '' })); }
  async nodes() { return this.nodeList; }
  async setBlocked(want, on) {
    if (this.failOnce && on) {
      this.failOnce = false;
      return { blocked: new Set(this.bl), missed: want.map(w => w.mac) };
    }
    for (const d of want) { if (on) this.bl.add(d.mac); else this.bl.delete(d.mac); }
    return { blocked: new Set(this.bl), missed: [] };
  }
}

try {
  // 1. Double-NAT Dual-Router: Speedport (192.168.1.1) + Deco M4R (192.168.68.1)
  {
    const keep = new Keep(path.join(tmpDir, 's1'));
    const sp = new MockBox('speedport', '192.168.1.1', [
      { mac: '11:11:11:11:11:01', ip: '192.168.1.217', name: 'TV-Box', type: 'box', band: '5g' },
      { mac: '11:11:11:11:11:99', ip: '192.168.1.244', name: 'decoMeshM4R', type: '', wired: true, band: 'wired' },
    ], { flow: false });
    const deco = new MockBox('deco', '192.168.68.1', [
      { mac: '22:22:22:22:22:01', ip: '192.168.68.100', name: 'MyLaptop', type: 'pc', down: 120, up: 10, band: '5g', nodeMac: '84:D8:1B:00:00:01' },
      { mac: '22:22:22:22:22:02', ip: '192.168.68.105', name: 'Nintendo Switch', type: 'console', down: 1400, up: 40, band: '5g', nodeMac: '6C:5A:B0:00:00:02' },
      { mac: '22:22:22:22:22:03', ip: '192.168.68.109', name: 'Reolink Cam', type: 'camera', down: 90, up: 110, band: '2.4g', nodeMac: '84:D8:1B:00:00:01' },
    ], {
      flow: true,
      nodes: [
        { mac: '84:D8:1B:00:00:01', ip: '192.168.68.1', name: 'Deco Σαλόνι', model: 'M4R', main: true, online: true },
        { mac: '6C:5A:B0:00:00:02', ip: '192.168.68.250', name: 'Deco Υπνοδωμάτιο', model: 'M4R', main: false, online: true },
      ],
    });

    const home = new Home(keep, {
      makers: { '84D81B': 'TP-LINK TECHNOLOGIES CO.,LTD.', '6C5AB0': 'TP-Link Systems Inc' },
      router: sp,
      meshRouter: deco,
      where: async () => ({ ip: '192.168.68.100', mac: '22:22:22:22:22:01', router: '192.168.68.1' }),
      scan: async () => new Map(),
      table: async () => new Map(),
      ping: async () => 3,
    });

    await home.start();
    await home.login('ok', false, 'admin', 'primary');
    await home.login('ok', false, 'admin', 'mesh');

    const v0 = home.view();
    assert.equal(v0.router.dualActive, true, 'Both routers active');
    assert.equal(v0.router.flow, true, 'Live bandwidth unlocked via Deco even when Speedport is primary');
    const mainOnly = v0.devices.find(d => d.id === '11:11:11:11:11:01');
    const consoleOnMesh = v0.devices.find(d => d.id === '22:22:22:22:22:02');
    assert.equal(mainOnly.measured, false, 'A Speedport device has no rates even when the Deco is connected');
    assert.deepEqual([consoleOnMesh.measured, consoleOnMesh.down, consoleOnMesh.up], [true, 1400, 40]);
    home.mesh.missed = 1;
    assert.equal(home.view().devices.find(d => d.id === consoleOnMesh.id).measured, false, 'Old readings are not live traffic');
    home.mesh.missed = 0;
    assert.equal(v0.devices.find(d => d.id === '22:22:22:22:22:02').meshNode, 'Deco Υπνοδωμάτιο');
    assert.equal(v0.devices.find(d => d.id === '11:11:11:11:11:99').fixed, true, 'decoMeshM4R is auto-protected as router unit');

    // Protect camera, then run Bedtime across BOTH Speedport + Deco!
    home.edit('22:22:22:22:22:03', { protected: true });
    await home.runScene('bedtime');

    assert.equal(deco.bl.has('22:22:22:22:22:02'), true, 'Nintendo cut on Deco');
    assert.equal(sp.bl.has('11:11:11:11:11:01'), true, 'TV-Box cut on Speedport');
    assert.equal(deco.bl.has('22:22:22:22:22:03'), false, 'Protected camera stays online');
    assert.equal(sp.bl.has('11:11:11:11:11:99'), false, 'Deco WAN box NEVER accidentally cut by bedtime');

    // Open all restores BOTH routers cleanly
    await home.runScene('open-all');
    assert.equal(sp.bl.size, 0);
    assert.equal(deco.bl.size, 0);

    // Anti-Bypass Guard: randomized new MAC appears on Deco -> auto-blocked!
    home.bootAt = Date.now() - 60000;
    await home.setPrefs({ guardNewDevices: true });
    deco.list.push({ mac: 'DE:AD:BE:EF:00:99', ip: '192.168.68.188', name: '', type: 'phone', down: 10, up: 1, band: '5g' });
    await home.refresh();
    await new Promise(r => setTimeout(r, 80));
    assert.equal(deco.bl.has('DE:AD:BE:EF:00:99'), true, 'Anti-Bypass Guard auto-blocked brand-new randomized MAC');
    assert.equal(home.view().devices.find(d => d.id === 'DE:AD:BE:EF:00:99').guardBlocked, true);

    // One-tap Allow & Unblock
    await home.ackNew('DE:AD:BE:EF:00:99', true);
    assert.equal(deco.bl.has('DE:AD:BE:EF:00:99'), false, 'ackNew(allow=true) unblocked device');
    home.stop();
  }

  // 2. Access Point Mode Dual-Router (Same Subnet): Simultaneous Dual-Drop + Auto-Retry Recovery!
  {
    const keep = new Keep(path.join(tmpDir, 's2'));
    const sp = new MockBox('speedport', '192.168.1.1', [
      { mac: 'AA:AA:AA:00:00:01', ip: '192.168.1.10', name: 'PC', type: 'pc', wired: true },
      { mac: 'AA:AA:AA:00:00:02', ip: '192.168.1.55', name: 'Phone', type: 'phone', band: '5g' },
    ], { flow: false, failOnce: true }); // Speedport misses once -> retry pass MUST succeed!
    const deco = new MockBox('deco', '192.168.1.20', [
      { mac: 'AA:AA:AA:00:00:02', ip: '192.168.1.55', name: 'Phone', type: 'phone', down: 500, up: 20, band: '5g' },
    ], { flow: true });

    const home = new Home(keep, {
      router: sp,
      meshRouter: deco,
      where: async () => ({ ip: '192.168.1.10', mac: 'AA:AA:AA:00:00:01', router: '192.168.1.1' }),
      scan: async () => new Map(),
      table: async () => new Map(),
      ping: async () => 2,
    });
    await home.start();
    await home.login('ok', false, 'admin', 'primary');
    await home.login('ok', false, 'admin', 'mesh');

    await home.net(['AA:AA:AA:00:00:02'], false, 30, { force: true });
    assert.equal(sp.bl.has('AA:AA:AA:00:00:02'), true, 'Dual-Drop blocked on Speedport (recovered via auto-retry)');
    assert.equal(deco.bl.has('AA:AA:AA:00:00:02'), true, 'Dual-Drop blocked on Deco simultaneously');
    assert.equal(home.view().devices.find(d => d.id === 'AA:AA:AA:00:00:02').dropMode, 'dual');

    await home.net(['AA:AA:AA:00:00:02'], true, 0, { force: true });
    assert.equal(sp.bl.size, 0);
    assert.equal(deco.bl.size, 0);
    home.stop();
  }

  // 3. NAT-Isolated Deco Detection + Emergency Mesh Gateway Cut from Speedport LAN
  {
    const keep = new Keep(path.join(tmpDir, 's3'));
    // Pre-seed remembered 192.168.68.x devices behind Deco
    keep.d.devices['BC:CE:25:00:00:01'] = { ip: '192.168.68.105', rn: 'Nintendo', seen: Date.now() };
    const sp = new MockBox('speedport', '192.168.1.1', [
      { mac: '10:E1:8E:00:00:01', ip: '192.168.1.97', name: 'Laptop', type: 'pc' },
      { mac: '84:D8:1B:AA:BB:CC', ip: '192.168.1.244', name: 'decoMeshM4R', type: '', wired: true, band: 'wired' },
    ], { flow: false });

    let at = 'HOME-MAIN'; const asked = [], notes = [];
    const home = new Home(keep, {
      makers: { '84D81B': 'TP-LINK TECHNOLOGIES CO.,LTD.' },
      router: sp,
      where: async () => ({ ip: '192.168.1.97', mac: '10:E1:8E:00:00:01', router: '192.168.1.1' }),
      scan: async () => new Map(),
      table: async () => new Map(),
      ping: async () => 4, wifi: { now: async () => at, saved: async () => ['HOME-MAIN', 'HOME-DECO'], join: async n => { asked.push(n); at = n; return true; } },
    });
    await home.start();
    await home.login('ok', false, 'admin', 'primary');

    const v = home.view();
    assert.equal(v.mesh.natDetected?.name, 'decoMeshM4R');
    assert.equal(v.mesh.natDetected?.hiddenCount, 1);
    assert.equal(v.devices.find(d => d.id === 'BC:CE:25:00:00:01').behind, true);
    assert.equal(v.devices.find(d => d.id === '84:D8:1B:AA:BB:CC').fixed, true);

    // The computer drifted to the other Wi-Fi: the way back is offered, only to a network Windows knows, and said once.
    home.on('note', n => notes.push(n)); keep.d.meshHost = '192.168.68.1'; keep.d.gate = '192.168.1.1';
    await home.checkWifi();
    assert.deepEqual(home.view().mesh.natDetected.back, ['HOME-DECO']);
    assert.equal(notes.length, 0, 'not at the first look');
    for (let i = 0; i < 3; i++) { home.awayFrom = Date.now() - 90000; home.wifiAt = 0; await home.checkWifi(); }
    assert.equal(notes.filter(n => n.type === 'wifi').length, 1, 'said once');
    await assert.rejects(home.joinWifi('CAFE" & calc'), e => e.code === 'wifi'); assert.deepEqual(asked, []);
    await home.joinWifi('HOME-DECO'); assert.deepEqual(asked, ['HOME-DECO']);
    const en = '\nProfiles on interface Wi-Fi:\n\nGroup policy profiles (read only)\n---\n    <None>\n\nUser profiles\n-------------\n    All User Profile     : Home: 5G\n    All User Profile     : ΣΠΙΤΙ\n';
    assert.deepEqual(readSaved(en), ['Home: 5G', 'ΣΠΙΤΙ']);
    const el = '\nΥπάρχει 1 διασύνδεση στο σύστημα:\n\n    Όνομα                   : Wi-Fi 2\n    Περιγραφή            : Intel\n    Κατάσταση                  : συνδεδεμένο\n    SSID                   : ΣΠΙΤΙ\n    BSSID                  : 00:00:00:00:00:01\n';
    assert.equal(readNow(el), 'ΣΠΙΤΙ'); assert.equal(readCard(el), 'Wi-Fi 2');
    const multi = '\nThere are 2 interfaces on the system:\n\n    Name                   : Wi-Fi 3\n    State                  : disconnected\n\n    Name                   : Wi-Fi\n    State                  : connected\n    SSID                   : HOME-DECO\n';
    assert.equal(readNow(multi), 'HOME-DECO'); assert.equal(readCard(multi), 'Wi-Fi');

    // Explicit Emergency Mesh Gateway Cut works cleanly!
    await home.cutMeshGateway(false, 60);
    assert.equal(sp.bl.has('84:D8:1B:AA:BB:CC'), true);
    assert.equal(home.view().mesh.natDetected.blocked, true);
    await home.cutMeshGateway(true);
    assert.equal(sp.bl.has('84:D8:1B:AA:BB:CC'), false);
    home.stop();
  }

  // 4. Deco HTTP plain fallback probe test
  {
    const srv = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error_code: '0', result: { password: ['aabb', '010001'] } }));
    });
    await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    try {
      const p = await Deco.probe('127.0.0.1', { port: srv.address().port, plain: true });
      assert.equal(p?.kind, 'deco');
      assert.equal(p?.plain, true);
    } finally { srv.close(); }
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log('dual-router & ultra smart drop tests passed');
