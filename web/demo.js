// An invented house, for trying the remote without a router. Nothing here is anybody's real network.
const GB = 1e6, D = (id, kind, name, room, down, today, more = {}) => ({ id, kind, name: Array.isArray(name) ? name : [name, name], room, base: down, today, maker: '', model: '', guess: false, online: true, blocked: false, until: 0, seen: Date.now(), ip: '', wired: false, power: null, fixed: false, self: false, main: false, ...more });
export class Demo {
  constructor(onView) {
    this.onView = onView; const tv = s => ({ way: 'demo', paired: true, state: s }); this.d = [
      D('r', 'router', ['Κεντρικό router', 'Main router'], 'hall', 0, 0, { fixed: true, main: true }),
      D('tv1', 'tv', ['Τηλεόραση Samsung 55″', 'Samsung TV 55″'], 'living', 3100, 6.4 * GB, { power: tv('on'), maker: 'Samsung', model: '55″' }), D('tv2', 'tv', ['Τηλεόραση Xiaomi', 'Xiaomi TV'], 'bedroom', 0, .7 * GB, { power: tv('off'), maker: 'Xiaomi' }), D('box', 'box', 'TV Box', 'living', 2, .2 * GB, { power: tv('on') }),
      D('ps', 'console', 'PlayStation', 'kids', 1850, 9.1 * GB), D('tab', 'tablet', ['Τάμπλετ του Νίκου', 'Nick’s tablet'], 'kids', 420, 2.3 * GB), D('p1', 'phone', ['Κινητό της Άννας', 'Anna’s phone'], 'hall', 64, 1.1 * GB), D('p2', 'phone', ['Κινητό του Γιώργου', 'George’s phone'], 'bedroom', 9, .8 * GB),
      D('pc', 'computer', ['Αυτός ο υπολογιστής', 'This computer'], 'office', 190, 3.2 * GB, { self: true, fixed: true }), D('pr', 'printer', ['Εκτυπωτής HP', 'HP printer'], 'office', 0, .01 * GB, { maker: 'HP' }), D('sp', 'speaker', ['Ηχείο κουζίνας', 'Kitchen speaker'], 'kitchen', 38, .3 * GB), D('plug', 'thing', ['Έξυπνη πρίζα', 'Smart plug'], 'kitchen', 1, .002 * GB), D('cam', 'camera', ['Κάμερα εισόδου', 'Front door camera'], 'hall', 120, 1.6 * GB),
      D('old', 'phone', ['Κινητό φίλου', 'A friend’s phone'], 'hall', 0, 0, { online: false, seen: Date.now() - 864e5 * 2 }) ];
    this.#tick(); setInterval(() => this.#tick(), 2000);
  }
  #tick() { const now = Date.now(); for (const d of this.d) { if (d.blocked && d.until && d.until <= now) { d.blocked = false; d.online = true; d.until = 0; } const run = d.online && !d.blocked && d.power?.state !== 'off'; d.down = run ? Math.max(0, Math.round(d.base * (.55 + Math.random() * .9))) : d.online && !d.blocked ? 1 : 0; d.up = Math.round(d.down * .06); d.today += (d.down + d.up) * 2; } this.#show(); }
  #show() { this.onView({ v: 1, demo: true, local: true, scanning: false, router: { found: true, ready: true, need: null, error: null, name: '', kind: '', flow: true, behind: false, between: '', canBlock: true }, devices: this.d.map(d => ({ ...d, name: [...d.name], power: d.power && { ...d.power } })), mine: null, down: this.d.reduce((s, d) => s + d.down, 0), up: this.d.reduce((s, d) => s + d.up, 0), at: Date.now(), phone: { on: false, link: null } }); }
  async act(a, b = {}) {
    await new Promise(r => setTimeout(r, 380)); const some = (b.ids || [b.id]).map(i => this.d.find(d => d.id === i)).filter(d => d && !d.fixed);
    if (a === 'net' || a === 'close') { const on = a === 'net' && b.on; if (!some.length) throw { error: 'self' }; for (const d of some) { if (a === 'close' && d.power) d.power.state = 'off'; d.blocked = !on; d.online = on; d.until = !on && b.minutes ? Date.now() + b.minutes * 60000 : 0; d.seen = Date.now(); } }
    if (a === 'power') for (const d of some) { d.power.state = b.on ? 'on' : 'off'; if (b.on) { d.blocked = false; d.online = true; d.base ||= 1400; } }
    if (a === 'edit') for (const d of [this.d.find(x => x.id === b.id)]) { if (b.name) d.name = [b.name, b.name]; if (b.kind) d.kind = b.kind; if (b.room) d.room = b.room; }
    if (['login', 'forget', 'phone', 'pairStart', 'pairCode'].includes(a)) throw { error: 'demo' }; this.#tick(); return true;
  }
}
