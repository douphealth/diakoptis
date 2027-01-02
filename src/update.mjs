// A newer version, from the program's own page. It asks only when the owner presses, or once a day if the owner allowed it.
// What is asked for is the same small file for everyone; nothing about the home goes out.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = (code, why = '') => Object.assign(new Error(why || code), { code });
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// Reads our own zip. A name that would land outside the folder stops everything.
export function unzip(b) {
  try {
    const out = new Map(); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) throw bad('update', 'not a zip');
    let at = b.readUInt32LE(e + 16);
    for (let n = b.readUInt16LE(e + 10); n > 0; n--) {
      if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) throw bad('update', 'broken zip');
      const way = b.readUInt16LE(at + 10), packed = b.readUInt32LE(at + 20), size = b.readUInt32LE(at + 24), nl = b.readUInt16LE(at + 28), name = b.toString('utf8', at + 46, at + 46 + nl), local = b.readUInt32LE(at + 42);
      if (size > 2e7 || local + 30 > b.length) throw bad('update', 'too big');
      const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), raw = b.subarray(from, from + packed);
      if (from + packed > b.length) throw bad('update', 'broken zip');
      at += 46 + nl + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
      if (name.endsWith('/')) continue;
      const rel = name.replace(/^Diakoptis\//, '');
      if (rel === name || !/^[\w.-]+(\/[\w.-]+)*$/.test(rel) || rel.split('/').some(p => /^\.+$/.test(p))) throw bad('update', 'odd name ' + name.slice(0, 40));
      const body = way === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: 2e7 }) : way === 0 ? Buffer.from(raw) : null;
      if (!body || body.length !== size) throw bad('update', 'broken file ' + rel);
      out.set(rel, body);
    }
    if (!out.size) throw bad('update', 'empty zip');
    return out;
  } catch (e) { throw e?.code === 'update' ? e : bad('update', 'broken zip'); }
}

