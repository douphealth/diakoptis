import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Demo } from '../web/demo.js';
import { art, DRAW, ROOMS, ROOM_ORDER } from '../web/draw.js';

// 1. Verify Demo full end-to-end action coverage
let lastView = null;
const demo = new Demo(v => { lastView = v; });
assert.equal(lastView.v, 2);
assert.equal(lastView.scenes.length, 4);
assert.equal(lastView.people.length, 3);
assert.equal(lastView.devices.find(d => d.id === 'cam').protected, true);
assert.equal(lastView.devices.find(d => d.id === 'plug').protected, true);

assert.equal(lastView.speedTest.stage, 'idle');
assert.ok(lastView.devices.filter(d => d.via === 'main').every(d => !d.measured));
await demo.act('startSpeed');
assert.equal(lastView.speedTest.stage, 'ping');
await demo.act('stopSpeed');
assert.equal(lastView.speedTest.stage, 'stopped');
assert.equal(lastView.speedTest.history.length, 0);

// Test every built-in scene
const sStudy = await demo.act('runScene', { id: 'study' });
assert.ok(sStudy.count >= 4, 'study cuts TVs/box/console/tablet');
assert.equal(lastView.devices.find(d => d.id === 'cam').blocked, false, 'camera protected');

const sBed = await demo.act('runScene', { id: 'bedtime' });
assert.ok(sBed.count >= 1);
assert.equal(lastView.devices.find(d => d.id === 'cam').blocked, false, 'camera survives bedtime');
assert.equal(lastView.devices.find(d => d.id === 'plug').blocked, false, 'smart plug survives bedtime');
assert.equal(lastView.devices.find(d => d.id === 'p1').blocked, true, 'phone cut at bedtime');

const sOpen = await demo.act('runScene', { id: 'open-all' });
assert.ok(sOpen.count >= 6);
assert.equal(lastView.devices.filter(d => d.blocked).length, 0);

// Test single cut + extendTimer + power + wake + edit + person + schedule + health + backup
await demo.act('net', { ids: ['ps'], on: false, minutes: 30, force: true });
assert.equal(lastView.devices.find(d => d.id === 'ps').blocked, true);
const u1 = lastView.devices.find(d => d.id === 'ps').until;
await demo.act('extendTimer', { ids: ['ps'], minutes: 30 });
assert.ok(lastView.devices.find(d => d.id === 'ps').until > u1);

await demo.act('power', { id: 'tv1', on: false });
assert.equal(lastView.devices.find(d => d.id === 'tv1').power.state, 'off');

await demo.act('wake', { id: 'old' });
assert.equal(lastView.devices.find(d => d.id === 'old').online, true);

await demo.act('saveScene', { scene: { name: 'Custom', icon: 'zap', color: 'mint', mode: 'cut', target: { rooms: ['kids'] }, minutes: 45, shutTvs: true } });
assert.equal(lastView.scenes.length, 5);
await demo.act('deleteScene', { id: lastView.scenes[4].id });
assert.equal(lastView.scenes.length, 4);

await demo.act('savePerson', { person: { name: 'Μαρία', color: 'mint', deviceIds: ['p2'] } });
assert.equal(lastView.people.length, 4);
const maria = lastView.people.find(p => p.name === 'Μαρία');
assert.equal(lastView.devices.find(d => d.id === 'p2').owner, maria.id);
await demo.act('deletePerson', { id: maria.id });
assert.equal(lastView.people.length, 3);

await demo.act('saveSchedule', { schedule: { name: 'Test', days: [1, 2, 3], start: '21:00', end: '07:00', target: { all: true }, shutTvs: true } });
assert.equal(lastView.schedules.length, 2);
await demo.act('toggleSchedule', { id: lastView.schedules[1].id, enabled: false });
assert.equal(lastView.schedules[1].enabled, false);
await demo.act('deleteSchedule', { id: lastView.schedules[1].id });

