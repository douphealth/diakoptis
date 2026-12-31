// Starting together with Windows, only when the owner asks for it: one line in this user's own Run list.
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', NAME = process.env.HOME_REMOTE_RUN_NAME || 'Diakoptis';
const START = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'start.mjs');
const reg = a => new Promise(r => execFile('reg.exe', a, { windowsHide: true, timeout: 8000 }, (e, o) => r(e ? null : String(o))));
export const canAutostart = process.platform === 'win32';
export const autostart = async () => canAutostart && (await reg(['query', KEY, '/v', NAME])) !== null;
export async function setAutostart(on) {
  if (!canAutostart) throw Object.assign(new Error('windows only'), { code: 'unsupported' });
  if (on) await reg(['add', KEY, '/v', NAME, '/t', 'REG_SZ', '/d', `cmd.exe /c start "" /min "${process.execPath}" "${START}" --quiet`, '/f']);
  else if (await autostart()) await reg(['delete', KEY, '/v', NAME, '/f']);
  const now = await autostart(); if (now !== on) throw Object.assign(new Error('registry'), { code: 'failed' });
  return now;
}
