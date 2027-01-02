// Starting together with Windows, only when the owner asks for it: one standard shortcut in this user's Startup folder.
// Zero reg.exe, zero HKCU\...\Run edits, zero cmd.exe wrappers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortcutPointsTo, writeShortcut } from './shortcut.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const START = path.join(ROOT, 'start.mjs');
const ICON = path.join(ROOT, 'icon.ico');
const NAMES = ['Διακόπτης.lnk', 'Homeswitch.lnk'];

function startupDir() {
  if (process.env.HOME_REMOTE_STARTUP) return process.env.HOME_REMOTE_STARTUP;
  if (!process.env.APPDATA) return '';
  return path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
}

export const canAutostart = process.platform === 'win32' && !!startupDir();

export async function autostart() {
  if (!canAutostart) return false;
  const dir = startupDir();
  return NAMES.some(n => shortcutPointsTo(path.join(dir, n), START));
}

export async function setAutostart(on, { lang = '' } = {}) {
  if (!canAutostart) throw Object.assign(new Error('windows only'), { code: 'unsupported' });
  const dir = startupDir();
  fs.mkdirSync(dir, { recursive: true });
  const greek = lang ? lang !== 'en' : /^el/i.test(Intl.DateTimeFormat().resolvedOptions().locale || '');
  const primary = path.join(dir, greek ? NAMES[0] : NAMES[1]);
  const twin = path.join(dir, greek ? NAMES[1] : NAMES[0]);
  if (on) {
    writeShortcut(primary, { target: process.execPath, args: `"${START}" --quiet`, dir: ROOT, icon: ICON, show: 7 });
    if (shortcutPointsTo(twin, START)) { try { fs.rmSync(twin, { force: true }); } catch {} }
  } else {
    for (const n of NAMES) {
      const f = path.join(dir, n);
      if (shortcutPointsTo(f, START)) { try { fs.rmSync(f, { force: true }); } catch {} }
    }
  }
  const now = await autostart();
  if (now !== !!on) throw Object.assign(new Error('startup'), { code: 'failed' });
  return now;
}
