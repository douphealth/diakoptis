// Which Wi-Fi this computer sits on. With two networks at home Windows may drift to the one from where the Deco cannot be reached.
import { execFile } from 'node:child_process';

// Calls netsh.exe directly (never cmd.exe /c chaining).
const run = a => new Promise(r => execFile('netsh.exe', ['wlan', 'show', a], { windowsHide: true, timeout: 8000, encoding: 'utf8' }, (e, o) => r(e ? '' : String(o))));
const netsh = a => new Promise(r => execFile('netsh.exe', ['wlan', ...a], { windowsHide: true, timeout: 10000 }, e => r(!e)));
// The words of netsh follow the language of Windows, so only the shape of a line is trusted.
export const readNow = o => /^\s*SSID\s*:\s*(.+?)\s*$/m.exec(o)?.[1] || '';
export const readCard = o => {
  const blocks = String(o || '').split(/\r?\n\r?\n/);
  const b = blocks.find(x => /^\s*SSID\s*:/m.test(x)) || blocks.find(x => /^ {4}\S/m.test(x)) || String(o || '');
  return /^ {4}[^:\r\n]+:\s*(.+?)\s*$/m.exec(b)?.[1] || '';
};
export const readSaved = o => [...o.matchAll(/^ {4}\S[^:\r\n]*:[ \t]*(\S.*?)\s*$/gm)].map(m => m[1]);

export const wifi = process.platform !== 'win32' ? null : {
  now: async () => readNow(await run('interfaces')),
  saved: async () => readSaved(await run('profiles')),
  // Only a network Windows already knows; its password never passes through here. Windows then prefers it at the next start.
  async join(name) {
    const card = readCard(await run('interfaces'));
    if (!await netsh(['connect', `name=${name}`, ...(card ? [`interface=${card}`] : [])])) return false;
    for (let i = 0; i < 24; i++) { await new Promise(r => setTimeout(r, 500)); if (await this.now() === name) { if (card) await netsh(['set', 'profileorder', `name=${name}`, `interface=${card}`, 'priority=1']); return true; } }
    return false;
  },
};
