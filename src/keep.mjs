// Everything the app remembers stays in one folder of this computer's user.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeCert } from './tv/cert.mjs';
import { cleanLimit } from './family.mjs';
import { cleanRooms, firstRooms } from '../web/rooms.js';

export const DEFAULT_SCENES = () => ([
  { id: 'open-all', builtin: true, name: ['Όλα ανοιχτά', 'All online'], desc: ['Ανοίγει ξανά όλες τις συσκευές', 'Restore internet to all devices'], icon: 'sun', color: 'sea', mode: 'open', target: { all: true }, minutes: 0, shutTvs: false },
  { id: 'study', builtin: true, name: ['Διάβασμα', 'Study time'], desc: ['Κλείνει TV, παιχνίδια & τάμπλετ για 2 ώρες', 'Pause TVs, games & tablets for 2h'], icon: 'book', color: 'gold', mode: 'cut', target: { kinds: ['tv', 'box', 'console', 'tablet'] }, minutes: 120, shutTvs: true },
  { id: 'dinner', builtin: true, name: ['Τραπέζι', 'Dinner'], desc: ['Κλείνει κινητά, TV & παιχνίδια για 1 ώρα', 'Pause phones, TVs & games for 1h'], icon: 'utensils', color: 'brick', mode: 'cut', target: { kinds: ['phone', 'tablet', 'tv', 'box', 'console'] }, minutes: 60, shutTvs: true },
  { id: 'bedtime', builtin: true, name: ['Καληνύχτα', 'Goodnight'], desc: ['Κλείνει όλα εκτός προστατευμένων ως 07:00', 'Quiet house until 07:00 (keeps protected)'], icon: 'moon', color: 'indigo', mode: 'cut', target: { all: true }, untilHour: 7, minutes: 0, shutTvs: true },
]);

