// Orders in plain words, the rooms everyone sets for themselves, and the update.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { read, ideas } from '../web/say.js';
import { cleanRooms, firstRooms, placeOf, shown } from '../web/rooms.js';
import { Updater, newer, unzip } from '../src/update.mjs';
import { zip } from '../build.mjs';
import { Demo } from '../web/demo.js';

/* ---- words ---- */
const d = (id, kind, name, room, owner = '', more = {}) => ({ id, kind, name: Array.isArray(name) ? name : [name, name], room, owner, maker: '', model: '', online: true, blocked: false, protected: false, ...more });
const house = {
  devices: [d('tv1', 'tv', ['Τηλεόραση Samsung 55″', 'Samsung TV 55″'], 'living', '', { maker: 'Samsung' }), d('tv2', 'tv', ['Τηλεόραση Xiaomi', 'Xiaomi TV'], 'bedroom'), d('ps', 'console', 'PlayStation 5', 'kids', 'p1'), d('tab', 'tablet', ['Τάμπλετ του Νίκου', 'Nick’s tablet'], 'kids', 'p1'), d('ph1', 'phone', ['Κινητό της Άννας', 'Anna’s phone'], 'hall', 'p2'), d('ph2', 'phone', ['Κινητό του Γιώργου', 'George’s phone'], 'bedroom', 'p3'), d('sw', 'console', 'Nintendo Switch', 'attic'), d('pr', 'printer', ['Εκτυπωτής HP', 'HP printer'], 'r-1')],
  people: [{ id: 'p1', name: 'Νίκος', kid: true, limit: { on: true } }, { id: 'p2', name: 'Άννα' }, { id: 'p3', name: 'Γιώργος' }],
  rooms: [...shown(firstRooms()), { id: 'r-1', look: 'office', name: ['Σοφίτα', 'Σοφίτα'] }],
  scenes: [{ id: 'bedtime', name: ['Καληνύχτα', 'Goodnight'] }, { id: 'open-all', name: ['Όλα ανοιχτά', 'All online'] }],
};
const now = new Date(2026, 11, 28, 17, 30), R = s => read(s, house, now), net = s => { const r = R(s); assert.equal(r.kind, 'net', s + ' → ' + JSON.stringify(r)); return [r.on, r.ids.sort().join(' '), r.minutes]; };
for (const [s, want] of [
  ['κλείσε το τάμπλετ για 1 ώρα', [false, 'tab', 60]], ['Κλείσε το τάμπλετ του Νίκου για μισή ώρα', [false, 'tab', 30]], ['ΚΛΕΙΣΕ ΤΟΝ ΝΙΚΟ', [false, 'ps tab', 0]], ['κλείσε του Νίκου μέχρι τις 8', [false, 'ps tab', 150]],
  ['κλείσε τα κινητά ως τις 7 το πρωί', [false, 'ph1 ph2', 810]], ['κλείσε το κινητό της Άννας', [false, 'ph1', 0]], ['άνοιξε το playstation', [true, 'ps', 0]], ['κλείσε το σαλόνι', [false, 'tv1', 0]], ['κλείσε τη σοφίτα', [false, 'pr', 0]],
  ['κλείσε την τηλεόραση στο υπνοδωμάτιο', [false, 'tv2', 0]], ['κλείσε την τηλεόραση και το playstation για 2 ώρες', [false, 'ps tv1 tv2', 120]], ['κλείσε samsung', [false, 'tv1', 0]], ['κλείσε τα όλα εκτός από την Άννα', [false, 'pr ps ph2 sw tab tv1 tv2'.split(' ').sort().join(' '), 0]],
  ['άνοιξε όλο το σπίτι', [true, 'ph1 ph2 pr ps sw tab tv1 tv2', 0]], ['Άννα, Γιώργος 45 λεπτά', [false, 'ph1 ph2', 45]], ['κλείσε το τάμπλετ για 1 ώρα και 30 λεπτά', [false, 'tab', 90]], ['κλείσε το τάμπλετ για μιάμιση ώρα', [false, 'tab', 90]], ['κλείσε το τάμπλετ για 1,5 ώρα', [false, 'tab', 90]], ['κλείσε τις τηλεοράσεις μέχρι τις 8 και μισή', [false, 'tv1 tv2', 180]],
  ['close the TV for 1 hour', [false, 'tv1 tv2', 60]], ['turn off Anna’s phone until 8:30 pm', [false, 'ph1', 180]], ['open everything', [true, 'ph1 ph2 pr ps sw tab tv1 tv2', 0]], ['κλείσε το switch για 1 ώρα', [false, 'sw', 60]], ['close the switch', [false, 'sw', 0]], ['switch off the switch', [false, 'sw', 0]], ['turn the switch off', [false, 'sw', 0]], ['switch the xiaomi on', [true, 'tv2', 0]], ['close the bedroom', [false, 'ph2 tv2', 0]], ['block all phones except Anna', [false, 'ph2', 0]], ['close the tablet for half an hour', [false, 'tab', 30]], ['pause the playstation for an hour', [false, 'ps', 60]],
]) assert.deepEqual(net(s), want, s);
assert.deepEqual([R('Νίκος +30').kind, R('Νίκος +30').person.id, R('Νίκος +30').minutes], ['give', 'p1', 30]); assert.deepEqual([R('δώσε στον Νίκο 45 λεπτά').kind, R('δώσε στον Νίκο 45 λεπτά').minutes], ['give', 45]); assert.equal(R('give Νίκος 1 hour').minutes, 60); assert.equal(R('+30').kind, 'who');
assert.equal(R('καληνύχτα').scene.id, 'bedtime'); assert.equal(R('Όλα ανοιχτά').scene.id, 'open-all');
assert.deepEqual([R('τάμπλετ').kind, R('τάμπλετ').on], ['net', null], 'without a verb the person is asked');
// What it does not know, it does not do.
assert.deepEqual([R('κλείσε το ψυγείο').kind, R('κλείσε το ψυγείο').word], ['word', 'ψυγειο']); assert.equal(R('κλείσε την τηλεόραση του Πέτρου').kind, 'word'); assert.equal(R('κλείσε').kind, 'which'); assert.equal(R('').kind, 'empty'); assert.equal(R('γεια').kind, 'word'); assert.equal(R('κλείσε το τάμπλετ μέχρι τις 25').kind, 'when'); assert.equal(R('κλείσε το τάμπλετ για 90 ώρες').kind, 'when'); assert.equal(R('κλείσε τις κάμερες').kind, 'none');
assert.deepEqual(R('κλείσε τα όλα εκτός από την Άννα').label, ['όλο το σπίτι, εκτός από Άννα', 'the whole house, except Άννα']);
for (const L of [0, 1]) { const l = ideas(house, L); assert.ok(l.length >= 3); for (const s of l) assert.ok(['net', 'give', 'scene'].includes(R(s).kind), 'a suggestion works: ' + s + ' ' + JSON.stringify(R(s))); }

