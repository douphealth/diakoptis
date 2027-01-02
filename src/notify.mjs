// Tells the owner what matters: in-app and browser-native OS notifications on the PC (zero PowerShell, zero registry writes),
// plus encrypted web push to connected phones (and optional ntfy).
import crypto from 'node:crypto';

const xml = s => String(s || '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
export const toastXml = (title, body, link) => `<toast activationType="protocol" launch="${xml(link)}"><visual><binding template="ToastGeneric"><text>${xml(title)}</text><text>${xml(body)}</text></binding></visual></toast>`;

export class Notifier {
  constructor(keep, { link = () => 'http://127.0.0.1:8795/', show = null, onLocal = null, send = globalThis.fetch } = {}) {
    Object.assign(this, { keep, link, show, onLocal, send });
    this.recent = new Map();
    this.last = null;
    this.seq = 0;
  }
  get phone() { const p = this.keep.d.push; return { on: !!p?.on, topic: p?.topic || '', page: p?.topic ? `https://ntfy.sh/${p.topic}` : '' }; }
  setPhone(on, fresh) {
    const p = this.keep.d.push ||= {}; p.on = !!on;
    if (on && (fresh || !p.topic)) p.topic = 'diakoptis-' + crypto.randomBytes(15).toString('hex');
    this.keep.saveNow(); return this.phone;
  }
  // `open` is what leaves the house: never a name of a person or of a device.
  async tell({ type, title, body, open }) {
    const i = this.keep.d.prefs.lang === 'en' ? 1 : 0, t = title[i], b = body?.[i] || '', now = Date.now();
    if (now - (this.recent.get(t) || 0) < 60000) return; this.recent.set(t, now); if (this.recent.size > 50) this.recent.clear();
    const jobs = [];
    if (this.keep.d.prefs.pcNotes !== false) {
      this.last = { id: ++this.seq, type: type || 'info', title: t, body: b, at: now };
      if (this.show) jobs.push(Promise.resolve(this.show(t, b, this.link())));
      if (this.onLocal) jobs.push(Promise.resolve(this.onLocal(this.last)));
    }
    if (this.phone.on) jobs.push(this.post((open || title)[i], type));
    if (this.far) jobs.push(this.far({ type, title, body })); // the owner's own app: sealed, so it may say names
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('note:', r.reason?.message);
  }
  async post(text, type = '') {
    const r = await this.send('https://ntfy.sh/', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: this.phone.topic, title: this.keep.d.prefs.lang === 'en' ? 'Homeswitch' : 'Διακόπτης', message: text, priority: type === 'ask' ? 4 : 3 }) });
    if (!r.ok) throw Object.assign(new Error('push ' + r.status), { code: 'push' }); return true;
  }
}
