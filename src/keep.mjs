// Everything the app remembers stays in one folder of this computer's user.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { makeCert } from './tv/cert.mjs';

const ps = (script, input) => new Promise((ok, no) => { const c = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 20000 }, (e, o) => e ? no(e) : ok(String(o).trim())); c.stdin.end(input); });

export class Keep {
  constructor(dir = process.env.HOME_REMOTE_DATA || path.join(os.homedir(), '.home-remote')) {
    this.dir = dir; this.file = path.join(dir, 'home.json'); fs.mkdirSync(dir, { recursive: true });
    let d = null; for (const f of [this.file, this.file + '.old']) { try { d = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch {} }
    this.d = Object.assign({ devices: {}, until: {}, usage: {}, tv: {}, phoneKey: crypto.randomBytes(16).toString('base64url'), phone: false }, d || {});
    if (!this.d.remote) { this.d.remote = { ...makeCert('Home Remote'), device: crypto.randomUUID() }; this.save(); }
  }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.saveNow(), 400); this.t.unref?.(); }
  saveNow() { clearTimeout(this.t); try { const n = this.file + '.new'; fs.writeFileSync(n, JSON.stringify(this.d)); if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.old'); fs.renameSync(n, this.file); } catch (e) { console.error('could not save:', e.message); } }
  dev(m) { return this.d.devices[m] ||= {}; }

  // The router password is sealed by Windows for this user account; elsewhere it is only kept in memory.
  async setPassword(p) { if (!p) { delete this.d.sealed; this.saveNow(); return true; } if (process.platform !== 'win32') return false;
    this.d.sealed = await ps('$t=[Console]::In.ReadToEnd().Trim(); ConvertTo-SecureString $t -AsPlainText -Force | ConvertFrom-SecureString', Buffer.from(p, 'utf8').toString('base64')); this.saveNow(); return true; }
  async password() { if (!this.d.sealed) return null; try { const b = await ps('$s=ConvertTo-SecureString ([Console]::In.ReadToEnd().Trim()); $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)', this.d.sealed); return Buffer.from(b, 'base64').toString('utf8') || null; } catch { return null; } }
}
