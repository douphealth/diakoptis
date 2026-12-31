// What the desktop icon runs: starts the program if it is not running yet (or replaces an older one), then opens it in the browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT) || 8795, url = `http://127.0.0.1:${port}/`;
const mine = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version;
const ask = (p, method = 'GET', body) => new Promise(r => { const q = http.request(url + p, { method, timeout: 1500, headers: { 'X-Home': '1', 'Content-Type': 'application/json' } }, s => { let t = ''; s.on('data', c => t += c); s.on('end', () => r({ code: s.statusCode, t })); }); q.on('error', () => r(null)); q.on('timeout', () => { q.destroy(); r(null); }); q.end(body); });
const wait = ms => new Promise(r => setTimeout(r, ms)), up = async () => /Διακόπτης/.test((await ask(''))?.t || '');
const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
const run = (f, a) => new Promise(r => execFile(f, a, { windowsHide: true, timeout: 8000 }, (e, o) => r(String(o || ''))));

let on = await up();
if (on) {
  const v = await ask('api/version'); let theirs = '0.0.0'; try { if (v.code === 200) theirs = JSON.parse(v.t).version; } catch {}
  if (older(theirs, mine)) {
    if (theirs !== '0.0.0') await ask('api/do', 'POST', JSON.stringify({ act: 'quit' }));
    else if (process.platform === 'win32') {
      // Older programs cannot be asked to leave. Only a Node program that is this one and holds this door is stopped.
      const pid = new RegExp(`127\\.0\\.0\\.1:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`).exec(await run('netstat', ['-ano', '-p', 'tcp']))?.[1];
      if (pid) await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; if ($p.Name -eq 'node.exe' -and $p.CommandLine -match 'server\\.mjs') { Stop-Process -Id ${pid} }`]);
    }
    for (let i = 0; i < 20 && (on = await up()); i++) await wait(150);
  }
}
const old = path.join(here, '.old'), launch = async tries => { const c = spawn(process.execPath, [path.join(here, 'src', 'server.mjs')], { cwd: here, detached: true, stdio: 'ignore', windowsHide: true }); c.unref(); for (let i = 0; i < tries; i++) { if (await up()) return null; await wait(120); } return c; };
if (!on) {
  const c = await launch(fs.existsSync(old) ? 170 : 80);
  // A new version that does not start: the one before it comes back.
  if (c && fs.existsSync(path.join(old, 'start.mjs'))) {
    try { c.kill(); } catch {} await wait(500);
    try { for (const t of fs.readdirSync(old)) { const a = path.join(here, t); fs.rmSync(a, { recursive: true, force: true, maxRetries: 3 }); fs.renameSync(path.join(old, t), a); } } catch (e) { console.error('back:', e.message); }
    await launch(80);
  }
}
if (fs.existsSync(old) && await up()) try { fs.rmSync(old, { recursive: true, force: true }); } catch {}
if (!process.argv.includes('--quiet') && process.env.NO_OPEN !== '1') { const [c, a] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(c, a, { detached: true, stdio: 'ignore' }).unref(); }
