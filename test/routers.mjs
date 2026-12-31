// Every router driver against an invented router of its make.
import assert from 'node:assert/strict';
import { DRIVERS, identify } from '../src/router/find.mjs';
import { FAKES, A, B, C, PASS } from './fake-routers.mjs';

for (const D of DRIVERS) {
  const f = await FAKES[D.kind](), others = Object.fromEntries(DRIVERS.map(X => [X.kind, { port: f.port, tls: false }]));
  try {
    const x = await identify('127.0.0.1', { others, speedport: { port: f.port, plain: true }, deco: { port: 1 } });
    assert.equal(x?.kind, D.kind, `${D.kind} is recognised, and as nothing else`); assert.ok(x.name.length > 3, 'and has a name: ' + x.name);
    const r = x.box;
    await assert.rejects(r.login('wrong', ''), e => e.code === 'password', D.kind + ': a wrong password is called that');
    await r.login(PASS, ''); const l = await r.clients(), a = l.find(c => c.mac === A), b = l.find(c => c.mac === B), c = l.find(q => q.mac === C);
    assert.ok(a.online && b.online && !c?.online, D.kind + ': who is here'); assert.equal(a.name, 'Tablet'); assert.equal(a.wired, false); assert.equal(b.wired, true); assert.ok(!/unknown|&amp|&lt/.test(b.name), b.name);
    assert.deepEqual((await r.blocked()).map(q => q.mac).filter(m => m !== C), [], D.kind + ': nothing closed at first');
    let s = await r.setBlocked([{ mac: A, name: 'Tablet' }, { mac: B, name: 'TV' }], true); assert.ok(s.blocked.has(A) && s.blocked.has(B), D.kind + ': both closed'); assert.deepEqual(s.missed, []);
    f.st.drop = true; const again = (await r.blocked()).map(q => q.mac); assert.ok(again.includes(A) && again.includes(B), D.kind + ': signs in again when forgotten');
    s = await r.setBlocked([{ mac: A }], false); assert.ok(!s.blocked.has(A) && s.blocked.has(B), D.kind + ': one opened');
    s = await r.setBlocked([{ mac: B }], false); assert.ok(!s.blocked.has(B));
    if (D.kind === 'asus') {
      const n = f.st.nv; assert.equal(n.MULTIFILTER_MAC, C, 'the owner’s own rule is still there'); assert.equal(n.MULTIFILTER_ENABLE, '0', 'and sleeps as it did, although the feature is on now');
      await r.setBlocked([{ mac: C }], true); assert.equal(n.MULTIFILTER_ENABLE, '2'); await r.setBlocked([{ mac: C }], false); assert.equal(n.MULTIFILTER_ENABLE, '0'); assert.equal(n.MULTIFILTER_MACFILTER_DAYTIME_V2, 'W01E20002200', 'its hours are untouched');
    }
    if (D.kind === 'mikrotik') { assert.deepEqual(f.st.rules.map(q => q['.id']), ['*0', '*1', '*2'], 'only our rules went'); assert.deepEqual(f.st.conns.map(q => q['.id']), ['*A2'], 'what was flowing was ended, and only that'); }
    if (D.kind === 'openwrt') { assert.deepEqual(Object.keys(f.st.live), ['r1']); assert.deepEqual(f.st.kicked.map(q => q.toUpperCase()), [A]); }
    if (D.kind === 'keenetic') assert.ok(f.st.log.includes('save'));
    if (D.kind === 'unifi') {
      assert.deepEqual([a.down, a.up, a.rates], [20.48, 5, true], 'decimal kB/s from byte counters');
      assert.equal(b.rates, false, 'a missing direction is not an idle device');
    }
    if (r.restart) { await r.reboot(); assert.deepEqual(f.st.log.filter(q => q === 'reboot'), ['reboot']); } else await assert.rejects(async () => r.reboot(), e => e.code === 'unsupported');
    console.log('ok  ', D.label);
  } catch (e) { process.exitCode = 1; console.log('FAIL', D.label, '\n   ', String(e.stack).split('\n').filter(l => l.trim()).slice(0, 9).join('\n    ')); } finally { f.close(); }
}
console.log(process.exitCode ? 'router tests FAILED' : 'router tests passed'); process.exit();