export class Keep {
  constructor(dir = process.env.HOME_REMOTE_DATA || path.join(os.homedir(), '.home-remote')) {
    this.dir = dir; this.file = path.join(dir, 'home.json'); fs.mkdirSync(dir, { recursive: true });
    let d = null; for (const f of [this.file, this.file + '.old']) { try { d = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch {} }
    this.d = Object.assign({
      devices: {}, until: {}, usage: {}, tv: {},
      phoneKey: crypto.randomBytes(16).toString('base64url'), phone: false,
      people: [], scenes: null, schedules: [], schedCut: {}, log: [],
      prefs: {},
    }, d || {});
    if (!Array.isArray(this.d.people)) this.d.people = [];
    if (!Array.isArray(this.d.scenes) || !this.d.scenes.length) this.d.scenes = DEFAULT_SCENES();
    if (!Array.isArray(this.d.schedules)) this.d.schedules = [];
    this.d.rooms = cleanRooms(this.d.rooms) || firstRooms();
    if (!this.d.schedCut || typeof this.d.schedCut !== 'object') this.d.schedCut = {};
    if (!Array.isArray(this.d.log)) this.d.log = [];
    for (const k of ['held', 'release', 'knows']) if (!this.d[k] || typeof this.d[k] !== 'object') this.d[k] = {}; // closed until opened from here · still to be opened · routers whose people we know
    for (const k of ['over', 'spots']) if (!this.d[k] || typeof this.d[k] !== 'object') this.d[k] = {}; // opened by hand in spite of a schedule · Wi-Fi points that went off
    this.d.prefs = Object.assign({ theme: 'auto', manualRouter: '', manualMesh: '', alertNewDevices: true, guardNewDevices: false, pcNotes: true, guideDone: false, updates: false }, this.d.prefs || {});
    if (!this.d.remote) { this.d.remote = { ...makeCert('Home Remote'), device: crypto.randomUUID() }; this.save(); }
  }
  // Things that only count along (minutes, last seen) may wait a minute; what the owner did is written at once. Nothing new, nothing written.
  save(ms = 400) { const at = Date.now() + ms; if (this.t && this.due <= at) return; clearTimeout(this.t); this.due = at; this.t = setTimeout(() => this.saveNow(), ms); this.t.unref?.(); }
  saveNow() { clearTimeout(this.t); this.t = null; try { const n = this.file + '.new', text = JSON.stringify(this.d); if (text === this.saved) return; fs.writeFileSync(n, text); this.saved = text; if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.old'); fs.renameSync(n, this.file); } catch (e) { console.error('could not save:', e.message); } }
  dev(m) { return this.d.devices[m] ||= {}; }

  // Safe backup export: strips ALL passwords (primary & mesh), private keys, certificates, and phone tokens.
  exportSafe() {
    const devices = {};
    for (const [m, k] of Object.entries(this.d.devices || {})) {
      const o = {};
      if (k.name) o.name = k.name;
      if (k.kind) o.kind = k.kind;
      if (k.room) o.room = k.room;
      if (k.owner) o.owner = k.owner;
      if (k.sorted) o.sorted = true;
      if (k.uncounted) o.uncounted = true;
      if (k.protected) o.protected = true;
      if (k.note) o.note = k.note;
      if (Object.keys(o).length) devices[m] = o;
    }
    return {
      v: 2,
      exportedAt: Date.now(),
      devices,
      rooms: this.d.rooms,
      people: this.d.people, tasks: this.d.tasks,
      scenes: this.d.scenes,
      schedules: this.d.schedules.map(({ overrides, ...s }) => s),
      prefs: { theme: this.d.prefs.theme, alertNewDevices: this.d.prefs.alertNewDevices, guardNewDevices: !!this.d.prefs.guardNewDevices },
    };
  }

  importSafe(data) {
    if (!data || typeof data !== 'object') throw Object.assign(new Error('invalid backup'), { code: 'invalid' });
    if (data.devices && typeof data.devices === 'object') {
      for (const [m, k] of Object.entries(data.devices)) {
        if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(m) || !k || typeof k !== 'object') continue;
        const d = this.dev(m.toUpperCase());
        if (typeof k.name === 'string') d.name = k.name.trim().slice(0, 40) || undefined;
        if (typeof k.kind === 'string') d.kind = k.kind.slice(0, 12);
        if (typeof k.room === 'string') d.room = k.room.slice(0, 12);
        if (typeof k.owner === 'string') d.owner = k.owner.slice(0, 32) || undefined;
        if (k.sorted === true) d.sorted = true;
        if (k.uncounted === true) d.uncounted = true;
        if (typeof k.protected === 'boolean') d.protected = k.protected;
        if (typeof k.note === 'string') d.note = k.note.trim().slice(0, 120) || undefined;
      }
    }
    this.d.rooms = cleanRooms(data.rooms) || this.d.rooms;
    if (Array.isArray(data.people)) {
      this.d.people = data.people.slice(0, 20).filter(p => p && p.id && p.name).map(p => ({
        id: String(p.id).slice(0, 32), name: String(p.name).trim().slice(0, 30),
        color: String(p.color || 'gold').slice(0, 16), icon: String(p.icon || 'user').slice(0, 16),
        kid: !!p.kid, limit: cleanLimit(p.limit),
      }));
    }
    if (Array.isArray(data.tasks)) this.d.tasks = data.tasks.slice(0, 100).filter(x => x?.name && /^t-[0-9a-f]{8}$/.test(x.id) && this.d.people.some(p => p.id === x.pid) && Number(x.minutes) > 0).map(x => ({ id: x.id, pid: x.pid, name: String(x.name).trim().slice(0, 40), minutes: Math.min(180, Math.round(Number(x.minutes))) }));
    if (Array.isArray(data.scenes) && data.scenes.length) {
      this.d.scenes = data.scenes.slice(0, 16).filter(s => s && s.id && s.name).map(s => ({
        id: String(s.id).slice(0, 32), builtin: !!s.builtin,
        name: Array.isArray(s.name) ? s.name.slice(0, 2).map(x => String(x).slice(0, 36)) : [String(s.name).slice(0, 36), String(s.name).slice(0, 36)],
        desc: Array.isArray(s.desc) ? s.desc.slice(0, 2).map(x => String(x).slice(0, 80)) : undefined,
        icon: String(s.icon || 'zap').slice(0, 20), color: String(s.color || 'brick').slice(0, 16),
        mode: s.mode === 'open' ? 'open' : 'cut', target: s.target && typeof s.target === 'object' ? s.target : { all: true },
        minutes: Math.max(0, Math.min(1440, Number(s.minutes) || 0)),
        untilHour: s.untilHour != null && s.untilHour !== '' ? Math.max(0, Math.min(23, Number(s.untilHour))) : undefined,
        shutTvs: !!s.shutTvs,
      }));
    }
    if (Array.isArray(data.schedules)) {
      this.d.schedules = data.schedules.slice(0, 24).filter(s => s && s.id && s.start && s.end).map(s => ({
        id: String(s.id).slice(0, 32), name: String(s.name || 'Πρόγραμμα').slice(0, 40), enabled: !!s.enabled,
        days: Array.isArray(s.days) ? s.days.map(Number).filter(n => n >= 0 && n <= 6) : [0, 1, 2, 3, 4, 5, 6],
        start: String(s.start).slice(0, 5), end: String(s.end).slice(0, 5),
        target: s.target && typeof s.target === 'object' ? s.target : { all: true },
        shutTvs: !!s.shutTvs,
      }));
    }
    if (data.prefs && typeof data.prefs === 'object') {
      if (['auto', 'day', 'night'].includes(data.prefs.theme)) this.d.prefs.theme = data.prefs.theme;
      if (typeof data.prefs.alertNewDevices === 'boolean') this.d.prefs.alertNewDevices = data.prefs.alertNewDevices;
      if (typeof data.prefs.guardNewDevices === 'boolean') this.d.prefs.guardNewDevices = data.prefs.guardNewDevices;
    }
    this.saveNow();
    return true;
  }

  // Router passwords are encrypted locally with AES-256-GCM using a per-user key stored outside home.json (.vault).
  // Works on Windows, macOS and Linux with zero PowerShell subprocesses.
  #vaultKey(create = false) {
    const f = path.join(this.dir, '.vault');
    try {
      const k = Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'base64');
      if (k.length === 32) return k;
    } catch {}
    if (!create) return null;
    const k = crypto.randomBytes(32);
    try { fs.writeFileSync(f, k.toString('base64'), { mode: 0o600 }); } catch { fs.writeFileSync(f, k.toString('base64')); }
    return k;
  }
  async #seal(field, p) {
    if (!p) { delete this.d[field]; this.saveNow(); return true; }
    const key = this.#vaultKey(true), iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([c.update(String(p), 'utf8'), c.final()]), tag = c.getAuthTag();
    this.d[field] = `v2:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
    this.saveNow(); return true;
  }
  async #unseal(field) {
    const raw = this.d[field];
    if (!raw || typeof raw !== 'string' || !raw.startsWith('v2:')) return null;
    try {
      const key = this.#vaultKey(false); if (!key) return null;
      const [, iv, tag, ct] = raw.split(':');
      const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
      d.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8') || null;
    } catch { return null; }
  }
  setPassword(p) { return this.#seal('sealed', p); }
  password() { return this.#unseal('sealed'); }
  setMeshPassword(p) { return this.#seal('sealedMesh', p); }
  meshPassword() { return this.#unseal('sealedMesh'); }
}