export class Updater {
  constructor(keep, { version, site = null, dir = root, get = fetch, restart = null, onChange = null } = {}) {
    let home = ''; try { home = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).homepage || ''; } catch {}
    Object.assign(this, { keep, version, site: (site ?? home).replace(/\/+$/, ''), dir, get, found: null, checked: 0, busy: '', state: '', target: '', onChange: onChange || (() => {}) });
    this.restart = restart || (() => spawn(process.execPath, [path.join(dir, 'start.mjs'), '--quiet'], { cwd: dir, detached: true, stdio: 'ignore', windowsHide: true }).unref());
    this.#readResult();
  }
  #stateFile() { return path.join(this.dir, '.update-state.json'); }
  #readResult() {
    const f = this.#stateFile();
    try {
      if (!fs.existsSync(f)) return;
      const st = JSON.parse(fs.readFileSync(f, 'utf8'));
      fs.rmSync(f, { force: true });
      if (!st || Date.now() - (st.at || 0) > 1800000) return;
      if (st.state === 'verified' && st.version === this.version) { this.state = 'verified'; this.target = this.version; }
      else if (st.state === 'rolled_back') { this.state = 'rolled_back'; this.target = st.target || ''; }
      else if (st.state === 'restarting') {
        this.state = st.target && this.version === st.target ? 'verified' : 'rolled_back';
        this.target = st.target || this.version;
      }
    } catch {}
  }
  // A copy that is worked on, or a sealed box, is updated by whoever keeps it.
  get can() { if (!this.site || fs.existsSync(path.join(this.dir, '.git'))) return false; try { fs.accessSync(path.join(this.dir, 'src'), fs.constants.W_OK); return true; } catch { return false; } }
  get view() { return { can: this.can, auto: !!this.keep.d.prefs.updates, found: this.found && { version: this.found.version, notes: this.found.notes }, checked: this.checked, busy: this.busy, state: this.state, target: this.target }; }
  async #fetch(p, most) {
    const r = await this.get(`${this.site}/${p}`, { signal: AbortSignal.timeout(60000), redirect: 'error', cache: 'no-store' }).catch(() => null);
    if (!r?.ok) throw bad('offline', 'no answer');
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > most) throw bad('update', 'too big'); return b;
  }
  async check() {
    if (!this.site) throw bad('unsupported');
    let v; try { v = JSON.parse((await this.#fetch('version.json', 20000)).toString()); } catch (e) { throw e.code ? e : bad('update', 'no version'); }
    if (!/^\d+\.\d+\.\d+$/.test(v?.version) || !/^[0-9a-f]{64}$/.test(v.sha256) || !/^download\/[\w.-]+\.zip$/.test(v.file)) throw bad('update', 'no version');
    this.checked = Date.now();
    this.found = newer(v.version, this.version) ? { version: v.version, file: v.file, sha256: v.sha256, notes: Array.isArray(v.notes) ? v.notes.slice(0, 2).map(x => String(x).slice(0, 300)) : null } : null;
    return this.view;
  }
  // Once a day, only when allowed. Says so when there is something new.
  async daily() { if (!this.keep.d.prefs.updates || Date.now() - this.checked < 864e5) return false; const had = this.found?.version; try { await this.check(); } catch { this.checked = Date.now() - 864e5 + 36e5; } return !!this.found && this.found.version !== had; }
  async apply() {
    if (this.busy) throw bad('busy2');
    if (!this.can) throw bad('unsupported', 'updated by hand');
    this.busy = 'load'; this.state = 'downloading'; this.target = this.found?.version || ''; this.onChange();
    let restarting = false;
    try {
      await this.check(); if (!this.found) throw bad('newest');
      const f = this.found; this.target = f.version; this.onChange();
      const b = await this.#fetch(f.file, 4e7);
      if (crypto.createHash('sha256').update(b).digest('hex') !== f.sha256) throw bad('update', 'the file is not the right one');
      const files = unzip(b); for (const need of ['package.json', 'start.mjs', 'src/server.mjs', 'web/index.html']) if (!files.has(need)) throw bad('update', 'missing ' + need);
      if (JSON.parse(files.get('package.json').toString()).version !== f.version) throw bad('update', 'other version');
      // Everything is verified. A copy of the version that works waits in .old, then only the files that differ are written:
      // the antivirus may hold a file that did not even change, and that must not stop a new version.
      this.state = 'downloaded'; this.busy = 'place'; this.onChange();
      const old = path.join(this.dir, '.old'), at = (...n) => path.join(this.dir, ...n), tops = [...new Set([...files.keys()].map(n => n.split('/')[0]))], is = (p, body) => { try { return fs.readFileSync(p).equals(body); } catch { return false; } };
      const names = (d, pre) => fs.existsSync(d) ? fs.statSync(d).isDirectory() ? fs.readdirSync(d).flatMap(n => names(path.join(d, n), `${pre}/${n}`)) : [pre] : [];
      const fresh = [...files].filter(([n, body]) => !is(at(...n.split('/')), body)), gone = tops.flatMap(t => names(at(t), t)).filter(n => !files.has(n)), done = [];
      for (const d of ['.next', '.old']) fs.rmSync(at(d), { recursive: true, force: true, maxRetries: 3 });
      try {
        for (const n of [...fresh.map(x => x[0]), ...gone]) { const p = at(...n.split('/')); if (fs.existsSync(p)) fs.closeSync(fs.openSync(p, 'r+')); }
        fs.mkdirSync(old); for (const t of tops) if (fs.existsSync(at(t))) fs.cpSync(at(t), path.join(old, t), { recursive: true });
        for (const [n, body] of fresh) { const p = at(...n.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); done.push(n); fs.writeFileSync(p, body); if (!is(p, body)) throw bad('update', 'not written ' + n); }
        for (const n of gone) { done.push(n); fs.rmSync(at(...n.split('/')), { force: true }); }
      } catch (e) {
        for (const n of done) { const p = at(...n.split('/')), was = path.join(old, ...n.split('/')); if (!fs.existsSync(was)) fs.rmSync(p, { force: true }); else { const body = fs.readFileSync(was); if (!is(p, body)) fs.writeFileSync(p, body); } }
        fs.rmSync(old, { recursive: true, force: true }); throw bad('update', e.code || e.message);
      }
      // The old files wait in .old. start.mjs throws them away once the new version has answered, or puts them back if it does not.
      try { fs.writeFileSync(this.#stateFile(), JSON.stringify({ state: 'restarting', target: f.version, from: this.version, at: Date.now() })); } catch {}
      this.state = 'restarting'; this.busy = 'restart'; restarting = true; this.onChange();
      setTimeout(() => this.restart(), 300);
      return { version: f.version, state: 'restarting' };
    } catch (e) {
      this.state = 'failed'; this.onChange();
      throw e;
    } finally {
      if (!restarting) this.busy = '';
    }
  }
}
