// When an installation goes wrong: a refused file, a file that is missing, a version that does not start, an icon with a broken program behind it.
// Four stories that share nothing, told at the same time: each has its own folders and its own port.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let bad = 0; const t0 = Date.now(), is = (n, a, b = true) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(`${ok ? 'ok   ' : 'FAIL '}${n} (${((Date.now() - t0) / 1000).toFixed(0)} s)${ok ? '' : `\n     got  ${JSON.stringify(a)?.slice(0, 600)}\n     want ${JSON.stringify(b)?.slice(0, 300)}`}`); };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-install-')), PARTS = ['Start.cmd', 'start.mjs', 'package.json', 'icon.ico', 'NOTICE.md', 'windows', 'src', 'web'], wait = ms => new Promise(r => setTimeout(r, ms));
const ver = d => JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).version, V = ver(root), NEW = '99.0.0';
// Done when the command itself ends: the program it started stays, and may still hold the command's output open.
const cleanPsEnv = env => { const e = { ...process.env, NO_OPEN: '1', ...env }; if (e.PSModulePath) e.PSModulePath = e.PSModulePath.split(';').filter(p => !/PowerShell\\7/i.test(p)).join(';'); return e; };
const run = (f, a, env) => new Promise(k => { let out = '', err = ''; const p = spawn(f, a, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: cleanPsEnv(env) }), stop = setTimeout(() => p.kill(), 50000); p.stdout.on('data', d => out += d); p.stderr.on('data', d => { out += d; err += d; }); p.on('error', e => k({ code: e.code, out, err })); p.on('exit', (code, sig) => { clearTimeout(stop); setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); k({ code: sig || code, out, err }); }, 100); }); });

// Four doors nobody else on this computer uses right now.
const DOORS = await Promise.all([0, 1, 2, 3].map(() => new Promise(ok => { const n = net.createServer().listen(0, '127.0.0.1', () => { const { port } = n.address(); setTimeout(() => n.close(() => ok(port)), 50); }); })));
function story(name, port) {
  const at = path.join(tmp, name), from = path.join(at, 'Λήψεις'), to = path.join(at, 'Πρόγραμμα'), icons = path.join(at, 'icons'), env = { PORT: String(port), HOME_REMOTE_DATA: path.join(at, 'data'), TEMP: at, TMP: at, TMPDIR: at };
  for (const d of [from, to, icons]) fs.mkdirSync(d, { recursive: true }); for (const p of PARTS) for (const d of [from, to]) fs.cpSync(path.join(root, p), path.join(d, p), { recursive: true, filter: () => true });
  const pj = path.join(from, 'package.json'); fs.writeFileSync(pj, fs.readFileSync(pj, 'utf8').replace(`"version": "${V}"`, `"version": "${NEW}"`));
  return { at, from, to, env, icons, server: path.join(from, 'src', 'server.mjs'), old: path.join(to, '.old'),
    install: (dir, ...more) => run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(from, 'windows', 'start.ps1'), '-To', dir, '-Icons', icons, ...more], env),
    icon: () => run(process.execPath, [path.join(to, 'start.mjs')], env),
    version: () => fetch(`http://127.0.0.1:${port}/api/version`, { headers: { 'X-Home': '1' } }).then(q => q.json()).then(q => q.version, e => e.message),
    quit: () => fetch(`http://127.0.0.1:${port}/api/do`, { method: 'POST', headers: { 'X-Home': '1', 'Content-Type': 'application/json' }, body: '{"act":"quit"}' }).then(q => q.text(), () => '') };
}

