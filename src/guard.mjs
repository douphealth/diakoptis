// The program watches over a home, so it must not go quiet. What goes wrong is written down, and if it falls it starts itself again.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'server.mjs'), MOST = 200000;
export function notebook(dir) {
  const file = path.join(dir, 'problems.log');
  return text => { try { if ((fs.statSync(file, { throwIfNoEntry: false })?.size || 0) > MOST) fs.renameSync(file, file + '.old'); fs.appendFileSync(file, `${new Date().toISOString()} ${String(text).slice(0, 2000)}\n`); } catch {} };
}
const words = a => a.map(x => x instanceof Error ? x.stack || x.message : String(x)).join(' ');
export function standGuard(keep, { leave, again = null, proc = process, wait = 1500 } = {}) {
  const write = notebook(keep.dir), falls = Number(process.env.HOME_REMOTE_FALLS) || 0, born = Date.now(); let down = false;
  write(`started, node ${process.version}${falls ? `, after fall ${falls}` : ''}`);
  const say = console.error; console.error = (...a) => { write(words(a)); say(...a); };
  // A promise nobody waited for: the rest of the program is well. A broken step in the middle of something: start clean.
  proc.on('unhandledRejection', e => write('unhandled: ' + words([e])));
  proc.on('uncaughtException', e => {
    write('fell: ' + words([e])); if (down) return; down = true;
    try { leave?.(); } catch {}
    const n = Date.now() - born > 600000 ? 1 : falls + 1; // one that keeps falling waits longer each time, at most five minutes
    setTimeout(() => { (again || (() => spawn(process.execPath, [SERVER], { cwd: path.join(path.dirname(SERVER), '..'), detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, HOME_REMOTE_FALLS: String(n) } }).unref()))(n); proc.exit(1); }, Math.min(300000, wait * 2 ** (n - 1)));
  });
  return write;
}
