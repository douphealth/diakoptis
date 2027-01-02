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
  ['άνοιξε όλο το σπίτι', [true, 'ph1 ph2 pr ps sw tab tv1 tv2', 0]], ['Άννα, Γιώργος 45 λεπτά', [null, 'ph1 ph2', 45]], ['κλείσε το τάμπλετ για 1 ώρα και 30 λεπτά', [false, 'tab', 90]], ['κλείσε το τάμπλετ για μιάμιση ώρα', [false, 'tab', 90]], ['κλείσε το τάμπλετ για 1,5 ώρα', [false, 'tab', 90]], ['κλείσε τις τηλεοράσεις μέχρι τις 8 και μισή', [false, 'tv1 tv2', 180]],
  ['close the TV for 1 hour', [false, 'tv1 tv2', 60]], ['turn off Anna’s phone until 8:30 pm', [false, 'ph1', 180]], ['open everything', [true, 'ph1 ph2 pr ps sw tab tv1 tv2', 0]], ['κλείσε το switch για 1 ώρα', [false, 'sw', 60]], ['close the switch', [false, 'sw', 0]], ['switch off the switch', [false, 'sw', 0]], ['turn the switch off', [false, 'sw', 0]], ['switch the xiaomi on', [true, 'tv2', 0]], ['close the bedroom', [false, 'ph2 tv2', 0]], ['block all phones except Anna', [false, 'ph2', 0]], ['close the tablet for half an hour', [false, 'tab', 30]], ['pause the playstation for an hour', [false, 'ps', 60]],
]) assert.deepEqual(net(s), want, s);
assert.deepEqual([R('Νίκος +30').kind, R('Νίκος +30').person.id, R('Νίκος +30').minutes], ['give', 'p1', 30]); assert.deepEqual([R('δώσε στον Νίκο 45 λεπτά').kind, R('δώσε στον Νίκο 45 λεπτά').minutes], ['give', 45]); assert.equal(R('give Νίκος 1 hour').minutes, 60); assert.equal(R('+30').kind, 'who');
assert.equal(R('καληνύχτα').scene.id, 'bedtime'); assert.equal(R('Όλα ανοιχτά').scene.id, 'open-all');
assert.deepEqual([R('τάμπλετ').kind, R('τάμπλετ').on], ['net', null], 'without a verb the person is asked');
// What it does not know, it does not do.
assert.deepEqual([R('κλείσε το ψυγείο').kind, R('κλείσε το ψυγείο').word], ['word', 'ψυγειο']); assert.equal(R('κλείσε την τηλεόραση του Πέτρου').kind, 'word'); assert.equal(R('κλείσε').kind, 'which'); assert.equal(R('').kind, 'empty'); assert.equal(R('γεια').kind, 'word'); assert.equal(R('κλείσε το τάμπλετ μέχρι τις 25').kind, 'when'); assert.equal(R('κλείσε το τάμπλετ για 90 ώρες').kind, 'when'); assert.equal(R('κλείσε τις κάμερες').kind, 'none');
assert.deepEqual(R('κλείσε τα όλα εκτός από την Άννα').label, ['όλο το σπίτι, εκτός από Άννα', 'the whole house, except Άννα']);
for (const L of [0, 1]) { const l = ideas(house, L); assert.ok(l.length >= 3); for (const s of l) assert.ok(['net', 'give', 'scene'].includes(R(s).kind), 'a suggestion works: ' + s + ' ' + JSON.stringify(R(s))); }

