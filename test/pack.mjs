// What people get: builds dist/, looks for private or missing things, and on Windows installs the package into a throw-away folder and starts it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { build, zip as pack } from '../build.mjs';
import { unzip } from '../src/update.mjs';

let bad = 0; const is = (n, a, b = true) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : `\n     got  ${JSON.stringify(a)?.slice(0, 400)}\n     want ${JSON.stringify(b)?.slice(0, 200)}`)); };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const r = build(); is('builds', r.files > 15 && r.zip > 1e5 && r.zip < 25 * 1048576); const zip = path.join(dist, 'download', 'diakoptis-windows.zip'), one = fs.readFileSync(zip); build(); is('the same source gives the same package', one.equals(fs.readFileSync(zip)));
const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8'));
is('manifest sha256 matches final zip', manifest.sha256, crypto.createHash('sha256').update(one).digest('hex'));
const unpacked = unzip(one);
is('final zip passes updater integrity unzip', ['package.json', 'start.mjs', 'src/server.mjs', 'web/index.html', 'windows/start.ps1'].every(f => unpacked.has(f)));
is('landing pages preserve language into demo', [fs.readFileSync(path.join(dist, 'index.html'), 'utf8').includes('href="demo/?lang=el"'), fs.readFileSync(path.join(dist, 'en/index.html'), 'utf8').includes('href="../demo/?lang=en"')], [true, true]);
for (const [f, base] of [['index.html', dist], ['en/index.html', path.join(dist, 'en')]]) { const h = fs.readFileSync(path.join(dist, f), 'utf8'), miss = [...h.matchAll(/(?:href|src)="([^"#?]+)/g)].map(m => m[1]).filter(u => !/^https?:/.test(u)).filter(u => { const p = path.join(base, u); return !fs.existsSync(p) || (fs.statSync(p).isDirectory() && !fs.existsSync(path.join(p, 'index.html'))); }); is(`${f}: every link leads somewhere`, miss, []); is(`${f}: ids for its links`, [...h.matchAll(/href="#([\w-]+)"/g)].every(m => h.includes(`id="${m[1]}"`))); }
is('the demo starts as a demo', /<html[^>]*data-demo/.test(fs.readFileSync(path.join(dist, 'demo/index.html'), 'utf8'))); is('nothing over the host’s limit', walk(dist).filter(f => fs.statSync(f).size > 25 * 1048576), []);

if (process.platform === 'win32') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diakoptis-pack-')), un = path.join(tmp, 'Λήψεις και άλλα'), to = path.join(tmp, 'Πρόγραμμα του Γιάννη'), icons = path.join(tmp, 'icons'), data = path.join(tmp, 'data'); fs.mkdirSync(icons); fs.mkdirSync(un);
  const cleanEnv = { ...process.env, PORT: '8811', HOME_REMOTE_DATA: data, NO_OPEN: '1', PACK_ZIP: zip, PACK_UN: un, PACK_TO: to, PACK_ICONS: icons };
  if (cleanEnv.PSModulePath) cleanEnv.PSModulePath = cleanEnv.PSModulePath.split(';').filter(p => !/PowerShell\\7/i.test(p)).join(';');
  const ps = (...a) => { try { return { code: 0, out: execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...a], { encoding: 'utf8', timeout: 60000, windowsHide: true, env: cleanEnv, stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { code: e.status ?? 1, out: String(e.stdout) + e.stderr }; } };
  const x = ps('-Command', `$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath $env:PACK_ZIP -DestinationPath $env:PACK_UN`); is('Windows can unzip it', x.code, 0); const got = path.join(un, 'Diakoptis'); if (x.code || !fs.existsSync(got)) console.log('unzip failed:', x.out, 'un=', fs.readdirSync(un), 'tmp=', fs.readdirSync(tmp)); const names = walk(got).map(f => path.relative(got, f)).filter(f => /test|site|build|README|\.env/i.test(f)); is('only the program is inside', names, []);
  const ins = ps('-File', path.join(got, 'windows', 'start.ps1'), '-To', to, '-Icons', icons, '-NoStart'); is('installs', [ins.code, fs.existsSync(path.join(to, 'src/server.mjs'))], [0, true]); if (ins.code) console.log(ins.out);
  const l = fs.readdirSync(icons); is('one icon', [l.length, /^(Διακόπτης|Homeswitch)\.lnk$/.test(l[0])], [1, true]);
  const lnk = fs.readFileSync(path.join(icons, l[0])), holds = x => lnk.includes(Buffer.from(x, 'utf16le')); is('the icon keeps Greek folder names', [holds(`"${path.join(to, 'start.mjs')}"`), holds(path.join(to, 'icon.ico'))], [true, true]);
  // Explicit language-specific consent: English N / n / No and Greek O / n MUST exit 1 with ZERO downloads!
  const iconsExtra = path.join(tmp, 'icons-extra'); fs.mkdirSync(iconsExtra);
  {
    let hits = 0;
    const srv = http.createServer((q, a) => { hits++; a.end('not node'); }).listen(0, '127.0.0.1');
    await new Promise(k => srv.once('listening', k));
    const askConsent = (lang, answer) => new Promise(k => {
      const c = execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(got, 'windows', 'start.ps1'), '-To', path.join(tmp, 'no-' + lang + '-' + Math.random().toString(36).slice(2, 6)), '-Icons', iconsExtra, '-NoStart', '-NoOwnNode', '-Lang', lang, '-NodeFrom', `http://127.0.0.1:${srv.address().port}/n.zip`], { windowsHide: true, timeout: 45000, env: cleanEnv }, (e, o) => k({ code: e ? (e.code ?? 1) : 0, o }));
      c.stdin.end(Buffer.from(answer + '\r\n', 'utf8'));
    });
    const refusedEn = await Promise.all(['N', 'n', 'No', 'NO', ''].map(a => askConsent('en', a)));
    const refusedEl = await Promise.all(['Ο', 'ο', 'n', 'No', ''].map(a => askConsent('el', a)));
    srv.close();
    is('English N/n/No/empty refuse Node download with zero HTTP requests', [refusedEn.every(r => r.code === 1), hits], [true, 0]);
    is('Greek O/n/No/empty refuse Node download with zero HTTP requests', [refusedEl.every(r => r.code === 1), hits], [true, 0]);
  }
  // A file that is not Node's must never be opened, whatever it is called.
  const w = http.createServer((q, a) => a.end('not node')).listen(0, '127.0.0.1'); await new Promise(k => w.once('listening', k)); const lie = await new Promise(k => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(got, 'windows', 'start.ps1'), '-To', path.join(tmp, 'b'), '-Icons', iconsExtra, '-NoStart', '-Yes', '-NoOwnNode', '-NodeFrom', `http://127.0.0.1:${w.address().port}/n.zip`], { windowsHide: true, timeout: 60000, env: cleanEnv }, (e, o) => k({ code: e ? e.code : 0, o }))); w.close(); is('a wrong download is refused and thrown away', [lie.code, fs.existsSync(path.join(tmp, 'b/runtime/node.exe')), fs.existsSync(path.join(tmp, 'b/runtime/node.zip'))], [1, false, false]);
  const cpu = ps('-Command', '$env:PROCESSOR_ARCHITECTURE+$env:PROCESSOR_ARCHITEW6432').out, body = pack([[`node-v26.15.0-win-${/ARM64/.test(cpu) ? 'arm64' : 'x64'}/node.exe`, fs.readFileSync(process.execPath)]], 1), hash = crypto.createHash('sha256').update(body).digest('hex'), s2 = path.join(got, 'windows', 'start-trial.ps1'); fs.writeFileSync(s2, fs.readFileSync(path.join(got, 'windows', 'start.ps1'), 'utf8').replace(/'[0-9a-f]{64}'/g, `'${hash}'`));
  const w2 = http.createServer((q, a) => a.end(body)).listen(0, '127.0.0.1'); await new Promise(k => w2.once('listening', k)); const good = await new Promise(k => { const c = execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', s2, '-To', path.join(tmp, 'c'), '-Icons', iconsExtra, '-NoStart', '-NoOwnNode', '-Lang', 'en', '-NodeFrom', `http://127.0.0.1:${w2.address().port}/n.zip`], { windowsHide: true, timeout: 60000, env: cleanEnv }, (e, o) => k({ code: e ? e.code : 0, o })); c.stdin.end('Y\r\n'); }); w2.close();
  is('English Y downloads, verifies and unpacks Node', [good.code, fs.existsSync(path.join(tmp, 'c/runtime/node.zip')), execFileSync(path.join(tmp, 'c/runtime/node.exe'), ['--version'], { encoding: 'utf8' }).trim()], [0, false, process.version]); ps('-File', path.join(got, 'windows', 'start.ps1'), '-To', to, '-Icons', icons, '-NoStart');
  const run = ps('-Command', `Start-Process -FilePath (Get-ChildItem -LiteralPath $env:PACK_ICONS -Filter '*.lnk' | Select-Object -First 1).FullName`); let page = ''; for (let i = 0; i < 40 && !/Διακόπτης/.test(page); i++) { await new Promise(k => setTimeout(k, 300)); page = await fetch('http://127.0.0.1:8811/').then(q => q.text()).catch(e => e.message); } is('a double click on the icon starts it', [run.code, /Διακόπτης/.test(page)], [0, true]);
  ps('-Command', `$target = Join-Path $env:PACK_TO 'src\\server.mjs'; Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($target) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; Wait-Process -Id $_.ProcessId -Timeout 10 -ErrorAction SilentlyContinue }`); await new Promise(k => setTimeout(k, 500)); is('stops', await fetch('http://127.0.0.1:8811/').then(() => 'still there', () => 'gone'), 'gone'); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch {}
}
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