// Time for each child: a gift, a request from the child, a free day, a warning that was read
const kid = () => lastView.people.find(p => p.id === 'p-nikos'), was = kid().time.left;
await demo.act('giveTime', { id: 'p-nikos', minutes: 30 });
assert.equal(kid().time.left, was + 30);
await demo.act('setBonus', { id: 'p-nikos', minutes: 0 });
assert.equal(kid().time.left, was);
demo.asks.push({ id: 'a9', pid: 'p-nikos', minutes: 15, why: 'game', at: Date.now() });
await demo.act('answerAsk', { id: 'a9', yes: false });
assert.equal(lastView.asks.length, 0); assert.equal(kid().time.left, was, 'a no gives nothing');
demo.asks.push({ id: 'a10', pid: 'p-nikos', minutes: 15, why: 'game', at: Date.now() });
await demo.act('answerAsk', { id: 'a10', yes: true });
assert.equal(kid().time.left, was + 15, 'a yes gives what was asked');
await demo.act('freeToday', { id: 'p-nikos', on: true });
assert.equal(kid().time.left, null);
await demo.act('freeToday', { id: 'p-nikos', on: false });
assert.equal(kid().week.days.length, 7);
demo.used['p-nikos'] = 500; await demo.act('setBonus', { id: 'p-nikos', minutes: 0 });
assert.equal(kid().time.out, true);
await demo.act('giveTime', { id: 'p-nikos', minutes: 30 });
assert.equal(kid().time.left, 30, 'a gift after the end counts from now');
assert.ok(lastView.devices.filter(d => d.owner === 'p-nikos' && d.online).every(d => !d.blocked), 'and opens the devices again');
assert.match((await demo.act('kidLink', { id: 'p-nikos' })).link, /^kid\.html/);

await demo.act('saveTask', { task: { pid: 'p-nikos', name: 'Σκύλος βόλτα', minutes: 20 } });
const nikos = () => lastView.people.find(p => p.id === 'p-nikos');
assert.equal(nikos().tasks.length, 3); await demo.act('deleteTask', { id: nikos().tasks[2].id }); assert.equal(nikos().tasks.length, 2);
await demo.act('savePerson', { person: { id: 'p-nikos', name: 'Νίκος', limit: { on: true, week: 120, weekend: 180, days: [10, 11, 12, 13, 14, 15, 16] } } });
assert.ok(nikos().week.days.every(x => x.limit === 10 + x.w), 'every day has its own limit');
await demo.act('savePerson', { person: { id: 'p-nikos', name: 'Νίκος', limit: { on: true, week: 120, weekend: 180 } } });

const h = await demo.act('health');
assert.equal(h.routerOk, true);
const b = await demo.act('exportBackup');
assert.equal(b.v, 2);
await demo.act('importBackup', { data: b });

