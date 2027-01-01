// Tells the owner what matters: a small Windows message, and to the phone only if the owner switched that on.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const xml = s => String(s || '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
// The text travels through the input, never inside the command.
const SCRIPT = `$ErrorActionPreference='Stop'
$x=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))
$k='HKCU:\\Software\\Classes\\AppUserModelId\\Diakoptis'
if(-not (Test-Path $k)){New-Item $k -Force|Out-Null}
New-ItemProperty $k -Name DisplayName -Value (-join [char[]](0x394,0x3B9,0x3B1,0x3BA,0x3CC,0x3C0,0x3C4,0x3B7,0x3C2)) -Force|Out-Null
if($env:DIAKOPTIS_ICON){New-ItemProperty $k -Name IconUri -Value $env:DIAKOPTIS_ICON -Force|Out-Null}
[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]|Out-Null
[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime]|Out-Null
$d=New-Object Windows.Data.Xml.Dom.XmlDocument;$d.LoadXml($x)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Diakoptis').Show([Windows.UI.Notifications.ToastNotification]::new($d))`;
const ICON = fileURLToPath(new URL('../icon.ico', import.meta.url));
export const toastXml = (title, body, link) => `<toast activationType="protocol" launch="${xml(link)}"><visual><binding template="ToastGeneric"><text>${xml(title)}</text><text>${xml(body)}</text></binding></visual></toast>`;
const toast = (title, body, link) => new Promise((ok, no) => {
  if (process.platform !== 'win32') return ok(false);
  const c = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true, timeout: 20000, env: { ...process.env, DIAKOPTIS_ICON: fs.existsSync(ICON) ? ICON : '' } }, e => e ? no(e) : ok(true));
  c.stdin.on('error', () => {}); c.stdin.end(Buffer.from(toastXml(title, body, link), 'utf8').toString('base64'));
});

export class Notifier {
  constructor(keep, { link = () => 'http://127.0.0.1:8795/', show = toast, send = globalThis.fetch } = {}) { Object.assign(this, { keep, link, show, send }); this.recent = new Map(); }
  get phone() { const p = this.keep.d.push; return { on: !!p?.on, topic: p?.topic || '', page: p?.topic ? `https://ntfy.sh/${p.topic}` : '' }; }
  setPhone(on, fresh) {
    const p = this.keep.d.push ||= {}; p.on = !!on;
    if (on && (fresh || !p.topic)) p.topic = 'diakoptis-' + crypto.randomBytes(15).toString('hex');
    this.keep.saveNow(); return this.phone;
  }
  // `open` is what leaves the house: never a name of a person or of a device.
  async tell({ type, title, body, open }) {
    const i = this.keep.d.prefs.lang === 'en' ? 1 : 0, t = title[i], now = Date.now();
    if (now - (this.recent.get(t) || 0) < 60000) return; this.recent.set(t, now); if (this.recent.size > 50) this.recent.clear();
    const jobs = [];
    if (this.keep.d.prefs.pcNotes !== false) jobs.push(this.show(t, body?.[i] || '', this.link()));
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