/* ---- rooms ---- */
assert.equal(cleanRooms('x'), null); assert.equal(cleanRooms([]), null); assert.equal(cleanRooms(Array(30).fill({ name: 'α', look: 'office' })).length, 12);
const mine = cleanRooms([{ id: 'living', look: 'living', name: 'Σαλόνι' }, { id: 'BAD id', look: 'nope', name: '  Σοφίτα  ' }, { id: 'living', look: 'hall', name: 'x'.repeat(60) }]);
assert.deepEqual(mine.map(r => [r.id, r.look, r.name.length]), [['living', 'living', 0], ['r-1', 'living', 6], ['r-2', 'hall', 24]]); assert.equal(placeOf('living', mine), 'living'); assert.equal(placeOf('office', mine), 'r-2', 'no office: the hallway takes it'); assert.equal(placeOf('zzz', [{ id: 'a', look: 'office' }]), 'a');
let v; const demo = new Demo(x => { v = x; }); assert.equal(v.rooms.length, 6);
await demo.act('saveRooms', { rooms: [{ id: 'living', look: 'living' }, { id: 'hall', look: 'hall', name: 'Χωλ' }] }); assert.deepEqual(v.rooms.map(r => r.name[0]), ['Σαλόνι', 'Χωλ']); assert.ok(v.devices.every(x => ['living', 'hall'].includes(x.room)), 'nobody is left without a room');