// A file the computer refuses (an antivirus, for one) must not leave half a program behind.
async function refused() {
  const s = story('refused', DOORS[0]), who = os.userInfo().username, was = fs.readFileSync(path.join(s.to, 'src/server.mjs'));
  await run('icacls.exe', [s.server, '/deny', `${who}:(RD)`]);
  const [no, fresh] = await Promise.all([s.install(s.to, '-NoStart'), s.install(path.join(s.at, 'fresh'), '-NoStart')]); await run('icacls.exe', [s.server, '/remove:d', who]);
  is('a refused file: says which, and the old version stays whole', [no.code, /src\\server\.mjs/.test(no.out), ver(s.to), was.equals(fs.readFileSync(path.join(s.to, 'src/server.mjs'))), fs.existsSync(s.old)], [1, true, V, true, false]);
  is('a refused file on a new computer is not called done', [fresh.code, /server\.mjs/.test(fresh.out)], [1, true]);
  fs.renameSync(s.server, s.server + '.away'); const half = await s.install(s.to, '-NoStart');
  is('a download with a file missing changes nothing', [half.code, /server\.mjs/.test(half.out), ver(s.to), fs.existsSync(path.join(s.to, 'src/server.mjs'))], [1, true, V, true]);
}
// The same version again, with one file that the antivirus holds: nothing is written, nothing stops, and it still says so.
// Then a newer version whose held file did not change: it goes in around it. Then one where it did: refused before anything stops.
// All of it in a folder that Windows gives by its short name (RUNNER~1), as it does for many people with a Greek user name.
const short = async d => (await run('powershell.exe', ['-NoProfile', '-Command', `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${d}').ShortPath`], {})).out.trim() || d;
async function held() {
  fs.mkdirSync(path.join(tmp, 'held with a long name')); const s = story(path.basename(await short(path.join(tmp, 'held with a long name'))), DOORS[3]), who = os.userInfo().username, lock = path.join(s.to, 'src/server.mjs'), pj = path.join(s.from, 'package.json'), newer = fs.readFileSync(pj);
  fs.writeFileSync(pj, fs.readFileSync(path.join(s.to, 'package.json'))); await s.icon(); const first = await fetch(`http://127.0.0.1:${DOORS[3]}/api/version`, { headers: { 'X-Home': '1' } }).then(q => q.ok, () => false), pid = async () => (await run('powershell.exe', ['-NoProfile', '-Command', `(Get-NetTCPConnection -LocalPort ${DOORS[3]} -State Listen).OwningProcess`], {})).out.trim(), was = await pid();
  await run('icacls.exe', [lock, '/deny', `${who}:(WD,AD,DE)`]);
  const again = await s.install(s.to); is('the same version again: nothing is written over, and the program never stops', [first, again.code, /server\.mjs/.test(again.out), await pid() === was, fs.existsSync(s.old)], [true, 0, false, true, false]);
  fs.writeFileSync(pj, newer); fs.writeFileSync(path.join(s.from, 'web/new-part.js'), '// new\n'); fs.writeFileSync(path.join(s.to, 'web/gone-part.js'), '// old\n'); const next = await s.install(s.to);
  is('a newer version goes in around a held file that did not change', [next.code, await s.version(), fs.existsSync(path.join(s.to, 'web/new-part.js')), fs.existsSync(path.join(s.to, 'web/gone-part.js')), fs.existsSync(s.old)], [0, NEW, true, false, false]);
  const p2 = await pid(); fs.appendFileSync(s.server, '\n// changed\n'); const no = await s.install(s.to); is('a held file that did change is refused before anything stops', [no.code, /server\.mjs/.test(no.out), await s.version(), await pid() === p2, fs.existsSync(s.old)], [1, true, NEW, true, false]);
  await run('icacls.exe', [lock, '/remove:d', who]); await s.quit();
  const ic = path.join(s.icons, fs.readdirSync(s.icons)[0]); await run('icacls.exe', [ic, '/deny', `${who}:(WD,AD,DE)`]); const bare = await s.install(s.to, '-NoStart'); await run('icacls.exe', [ic, '/remove:d', who]); is('a held icon is not a failed program', [bare.code, /127\.0\.0\.1/.test(bare.out)], [3, true]);
}
// The new version is whole but does not start: the one before it answers. The next good one takes over from it while it runs.
async function silent() {
  const s = story('silent', DOORS[1]), good = fs.readFileSync(s.server); fs.writeFileSync(s.server, 'throw new Error("no");\n');
  const back = await s.install(s.to); is('a new version that does not start gives its place back', [back.code, await s.version(), ver(s.to)], [1, V, V]);
  // The same program under its other name.
  const [mine] = fs.readdirSync(s.icons), twin = mine === 'Homeswitch.lnk' ? 'Διακόπτης.lnk' : 'Homeswitch.lnk'; fs.copyFileSync(path.join(s.icons, mine), path.join(s.icons, twin));
  fs.writeFileSync(s.server, good); const next = await s.install(s.to); is('and the next good one takes over the running one', [next.code, await s.version(), fs.existsSync(s.old)], [0, NEW, false]);
  await s.quit(); for (let i = 0; i < 30 && await s.version() === NEW; i++) await wait(100); is('and leaves when asked', await s.version() !== NEW);
  const one = fs.readdirSync(s.icons); fs.writeFileSync(path.join(s.icons, twin), 'something else'); await s.install(s.to, '-NoStart'); is('one icon, and never somebody else’s taken away', [one, fs.readdirSync(s.icons).length], [[mine], 2]);
}
// The icon of a broken program explains itself.
async function icon() {
  const s = story('icon', DOORS[2]), help = path.join(s.at, 'homeswitch-help.html'), seen = [], look = async find => { const r = await s.icon(); let h = ''; try { h = fs.readFileSync(help, 'utf8'); fs.rmSync(help); } catch {} seen.push([r.code, r.err.split(':')[0], h.includes(find)]); };
  for (const f of ['server.mjs', 'home.mjs']) { const p = path.join(s.to, 'src', f); fs.renameSync(p, p + '.x'); await look(`<b>${f}</b>`); fs.renameSync(p + '.x', p); }
  const o = http.createServer((q, a) => a.end('another program')); await new Promise(k => o.listen(DOORS[2], '127.0.0.1', k)); await look(String(DOORS[2])); o.closeAllConnections(); await new Promise(k => o.close(k));
  is('the icon says what is wrong: a missing file, a missing part, a taken port', seen, [[1, 'lost', true], [1, 'lost', true], [1, 'busy', true]]);
}
if (process.platform === 'win32') await Promise.all([refused(), silent(), icon(), held()].map(p => p.catch(e => is('no surprise: ' + e.message, false))));
else await icon();
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch {}
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