/* ---- names that look alike, times of every kind ---- */
{
  const like = { ...house, mine: 'ph3', devices: [d('a', 'tablet', 'Τάμπλετ', 'kids', 'm1'), d('b', 'console', 'Xbox', 'kids', 'm2'), d('c', 'phone', 'Galaxy', 'hall', 'n1'), d('e', 'phone', 'iPhone', 'hall', 'n2'), d('g', 'computer', 'Λάπτοπ', 'office', 'g1'), d('ph3', 'phone', 'Redmi', 'hall')], people: [['m1', 'Μαρία'], ['m2', 'Μάριος'], ['n1', 'Νίκος'], ['n2', 'Νίκη'], ['g1', 'Γιωργία'], ['g2', 'Η μαμά'], ['k1', 'Κώστας Α'], ['k2', 'Κώστας Β']].map(([id, name]) => ({ id, name })) }, L = s => read(s, like, now);
  for (const [s, id] of [['κλείσε τη Μαρία', 'a'], ['κλείσε της Μαρίας', 'a'], ['κλείσε τον Μάριο', 'b'], ['κλείσε του Μάριου', 'b'], ['κλείσε τον Νίκο', 'c'], ['κλείσε τη Νίκη', 'e'], ['κλείσε της Νίκης', 'e'], ['κλείσε τη Γιωργία', 'g'], ['κλείσε το κινητό μου', 'ph3'], ['close my phone', 'ph3'], ['κλείσε μου το τάμπλετ', 'a']]) assert.deepEqual([L(s).kind, L(s).ids], ['net', [id]], s);
  assert.equal(L('κλείσε τον Γιώργο').kind, 'word', 'George is not Georgia'); assert.equal(L('κλείσε τη μαμά').kind, 'none'); assert.deepEqual([L('κλείσε τον Κώστα').kind, L('κλείσε τον Κώστα').people.map(p => p.id)], ['both', ['k1', 'k2']]); assert.equal(L('κλείσε τον Κώστα Β').kind, 'none');
  assert.equal(R('κλείσε το κινητό μου').kind, 'mine'); assert.deepEqual([R('κλείσε το ταμπλτ').kind, R('κλείσε το ταμπλτ').near], ['word', 'Τάμπλετ']); assert.equal(R('μην κλείσεις το τάμπλετ').kind, 'not');
  const T = s => { const r = R(s); assert.equal(r.kind, 'net', s + ' → ' + JSON.stringify(r)); return [r.on, r.wait, r.minutes, r.at ? new Date(+r.at).toTimeString().slice(0, 5) : '']; };
  for (const [s, want] of [
    ['κλείσε το τάμπλετ σε 10 λεπτά', [false, 10, 0, '']], ['κλείσε το τάμπλετ σε 10 λεπτά για 1 ώρα', [false, 10, 60, '18:40']], ['close the tablet in 30 minutes', [false, 30, 0, '']], ['κλείσε το τάμπλετ στις 9', [false, 210, 0, '']], ['close the tablet at 9 pm', [false, 210, 0, '']], ['κλείσε το τάμπλετ αύριο στις 9', [false, 930, 0, '']], ['κλείσε το τάμπλετ από τις 10 το βράδυ μέχρι τις 7', [false, 270, 540, '07:00']],
    ['άνοιξε το τάμπλετ για 1 ώρα', [true, 0, 60, '18:30']], ['open the tablet for 2 hours', [true, 0, 120, '19:30']], ['άφησε το τάμπλετ μέχρι τις 10', [true, 0, 270, '22:00']], ['άνοιξε το τάμπλετ σε 1 ώρα', [true, 60, 0, '']],
    ['κλείσε το τάμπλετ μέχρι τις 12 το βράδυ', [false, 0, 390, '00:00']], ['κλείσε το τάμπλετ μέχρι τις 2 το βράδυ', [false, 0, 510, '02:00']], ['κλείσε το τάμπλετ μέχρι τις 9 παρά τέταρτο', [false, 0, 195, '20:45']], ['κλείσε το τάμπλετ μέχρι τις 9 και τέταρτο', [false, 0, 225, '21:15']], ['κλείσε το τάμπλετ μέχρι αύριο στις 9 το βράδυ', [false, 0, 1650, '21:00']], ['κλείσε το τάμπλετ μέχρι τα μεσάνυχτα', [false, 0, 390, '00:00']], ['κλείσε το τάμπλετ μέχρι αύριο το πρωί', [false, 0, 810, '07:00']], ['κλείσε το τάμπλετ απόψε', [false, 0, 810, '07:00']], ['κλείσε το τάμπλετ απόψε στις 10', [false, 270, 0, '']], ['κλείσε το τάμπλετ για σήμερα', [false, 0, 390, '00:00']], ['κλείσε το τάμπλετ για ένα τέταρτο', [false, 0, 15, '17:45']],
    ['τάμπλετ 1 ώρα', [null, 0, 60, '18:30']],
  ]) assert.deepEqual(T(s), want, s);
  for (const s of ['Νίκος 1 ώρα ακόμα', 'another hour for Νίκος', 'δώσε στον Νίκο μία ώρα']) assert.deepEqual([R(s).kind, R(s).minutes], ['give', 60], s); assert.deepEqual([R('δώσε ίντερνετ στην Άννα').kind, R('δώσε ίντερνετ στην Άννα').on], ['net', true]);
  const P = s => { const r = R(s); assert.equal(r.kind, 'plan', s + ' → ' + JSON.stringify(r)); return [r.start, r.end, r.days.length, r.person?.id || '', r.whole]; };
  for (const [s, want] of [['κλείσε τον Νίκο κάθε βράδυ από τις 10 μέχρι τις 7', ['22:00', '07:00', 7, 'p1', false]], ['κλείσε όλο το σπίτι κάθε βράδυ από τις 11 και μισή ως τις 7', ['23:30', '07:00', 7, '', true]], ['close the TV every weekday from 4 pm until 6 pm', ['16:00', '18:00', 5, '', false]], ['κλείσε τον Νίκο κάθε βράδυ στις 10 μέχρι τις 7', ['22:00', '07:00', 7, 'p1', false]], ['κλείσε το τάμπλετ κάθε σαββατοκύριακο από τις 23:00 μέχρι τις 08:00', ['23:00', '08:00', 2, '', false]], ['close the tablet every weekend from 11 pm until 8 am', ['23:00', '08:00', 2, '', false]]]) assert.deepEqual(P(s), want, s);
  for (const s of ['κλείσε το τάμπλετ κάθε βράδυ', 'κλείσε το τάμπλετ κάθε μέρα στις 10']) assert.equal(R(s).kind, 'daily', s); for (const s of ['κλείσε το τάμπλετ αύριο', 'άνοιξε το τάμπλετ σε 1 ώρα για 30 λεπτά', 'κλείσε το τάμπλετ σε 90 ώρες']) assert.equal(R(s).kind, 'when', s);
}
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
// A file that is held and does change: nothing is touched. A file that is held and stays the same is no reason to stop.
fs.chmodSync(path.join(dir, 'web/index.html'), 0o444); file = pack(); told.sha256 = sha(file); await assert.rejects(up.apply()); assert.deepEqual([get1('start.mjs'), get1('src/gone.mjs'), fs.existsSync(path.join(dir, '.old'))], ['old', 'old', false]); fs.chmodSync(path.join(dir, 'web/index.html'), 0o666);
put('web/index.html', 'new'); fs.chmodSync(path.join(dir, 'web/index.html'), 0o444);
file = pack(); told.sha256 = sha(file); assert.equal((await up.apply()).version, '9.0.0'); assert.deepEqual([get1('start.mjs'), get1('src/server.mjs'), get1('runtime/node.exe'), fs.existsSync(path.join(dir, 'src/gone.mjs')), fs.existsSync(path.join(dir, '.old')), fs.existsSync(path.join(dir, '.next'))], ['new', 'new', 'mine', false, true, false]); await new Promise(r => setTimeout(r, 400)); assert.equal(restarts, 1);
told.version = '1.0.0'; await up.check(); assert.equal(up.view.found, null); fs.mkdirSync(path.join(dir, '.git')); assert.equal(up.can, false, 'a copy someone works on is left alone'); assert.equal(unzip(pack()).size, 4);
assert.throws(() => unzip(Buffer.from('PK\x05\x06' + '\0'.repeat(18), 'latin1')), e => e.code === 'update');
fs.chmodSync(path.join(dir, 'web/index.html'), 0o666); fs.rmSync(dir, { recursive: true, force: true }); console.log('words, rooms and update tests passed'); process.exit(0);
