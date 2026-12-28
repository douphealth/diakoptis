// What the desktop icon runs: starts the program if it is not running yet, then opens it in the browser.
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), url = `http://127.0.0.1:${Number(process.env.PORT) || 8795}/`;
const up = () => new Promise(r => { const q = http.get(url, { timeout: 1200 }, s => { let t = ''; s.on('data', c => t += c); s.on('end', () => r(/Διακόπτης/.test(t))); }); q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); }); });
if (!await up()) { spawn(process.execPath, [path.join(here, 'src', 'server.mjs')], { cwd: here, detached: true, stdio: 'ignore', windowsHide: true }).unref(); for (let i = 0; i < 40 && !await up(); i++) await new Promise(r => setTimeout(r, 250)); }
if (!process.argv.includes('--quiet') && process.env.NO_OPEN !== '1') { const [c, a] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(c, a, { detached: true, stdio: 'ignore' }).unref(); }