// 1b. Demo parity with real controller: longer pause survives Study, timer hands over to active schedule without flicker, guarded undo & ID-based bonus undo.
{
  let now = new Date('2026-12-29T21:00:00').getTime(), views = [];
  const d2 = new Demo(v => views.push(v), { clock: () => new Date(now), autoTick: false, delay: 0 });
  const dev = id => views.at(-1).devices.find(x => x.id === id);
  // Longer pause (240m) on PlayStation must NOT be shortened to 120m by Study scene,
  // and Study reports honest newlyClosed vs alreadyClosed split (2 already paused -> 3 newly paused, never "5 closed").
  await d2.act('net', { ids: ['ps'], on: false, minutes: 240, force: true });
  await d2.act('net', { ids: ['tab'], on: false, minutes: 30, force: true });
  const until240 = dev('ps').until;
  const st = await d2.act('runScene', { id: 'study' });
  assert.ok(!st.ids.includes('ps'), 'PlayStation already paused longer than Study is left untouched');
  assert.equal(dev('ps').until, until240, '240m pause is NOT shortened to 120m');
  assert.equal(dev('tab').blocked, true, 'other study target still paused');
  assert.equal(st.newlyClosed, 3, 'demo Study reports 3 newly paused devices');
  assert.equal(st.alreadyClosed, 2, 'demo Study reports 2 already paused devices');
  assert.equal(st.keptLonger, 1, 'demo Study reports 1 longer pause kept');
  // Timer expires right when schedule (22:00-07:00) is active: hands over silently without flashing open
  await d2.act('runScene', { id: 'open-all' });
  await d2.act('net', { ids: ['ps'], on: false, minutes: 60, force: true }); // until 22:00
  views = [];
  now = new Date('2026-12-29T22:01:00').getTime();
  d2.tick();
  assert.ok(views.every(v => v.devices.find(x => x.id === 'ps').blocked === true), 'never flashes open on timer-to-schedule handover');
  assert.equal(dev('ps').schedBy, 'sch-kids');
  assert.equal(dev('ps').until, 0);
  // Guarded undo in Demo: A runs study, B sets 15m on ps, A undoes -> tab opens, ps keeps 15m
  now = new Date('2026-12-29T15:00:00').getTime(); d2.tick();
  await d2.act('runScene', { id: 'open-all' });
  const snapA = ['ps', 'tab'].map(id => ({ ...dev(id) }));
  const rA = await d2.act('runScene', { id: 'study' });
  await d2.act('net', { ids: ['ps'], on: false, minutes: 15, force: true });
  const ps15 = dev('ps').until;
  const uRes = await d2.act('restore', { list: snapA.map(x => ({ ...x, expectedActionId: rA.actionId, expectedRev: rA.revs[x.id] })), actionId: rA.actionId });
  assert.deepEqual(uRes.restored, ['tab']);
  assert.deepEqual(uRes.skipped, ['ps']);
  assert.equal(dev('tab').blocked, false);
  assert.equal(dev('ps').blocked, true);
  assert.equal(dev('ps').until, ps15);
  // ID-based bonus undo in Demo: A +15, B +30, A undoes -> bonus stays 30
  const g1 = await d2.act('giveTime', { id: 'p-nikos', minutes: 15 });
  await d2.act('giveTime', { id: 'p-nikos', minutes: 30 });
  assert.equal(views.at(-1).people.find(p => p.id === 'p-nikos').time.bonus, 45);
  await d2.act('undoTime', { grantId: g1.grantId });
  assert.equal(views.at(-1).people.find(p => p.id === 'p-nikos').time.bonus, 30);
  d2.stop();
}
// 1c. PWA update reload guard never reloads while a dialog/form is open, even if backgrounded.
{
  globalThis.document = { documentElement: { hasAttribute: () => false }, querySelector: () => null, activeElement: null };
  globalThis.addEventListener = () => {};
  const { createUpdateGuard } = await import('../web/install.js');
  let dialogOpen = true, reloads = 0;
  const g = createUpdateGuard({ hasUnsaved: () => dialogOpen, reload: () => reloads++ });
  assert.equal(g.markDue(), false, 'pending update waits while dialog is open');
  assert.equal(g.check(), false, 'background/visibility check still blocks reload while dialog is open');
  assert.equal(reloads, 0);
  dialogOpen = false;
  assert.equal(g.check(), true, 'reloads once dialog closes');
  assert.equal(reloads, 1);
}

// 2. Verify all static DOM ids in index.html match app.js expectations
const html = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
for (const id of ['mark', 'routerPill', 'themeBtn', 'phoneBtn', 'langBtn', 'house', 'tip', 'pop', 'traffic', 'scanBtn', 'mapBtn', 'moreGroups', 'panel', 'progress', 'notice', 'alerts', 'master', 'scenes', 'groups', 'who', 'nav', 'workspace', 'foot', 'net', 'order', 'sheet', 'toast']) {
  assert.ok(html.includes(`id="${id}"`), `Missing id in index.html: ${id}`);
}

// 3. Verify all SVG art & room renderers
for (const k of Object.keys(DRAW)) {
  const svg = art(k);
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `Invalid SVG for ${k}`);
}
for (const r of ROOM_ORDER) {
  assert.ok(ROOMS[r].back().length > 100, `Room SVG missing for ${r}`);
}

// 4. Verify all relative ES imports in web/*.js resolve and all $('#id') targets exist in HTML or app.js
for (const f of ['app.js', 'house.js', 'draw.js', 'demo.js', 'link.js', 'family.js', 'guide.js', 'kid.js', 'days.js', 'order.js', 'say.js', 'rooms.js', 'makes.js', 'settings.js', 'next.js', 'when.js', 'traffic.js', 'planner.js', 'phones.js', 'install.js', 'join.js', 'remote.js', 'seal.js']) {
  const src = fs.readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
  for (const m of src.matchAll(/(?:from|import\()\s*['"](\.\/[^'"]+)['"]/g)) {
    assert.ok(fs.existsSync(new URL(`../web/${m[1].slice(2)}`, import.meta.url)), `${f} imports missing file: ${m[1]}`);
  }
}
const appSrc = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
const missing = [];
for (const m of appSrc.matchAll(/\$\(['"]#([\w-]+)['"]\)/g)) {
  const id = m[1];
  if (!html.includes(`id="${id}"`) && !appSrc.includes(`id="${id}"`)) missing.push(id);
}
assert.deepEqual(missing, [], `Missing element IDs referenced in app.js: ${missing.join(', ')}`);

console.log('demo & DOM contract tests passed');
process.exit(0);
