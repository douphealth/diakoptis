// The living picture: the house cut open, every device in its room, interactive room tags, beads of light running from the router, and night fireflies.
import { DRAW, ROOMS, ROOM_ORDER, SPARE } from './draw.js';

const RW = 260, RH = 190, T = 12;
const SIX = ROOM_ORDER.map(id => ({ id, look: id }));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class House {
  constructor(el, { onPick, onRoom, label, roomLabel }) {
    this.el = el; this.onPick = onPick; this.onRoom = onRoom; this.label = label; this.roomLabel = roomLabel || (r => r);
    el.innerHTML = '<div class="scene"></div><canvas aria-hidden="true"></canvas>';
    this.scene = el.firstChild; this.canvas = el.lastChild; this.g = this.canvas.getContext('2d');
    this.beads = []; this.flies = Array.from({ length: 10 }, (_, i) => ({ ph: i * 1.9, x: (i % 2 ? 0.08 + i * 0.03 : 0.72 + (i % 4) * 0.07), y: 0.72 + (i % 3) * 0.08, sp: 0.6 + (i % 4) * 0.25 }));
    this.rooms = SIX; this.spots = new Map(); this.shown = ''; this.anyOnline = true;
    this.scene.addEventListener('click', e => {
      const d = e.target.closest('[data-id]');
      if (d) { this.onPick(d.dataset.id, d); return; }
      const rm = e.target.closest('[data-room-btn]');
      if (rm && this.onRoom) this.onRoom(rm.dataset.roomBtn, rm);
    });
    this.scene.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const d = e.target.closest('[data-id]');
        if (d) { e.preventDefault(); this.onPick(d.dataset.id, d); return; }
        const rm = e.target.closest('[data-room-btn]');
        if (rm && this.onRoom) { e.preventDefault(); this.onRoom(rm.dataset.roomBtn, rm); }
      }
    });
    new ResizeObserver(() => { if (this.last) this.set(this.last); }).observe(el);
    // The lights run only while someone looks at the house: not behind an open sheet, not when scrolled away, not in a hidden tab.
    this.seen = true; new IntersectionObserver(l => { const on = l.at(-1).isIntersecting; if (on !== this.seen) { this.seen = on; this.#run(); } }).observe(el);
    const sheet = document.querySelector('#sheet'); if (sheet) new MutationObserver(() => this.#run()).observe(sheet, { attributes: true, attributeFilter: ['open'] });
    document.addEventListener('visibilitychange', () => this.#run()); calm.addEventListener?.('change', () => this.#run());
    this.#run();
  }
  #plan() {
    const w = this.el.clientWidth, h = this.el.clientHeight || w;
    const n = this.rooms.length, cols = w / h > .92 && n > 4 ? 3 : 2, rows = Math.ceil(n / cols);
    const bw = cols * RW + (cols + 1) * T, bh = rows * RH + (rows + 1) * T;
    const roof = cols === 3 ? 170 : 158, side = cols === 3 ? 90 : 34;
    return { cols, rows, bw, bh, roof, side, W: bw + side * 2, H: roof + bh + 66 + (cols === 3 ? 46 : 30), x: side, y: roof + (cols === 3 ? 46 : 30) };
  }
  static place(list, all = SIX) {
    // Televisions on the wall, machines on desks, small things wherever there is a free spot.
    const out = [], by = {}, look = Object.fromEntries(all.map(r => [r.id, r.look]));
    for (const d of list) (by[look[d.room] ? d.room : all.at(-1).id] ||= []).push(d);
    const rank = { tv: 0, computer: 1, printer: 2, box: 3, console: 4 };
    for (const [room, ds] of Object.entries(by)) {
      const R = ROOMS[look[room]], free = { tv: [...R.tv], desk: [...R.desk], small: [...R.small] }, used = [];
      let more = 0;
      const clear = (p, w) => used.every(u => Math.abs(u[0] - p[0]) >= (u[2] + w) / 2 - 3 || Math.abs(u[1] - p[1]) > 30);
      for (const d of [...ds].sort((a, b) => (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9))) {
        const w = (DRAW[d.art] || DRAW[d.kind] || DRAW.unknown).w * (d.kind === 'router' ? .66 : 1);
        const ways = d.kind === 'tv' ? ['tv'] : ['computer', 'printer'].includes(d.kind) ? ['desk', 'small'] : ['small', 'desk'];
        let got = null;
        for (const k of ways) { const i = free[k].findIndex(p => clear(p, w)); if (i >= 0) { got = free[k].splice(i, 1)[0]; break; } }
        if (!got) { more++; continue; }
        used.push([...got, w]); out.push({ d, room, x: got[0], y: got[1] });
      }
      if (more) out.push({ room, more });
    }
    return out;
  }
  #sky(p) {
    const { W, H, y, bh } = p, g = y + bh;
    const star = n => { let o = '', s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) o += `<circle class="star" style="animation-delay:${(rnd() * 5).toFixed(1)}s" cx="${(rnd() * (W + 400) - 200).toFixed(0)}" cy="${(rnd() * y * 1.5 - 60).toFixed(0)}" r="${(rnd() * 1.4 + .6).toFixed(1)}"/>`; return o; };
    const tree = (x, s, c) => `<g transform="translate(${x} ${g + 8}) scale(${s})"><path d="M-6 0q4-50 0-92h12q-4 44 2 92z" fill="#5a3a26"/><path class="tree${c}" d="M0-214c30 0 52 24 48 50 20 12 22 46-2 58-12 26-52 30-70 12-28 4-46-24-32-46-12-32 14-56 34-54 4-12 12-20 22-20z"/><path class="treelight" d="M-6-204c-16 4-22 18-22 26M-34-150c-10 8-10 22-4 30M12-190c12 2 18 12 18 20" stroke-width="7" fill="none" stroke-linecap="round"/></g>`;
    return `<g class="stars">${star(72)}</g>
    <g class="moon"><circle class="moon-halo" cx="${W - 70}" cy="58" r="56"/><circle cx="${W - 70}" cy="58" r="30"/><circle class="crater" cx="${W - 80}" cy="52" r="6"/><circle class="crater" cx="${W - 60}" cy="68" r="4"/></g>
    <g class="clouds"><path d="M${W * .06} 74q4-20 26-18 10-20 34-14 22-8 32 12 22 0 24 20z"/><path d="M${W * .66} 34q4-14 20-12 8-14 26-10 16-6 24 8 16 0 18 14z"/></g>
    <path class="hill1" d="M-1800 ${g - 50}L-400 ${g - 70}q180-120 420-40t420-30 420 20 500-30L${W + 1800} ${g - 80}V${H + 300}H-1800z"/>
    <path class="hill2" d="M-1800 ${g - 14}L-400 ${g - 10}q220-70 460-20t460-14 460 4 300-10L${W + 1800} ${g - 20}V${H + 300}H-1800z"/>
    ${tree(-30, 1.05, 1)}${tree(W + 14, 1.2, 2)}${p.cols === 3 ? tree(34, .7, 2) + tree(W - 30, .72, 1) : ''}
    <path class="lawn" d="M-1800 ${g + 4}H-400q300-14 ${W / 2 + 400} -6t${W / 2 + 400} 6H${W + 1800}V${H + 400}H-1800z"/>
    <path class="path" d="M${W / 2 - 40} ${g + 8}h80l70 ${H}H${W / 2 - 110}z"/>`;
  }
  #roof(p) {
    const { x, y, bw, roof, cols } = p, m = x + bw / 2, top = y - roof, l = x - 26, R = x + bw + 26, slope = roof / (bw / 2 + 26); let tiles = '';
    for (let i = 1; i < 8; i++) { const yy = top + roof * i / 8, half = (yy - top) / slope; let s = `M${(m - half).toFixed(1)} ${yy}`; const n = Math.round(half / 13); for (let k = 0; k < n * 2; k++) s += `q${(half / n / 2).toFixed(2)} 9 ${(half / n).toFixed(2)} 0`; tiles += `<path d="${s}" fill="none" stroke="#7c2f1f" stroke-width="2.3" opacity=".5"/>`; }
    const aw = cols === 3 ? 136 : 114, ah = cols === 3 ? 98 : 90, ay = y - 8;
    return `<g class="chimney"><path d="M${m + bw * .24} ${top + roof * .16}h34v${roof * .5}h-34z" fill="#a9604d"/><path d="M${m + bw * .24 - 5} ${top + roof * .1}h44v11h-44z" fill="#c98a6d"/></g>
    <path d="M${l} ${y}L${m} ${top}L${R} ${y}z" fill="#b8553b"/><path d="M${m} ${top}L${R} ${y}H${m}z" fill="#000" opacity=".09"/>${tiles}
    <path d="M${l - 8} ${y + 4}L${m} ${top - 3}L${R + 8} ${y + 4}" fill="none" stroke="#8f3d29" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M${l - 8} ${y + 1}L${m} ${top - 6}" fill="none" stroke="#e08a63" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <path d="M${m - aw / 2 - 9} ${ay + 2}v${-ah * .5}a${aw / 2 + 9} ${ah * .62} 0 0 1 ${aw + 18} 0v${ah * .5}z" fill="#f1e3c8"/>
    <path d="M${m - aw / 2} ${ay}v${-ah * .5}a${aw / 2} ${ah * .55} 0 0 1 ${aw} 0v${ah * .5}z" fill="#5a3320"/>
    <path d="M${m - aw / 2} ${ay - 26}h${aw}v26h-${aw}z" fill="#7d4c2c"/>
    <path d="M${m - aw / 2} ${ay - 26}h${aw}" stroke="#b28047" stroke-width="4"/>
    <ellipse class="routerglow" cx="${m}" cy="${ay - 48}" rx="${aw * .58}" ry="${ah * .56}"/>`;
  }
  #html(list) {
    const p = this.p = this.#plan(), { x, y, bw, bh, cols, rows, W } = p;
    this.el.style.setProperty('--house-ar', `${W}/${p.H + 98}`);
    // The six rooms everyone starts with keep their well-known places; a house with rooms of its own follows the order of the owner.
    const first = this.rooms.length === 6 && SIX.every(r => this.rooms.some(x => x.id === r.id && x.look === r.look)), order = first ? (cols === 3 ? ROOM_ORDER : ['bedroom', 'kids', 'kitchen', 'office', 'living', 'hall']) : this.rooms.map(r => r.id), look = Object.fromEntries(this.rooms.map(r => [r.id, r.look]));
    const cell = i => [x + T + (i % cols) * (RW + T), y + T + Math.floor(i / cols) * (RH + T)], at = id => { const i = order.indexOf(id); return [x + T + (i % cols) * (RW + T), y + T + Math.floor(i / cols) * (RH + T)]; };
    const router = list.find(d => d.kind === 'router' && d.fixed && d.main !== false) || list.find(d => d.kind === 'router');
    const placed = House.place(list.filter(d => d !== router), this.rooms);
    this.spots.clear(); const mid = x + bw / 2, ry = y - 34; this.source = [mid, ry - 40];

    const dev = (d, X, Y, s = 1) => {
      const a = DRAW[d.art] || DRAW[d.kind] || DRAW.unknown;
      const hit = Math.max(50, a.w * s + 10), hh = Math.max(54, a.h * s + 10);
      this.spots.set(d.id, [X, Y - a.h * s / 2]);
      const bx = Math.round(a.w / 2 - 2), by = Math.round(-a.h - 2);
      const badges = d.kind === 'router' ? '' :
        `<g class="b-cut" transform="translate(${bx} ${by})"><circle r="9.5" fill="#c94a34" stroke="#fff4d8" stroke-width="2"/><path d="M-4-4L4 4M4-4L-4 4" stroke="#fff8e8" stroke-width="2.2" stroke-linecap="round"/></g>` +
        `<g class="b-tm" transform="translate(${-bx} ${by})"><circle r="8.5" fill="#f0a93a" stroke="#fff4d8" stroke-width="1.8"/><path d="M0-4v4l3 1.5" fill="none" stroke="#2b1d14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>` +
        `<g class="b-sh" transform="translate(${-bx} ${by})"><circle r="8" fill="#2d7a78" stroke="#fff4d8" stroke-width="1.6"/><path d="M0-4.2L3.5-2.6v2.5c0 2.3-1.5 3.9-3.5 4.7-2-.8-3.5-2.4-3.5-4.7v-2.5z" fill="#fff8e8"/></g>`;
      return `<g class="dev k-${d.kind}" data-id="${d.id}" role="button" tabindex="0" transform="translate(${X} ${Y}) scale(${s})"><ellipse class="spill" cx="0" cy="${-a.h / 2}" rx="${a.w * 1.18}" ry="${a.h * 1.18}"/><ellipse class="halo" cx="0" cy="${-a.h / 2}" rx="${a.w / 2 + 10}" ry="${a.h / 2 + 10}"/>${a.s()}${badges}<rect class="hit" x="${-hit / 2 / s}" y="${(-a.h * s / 2 - hh / 2) / s}" width="${hit / s}" height="${hh / s}"/><title></title></g>`;
    };

    let rooms = '', lids = '', devs = '', labels = '';
    for (const id of order) {
      const [X, Y] = at(id);
      rooms += `<g transform="translate(${X} ${Y})"><svg width="${RW}" height="${RH}" viewBox="0 0 ${RW} ${RH}">${ROOMS[look[id]].back()}</svg></g>`;
      lids += `<rect class="lid" data-room="${id}" x="${X}" y="${Y}" width="${RW}" height="${RH}"/>`;
      labels += `<g class="rm-tag" data-room-btn="${id}" role="button" tabindex="0" transform="translate(${X + 8} ${Y + 8})"><rect height="23" rx="11.5" width="96"/><circle class="rm-dot" cx="11" cy="11.5" r="3.8"/><text x="20" y="15.5">${esc(this.roomLabel(id))}</text></g>`;
    }
    for (let i = order.length, n = 0; i < cols * rows; i++, n++) { const [X, Y] = cell(i); rooms += `<g transform="translate(${X} ${Y})"><svg width="${RW}" height="${RH}" viewBox="0 0 ${RW} ${RH}">${SPARE[n % SPARE.length]()}</svg></g>`; lids += `<rect class="lid" x="${X}" y="${Y}" width="${RW}" height="${RH}"/>`; }
    for (const q of placed) {
      const [X, Y] = at(q.room);
      if (q.more) devs += `<g class="more" transform="translate(${X + RW - 24} ${Y + 24})"><circle r="17"/><text y="6" text-anchor="middle">+${q.more}</text></g>`;
      else devs += dev(q.d, X + q.x, Y + q.y, q.d.kind === 'tv' && look[q.room] === 'living' && q.x > 100 ? 1.13 : q.d.kind === 'phone' ? .92 : q.d.kind === 'router' ? .66 : 1);
    }
    const view = `0 0 ${W} ${p.H}`, stem = Array.from({ length: rows }, (_, i) => `<rect x="${x - 7}" y="${y + T + (i + 1) * (RH + T) - T}" width="${bw + 14}" height="${T}" rx="3" fill="#e2cfa9"/>`).join('');
    return `<svg viewBox="${view}" preserveAspectRatio="xMidYMax meet" role="group"><defs>
      <radialGradient id="warm"><stop offset="0" stop-color="#ffd98a" stop-opacity=".88"/><stop offset=".45" stop-color="#ffb84d" stop-opacity=".32"/><stop offset="1" stop-color="#ffb84d" stop-opacity="0"/></radialGradient>
      <radialGradient id="cool"><stop offset="0" stop-color="#bfeaf2" stop-opacity=".82"/><stop offset=".5" stop-color="#7cc4d8" stop-opacity=".28"/><stop offset="1" stop-color="#7cc4d8" stop-opacity="0"/></radialGradient>
      <radialGradient id="mhalo"><stop offset="0" stop-color="#ffdf8e" stop-opacity=".4"/><stop offset="1" stop-color="#ffdf8e" stop-opacity="0"/></radialGradient>
      <filter id="hshadow" x="-5%" y="-3%" width="110%" height="110%"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-color="#06101c" flood-opacity=".32"/></filter>
    </defs>${this.#sky(p)}
    <g filter="url(#hshadow)"><path d="M${x} ${y}h${bw}v${bh}h${-bw}z" fill="#f1e3c8"/></g>
    <path d="M${x} ${y}h8v${bh}h-8z" fill="#fff" opacity=".45"/><path d="M${x + bw - 8} ${y}h8v${bh}h-8z" fill="#000" opacity=".1"/>
    ${rooms}${lids}${stem}${this.#roof(p)}${router ? dev(router, mid, ry + 6, 1.15) : ''}${devs}${labels}
    <g class="bushes">${[[x - 20, 1], [x + 34, .74], [x + bw + 16, 1.08], [x + bw - 40, .7]].map(([a, s]) => `<path transform="translate(${a} ${y + bh + 10}) scale(${s})" d="M-44 0q-8-26 14-30 4-22 28-18 20-12 32 8 24 2 20 26 6 8-2 14z"/>`).join('')}</g></svg>`;
  }
  set(list, rooms) {
    this.last = list; if (rooms?.length) this.rooms = rooms;
    const known = new Set(this.rooms.map(r => r.id)), spare = this.rooms.at(-1).id, sig = this.el.clientWidth + 'x' + this.el.clientHeight + this.rooms.map(r => r.id + r.look).join() + list.map(d => d.id + d.kind + d.room + (d.art || '')).join();
    if (sig !== this.shown) {
      this.shown = sig;
      const f = this.scene.contains(document.activeElement) && document.activeElement.dataset, at = f && (f.id ? `[data-id="${f.id}"]` : f.roomBtn ? `[data-room-btn="${f.roomBtn}"]` : '');
      this.scene.innerHTML = this.#html(list);
      this.devNodes = new Map([...this.scene.querySelectorAll('[data-id]')].map(g => [g.dataset.id, { g, title: g.querySelector('title'), label: '' }]));
      this.lidNodes = [...this.scene.querySelectorAll('.lid')];
      this.lampNodes = [...this.scene.querySelectorAll('.lamp')];
      this.roomNodes = [...this.scene.querySelectorAll('[data-room-btn]')].map(rm => ({ rm, id: rm.dataset.roomBtn, text: rm.querySelector('text'), rect: rm.querySelector('rect') }));
      if (at) this.scene.querySelector(at)?.focus({ preventScroll: true });
      this.#fit();
    }
    const lit = {}, counts = {};
    let any = false;
    const now = Date.now();
    for (const d of list) {
      const ref = this.devNodes?.get(d.id);
      const on = d.online && !d.blocked && d.power?.state !== 'off';
      if (d.kind !== 'router') {
        const rm = known.has(d.room) ? d.room : spare;
        counts[rm] ||= { on: 0, cut: 0 };
        if (on) counts[rm].on++;
        if (d.blocked) counts[rm].cut++;
      }
      if ((on && !d.fixed) || (on && d.self)) lit[d.room] = Math.max(lit[d.room] || 0, 1);
      if (on && !d.fixed) any = true;
      if (!ref) continue;
      const g = ref.g;
      g.classList.toggle('on', on);
      g.classList.toggle('cut', !!d.blocked);
      g.classList.toggle('timed', !!(d.blocked && d.until && d.until > now) || !!(!d.blocked && d.end?.at > now));
      g.classList.toggle('prot', !!(d.protected && !d.blocked));
      g.classList.toggle('busy', !!d.busy);
      g.classList.toggle('hot', d.down + d.up > 600);
      const lbl = this.label(d);
      if (ref.label !== lbl) {
        ref.label = lbl;
        g.setAttribute('aria-label', lbl);
        if (ref.title) ref.title.textContent = lbl;
      }
    }
    this.anyOnline = any;
    for (const l of this.lidNodes || []) l.classList.toggle('open', !!lit[l.dataset.room]);
    const livingLit = this.rooms.some(r => r.look === 'living' && lit[r.id]);
    for (const l of this.lampNodes || []) l.classList.toggle('on', livingLit);
    // Update room badges cleanly (label + active count + auto-width)
    for (const { rm, id, text: tEl, rect: rEl } of this.roomNodes || []) {
      const c = counts[id] || { on: 0, cut: 0 };
      const txt = this.roomLabel(id) + (c.on ? ` · ${c.on}` : c.cut ? ` · 0` : '');
      if (tEl && tEl.textContent !== txt) {
        tEl.textContent = txt;
        if (rEl) rEl.setAttribute('width', String(Math.max(76, txt.length * 7.6 + 26)));
      }
      rm.classList.toggle('rm-on', c.on > 0);
      rm.classList.toggle('rm-cut', c.on === 0 && c.cut > 0);
    }
    const want = new Map(list.filter(d => d.online && !d.blocked && d.kind !== 'router' && this.spots.has(d.id)).map(d => [d.id, d.down + d.up]));
    this.want = want;
  }
  pick(id) {
    if (this.pickedId && this.pickedId !== id) this.devNodes?.get(this.pickedId)?.g.classList.remove('picked');
    this.pickedId = id || null;
    if (id) this.devNodes?.get(id)?.g.classList.add('picked');
  }
  #fit() { const b = this.el.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1); this.canvas.width = b.width * q; this.canvas.height = b.height * q; const k = Math.min(b.width / this.p.W, b.height / this.p.H); this.t = { k: k * q, x: (b.width - this.p.W * k) / 2 * q, y: (b.height - this.p.H * k) * q }; }
  static flow(kb) { return kb <= 0 ? { every: 2400, time: 2600, size: 2.0 } : { every: Math.max(65, 1400 / (1 + kb / 45)), time: Math.max(850, 2400 - Math.log10(1 + kb) * 480), size: 2.2 + Math.min(2.0, Math.log10(1 + kb) * .52) }; }
  #run() {
    cancelAnimationFrame(this.raf); this.el.classList.toggle('is-away', !this.seen);
    if (calm.matches) { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, 1e4, 1e4); return; }
    if (document.hidden || !this.seen || document.querySelector('#sheet')?.open) return;
    let prev = performance.now();
    const next = this.due ||= new Map();
    const step = now => {
      this.raf = requestAnimationFrame(step);
      if (now - prev < 30) return; // thirty times a second is smooth enough and half the work
      const dt = Math.min(60, now - prev); prev = now;
      if (!this.t || !this.want) return;
      const { g, t } = this, [sx, sy] = this.source;
      for (const [id, kb] of this.want) {
        const f = House.flow(kb), left = (next.get(id) ?? Math.random() * f.every) - dt;
        if (left > 0) { next.set(id, Math.min(left, f.every)); continue; }
        next.set(id, f.every * (.7 + Math.random() * .6));
        if (this.beads.length < 210) this.beads.push({ id, a: 0, time: f.time, size: f.size * (.75 + Math.random() * .5), sway: (Math.random() - .5) * 46, hot: kb > 450 });
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
      g.setTransform(t.k, 0, 0, t.k, t.x, t.y);
      // The smoke of the chimney. Drawn here, so that the picture of the house itself does not have to be painted again for it.
      if (this.p) for (let i = 0; i < 3; i++) {
        const u = ((now - i * 1700) / 6000 % 1 + 1) % 1, x = this.p.x + this.p.bw * .74 + 17 + 34 * u, y = this.p.y - this.p.roof * .94 - 90 * u;
        g.globalAlpha = u < .2 ? u * 1.3 : .26 * (1 - (u - .2) / .8); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 9 * (1 + 1.3 * u), 0, 7); g.fill();
      }
      g.globalCompositeOperation = 'lighter';

      const beads = this.beads;
      let keep = 0;
      for (let i = 0; i < beads.length; i++) {
        const b = beads[i];
        b.a += dt / b.time;
        const to = this.spots.get(b.id);
        if (b.a >= 1 || !to || !this.want.has(b.id)) continue;
        beads[keep++] = b;
        const tx = to[0], ty = to[1];
        const e = b.a < .5 ? 2 * b.a * b.a : 1 - (2 - 2 * b.a) ** 2 / 2;
        const e0 = e > .05 ? e - .05 : 0;
        const cx = (sx + tx) * .5 + (tx - sx) * .22 + b.sway, cy = sy + (ty - sy) * .28 - 18;
        const o1 = 1 - e, X = o1 * o1 * sx + 2 * e * o1 * cx + e * e * tx, Y = o1 * o1 * sy + 2 * e * o1 * cy + e * e * ty;
        const o0 = 1 - e0, x0 = o0 * o0 * sx + 2 * e0 * o0 * cx + e0 * e0 * tx, y0 = o0 * o0 * sy + 2 * e0 * o0 * cy + e0 * e0 * ty;
        const al = Math.min(1, b.a * 7, (1 - b.a) * 6);
        g.globalAlpha = al * .52; g.strokeStyle = b.hot ? '#8fe6ff' : '#ffc25c'; g.lineWidth = b.size * 1.15; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(X, Y); g.stroke();
        g.globalAlpha = al * .24; g.fillStyle = b.hot ? '#5dd4f5' : '#ffb347'; g.beginPath(); g.arc(X, Y, b.size * 3.0, 0, 7); g.fill();
        g.globalAlpha = al; g.fillStyle = '#fff5dc'; g.beginPath(); g.arc(X, Y, b.size, 0, 7); g.fill();
      }
      beads.length = keep;

      // Attic Wi-Fi radio waves (brighter when devices are online, calm/dim when house is quiet)
      const waveRate = this.anyOnline ? 3200 : 6400;
      const waveAlpha = this.anyOnline ? .36 : .12;
      for (let i = 0; i < 3; i++) {
        const q = (now / waveRate + i / 3) % 1;
        g.globalAlpha = (1 - q) * waveAlpha;
        g.strokeStyle = this.anyOnline ? '#ffd98a' : '#8cc7d6';
        g.lineWidth = 2.2;
        g.beginPath(); g.arc(sx, sy, 20 + q * 82, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      }

      // Soft garden fireflies at night/dusk
      const dark = document.documentElement.classList.contains('night') || document.documentElement.classList.contains('dusk');
      if (dark && this.p) {
        const tSec = now / 1000;
        for (const fl of this.flies) {
          const fx = fl.x * this.p.W + Math.sin(tSec * fl.sp + fl.ph) * 26;
          const fy = fl.y * this.p.H + Math.cos(tSec * fl.sp * 0.8 + fl.ph) * 16;
          const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 2.1 + fl.ph));
          g.globalAlpha = glow * 0.28; g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(fx, fy, 6, 0, 7); g.fill();
          g.globalAlpha = glow * 0.85; g.fillStyle = '#fff5d1'; g.beginPath(); g.arc(fx, fy, 1.8, 0, 7); g.fill();
        }
      }
      g.globalAlpha = 1;
    };
    this.raf = requestAnimationFrame(step);
  }
}