/* ---- update ---- */
assert.ok(newer('2.0.0', '1.9.9') && newer('1.10.0', '1.9.0') && !newer('1.2.1', '1.2.1') && !newer('1.2.0', '1.2.1'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-up-')), put = (f, t) => { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); }, get1 = f => fs.readFileSync(path.join(dir, f), 'utf8');
put('package.json', '{"version":"1.0.0","homepage":"https://example.com/"}'); put('start.mjs', 'old'); put('src/server.mjs', 'old'); put('src/gone.mjs', 'old'); put('web/index.html', 'old'); put('runtime/node.exe', 'mine');
const pack = (more = []) => zip([['package.json', '{"version":"9.0.0"}'], ['start.mjs', 'new'], ['src/server.mjs', 'new'], ['web/index.html', 'new'], ...more].map(([n, t]) => ['Diakoptis/' + n, Buffer.from(t)])), sha = b => crypto.createHash('sha256').update(b).digest('hex');
let file = pack(), told = { version: '9.0.0', file: 'download/x.zip', sha256: sha(file), notes: ['Νέα', 'News'] }, asked = [], restarts = 0;
const keep = { d: { prefs: { updates: false } } }, up = new Updater(keep, { version: '1.0.0', dir, restart: () => { restarts++; }, get: async u => { asked.push(u); const b = u.endsWith('.json') ? Buffer.from(JSON.stringify(told)) : file; return { ok: true, arrayBuffer: async () => b }; } });
assert.equal(await up.daily(), false); assert.deepEqual(asked, [], 'asks nobody unless allowed'); keep.d.prefs.updates = true; assert.equal(await up.daily(), true); assert.equal(await up.daily(), false, 'once a day'); assert.deepEqual([asked.length, up.view.found.version, up.view.can], [1, '9.0.0', true]);
const good = told.sha256; told.sha256 = '0'.repeat(64); await assert.rejects(up.apply(), e => e.code === 'update'); assert.equal(get1('start.mjs'), 'old', 'a wrong file changes nothing'); told.sha256 = good;
for (const name of ['../evil.js', 'src/../../evil.js', 'C:/evil.js', 'src\\evil.js']) { file = pack([[name, 'x']]); told.sha256 = sha(file); await assert.rejects(up.apply(), e => e.code === 'update', name); } assert.ok(!fs.existsSync(path.join(dir, '..', 'evil.js')));
file = pack().subarray(0, 200); told.sha256 = sha(file); await assert.rejects(up.apply()); assert.equal(get1('src/server.mjs'), 'old');
file = pack(); told.sha256 = sha(file); assert.equal((await up.apply()).version, '9.0.0'); assert.deepEqual([get1('start.mjs'), get1('src/server.mjs'), get1('runtime/node.exe'), fs.existsSync(path.join(dir, 'src/gone.mjs')), fs.existsSync(path.join(dir, '.old')), fs.existsSync(path.join(dir, '.next'))], ['new', 'new', 'mine', false, false, false]); await new Promise(r => setTimeout(r, 400)); assert.equal(restarts, 1);
told.version = '1.0.0'; await up.check(); assert.equal(up.view.found, null); fs.mkdirSync(path.join(dir, '.git')); assert.equal(up.can, false, 'a copy someone works on is left alone'); assert.equal(unzip(pack()).size, 4);
fs.rmSync(dir, { recursive: true, force: true }); console.log('words, rooms and update tests passed'); process.exit(0);
