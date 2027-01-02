// What the desktop icon runs: starts the program if it is not running yet (or replaces an older one), then opens it in the browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT) || 8795, url = `http://127.0.0.1:${port}/`;
let mine = '0.0.0'; try { mine = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version; } catch {}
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
const old = path.join(here, '.old'), server = path.join(here, 'src', 'server.mjs');
const launch = async tries => {
  const c = spawn(process.execPath, [server], { cwd: here, detached: true, stdio: 'ignore', windowsHide: true }); c.on('error', () => { c.dead = true; }); c.on('exit', () => { c.dead = true; }); c.unref();
  for (let i = 0; i < tries; i++) { if (await up()) return null; if (c.dead) break; await wait(120); }
  return await up() ? null : c;
};
const show = u => { const [c, a] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]]; const p = spawn(c, a, { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); };

// It did not start. A page says what is wrong and what to do, in place of a browser that only says it cannot connect.
function stuck(c) {
  const said = !fs.existsSync(server) ? 'src/server.mjs' : c.dead ? String(spawnSync(process.execPath, [server], { cwd: here, encoding: 'utf8', timeout: 5000, windowsHide: true }).stderr || '').trim() : '';
  const lost = !fs.existsSync(server) ? 'server.mjs' : /ERR_MODULE_NOT_FOUND|ENOENT|EPERM|EACCES/.test(said) ? /([\w-]+\.(?:mjs|js|json|html))'/.exec(said)?.[1] || '' : null;
  const why = lost !== null ? 'lost' : /already running/.test(said) ? 'busy' : !c.dead ? 'slow' : 'other', own = Intl.DateTimeFormat().resolvedOptions(), el = /^el/i.test(own.locale) || /Athens|Nicosia|Famagusta/.test(own.timeZone);
  const safe = s => String(s).replace(/[&<>"]/g, x => `&#${x.charCodeAt(0)};`), dir = `<code>${safe(here)}</code>`, page = 'https://diakoptis.pages.dev/', link = `<a href="${page}">diakoptis.pages.dev</a>`;
  const SAY = {
    lost: [['Ένα αρχείο του προγράμματος λείπει', `${lost ? `Λείπει ή δεν ανοίγει το <b>${safe(lost)}</b>. ` : ''}Συνήθως το σταματάει το antivirus την ώρα της εγκατάστασης.`, ['Κάνε επανεκκίνηση στον υπολογιστή.', `Κατέβασε το πρόγραμμα ξανά από το ${link}, αποσυμπίεσέ το και άνοιξε το <b>Start</b>.`, `Αν ξαναγίνει, δες τις ειδοποιήσεις και την καραντίνα του antivirus και επίτρεψε μόνο αυτόν τον φάκελο: ${dir}`], 'Μην κλείσεις το antivirus, και μην βάλεις εξαίρεση για το PowerShell ή το Node.'],
      ['A file of the program is missing', `${lost ? `<b>${safe(lost)}</b> is missing or cannot be opened. ` : ''}Usually the antivirus stops it during installation.`, ['Restart the computer.', `Download the program again from ${link}, unzip it and open <b>Start</b>.`, `If it happens again, look at the notifications and the quarantine of the antivirus and allow only this folder: ${dir}`], 'Do not turn the antivirus off, and do not add an exception for PowerShell or Node.']],
    busy: [['Ένα άλλο πρόγραμμα κρατάει τη θέση του', `Η πόρτα ${port} του υπολογιστή χρησιμοποιείται ήδη.`, ['Κάνε επανεκκίνηση στον υπολογιστή.', 'Άνοιξε ξανά το εικονίδιο.'], ''], ['Another program is in its place', `Port ${port} on this computer is already in use.`, ['Restart the computer.', 'Open the icon again.'], '']],
    slow: [['Αργεί να ξεκινήσει', 'Ο υπολογιστής μπορεί να έχει πολλή δουλειά αυτή τη στιγμή.', ['Περίμενε ένα λεπτό.', `Άνοιξε το <a href="${url}">πρόγραμμα</a>, ή ξανά το εικονίδιο.`], ''], ['It is slow to start', 'The computer may be very busy right now.', ['Wait a minute.', `Open <a href="${url}">the program</a>, or the icon again.`], '']],
    other: [['Το πρόγραμμα δεν ξεκίνησε', 'Το λάθος είναι γραμμένο πιο κάτω.', ['Κάνε επανεκκίνηση στον υπολογιστή και άνοιξε ξανά το εικονίδιο.', `Αν ξαναγίνει, κατέβασε το πρόγραμμα ξανά από το ${link} και άνοιξε το <b>Start</b>.`], ''], ['The program did not start', 'The error is written below.', ['Restart the computer and open the icon again.', `If it happens again, download the program again from ${link} and open <b>Start</b>.`], '']],
  }[why];
  const part = ([h, p, steps, last], i) => `<section lang="${i ? 'en' : 'el'}"><h1>${h}</h1><p>${p}</p><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol><p>${last ? last + ' ' : ''}${i ? 'Your settings and passwords were not touched.' : 'Οι ρυθμίσεις και οι κωδικοί σου δεν πειράχτηκαν.'}</p></section>`, both = SAY.map(part); if (!el) both.reverse();
  const html = `<!doctype html><html lang="${el ? 'el' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${el ? 'Διακόπτης' : 'Homeswitch'}</title><style>body{margin:0;background:#101a2c;color:#eaf0fa;font:18px/1.6 system-ui,"Segoe UI",sans-serif}main{max-width:640px;margin:auto;padding:56px 24px}h1{font-size:30px;line-height:1.25;margin:0 0 12px}section+section{margin-top:44px;padding-top:36px;border-top:1px solid #33425e;color:#b9c5da;font-size:16px}section+section h1{font-size:21px}li{margin:10px 0}a{color:#ffd27a}code{overflow-wrap:anywhere;background:#1d2a42;padding:2px 6px;border-radius:6px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#1d2a42;padding:14px;border-radius:10px;font-size:13px;margin-top:32px}</style><main>${both.join('')}${why === 'other' && said ? `<pre>${safe(said.slice(-1500))}</pre>` : ''}</main></html>`;
  const f = path.join(os.tmpdir(), 'homeswitch-help.html');
  try { fs.writeFileSync(f, html); } catch { return; }
  console.error(`${why}: ${f}`); if (process.env.NO_OPEN !== '1') show(pathToFileURL(f).href);
}
const stateFile = path.join(here, '.update-state.json');
const writeUpdateState = st => { try { fs.writeFileSync(stateFile, JSON.stringify({ ...st, at: Date.now() })); } catch {} };
const runningVersion = async () => { const v = await ask('api/version'); try { return v?.code === 200 ? JSON.parse(v.t).version : ''; } catch { return ''; } };
let c = null, rolledBack = false;
if (!on) {
  c = await launch(fs.existsSync(old) ? 170 : 80);
  // A new version that does not start: the one before it comes back.
  if (c && fs.existsSync(path.join(old, 'start.mjs'))) {
    const failedTarget = mine;
    try { c.kill(); } catch {} await wait(500);
    try { for (const t of fs.readdirSync(old)) { const a = path.join(here, t); fs.rmSync(a, { recursive: true, force: true, maxRetries: 3 }); fs.renameSync(path.join(old, t), a); } } catch (e) { console.error('back:', e.message); }
    let restored = ''; try { restored = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version; } catch {}
    writeUpdateState({ state: 'rolled_back', target: failedTarget, version: restored });
    c = await launch(80); if (!c) { rolledBack = true; process.exitCode = 2; }
  }
}
if (fs.existsSync(old) && await up()) {
  if (rolledBack) {
    try { fs.rmSync(old, { recursive: true, force: true }); } catch {}
  } else {
    const gotVer = await runningVersion();
    if (!gotVer || gotVer === mine) {
      if (fs.existsSync(stateFile)) writeUpdateState({ state: 'verified', version: mine });
      try { fs.rmSync(old, { recursive: true, force: true }); } catch {}
    }
  }
}
if (c) { process.exitCode = 1; if (!process.argv.includes('--quiet')) stuck(c); }
else if (!process.argv.includes('--quiet') && process.env.NO_OPEN !== '1') show(url);
