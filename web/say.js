// Orders in plain words, Greek or English: "κλείσε το τάμπλετ για 1 ώρα", "Νίκος +30", "close the TV until 8".
// It reads them right here, nothing is sent anywhere. A word it does not know stops it: it never guesses what to close.
export const flat = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ').replace(/[’'`´]/g, '').replace(/[«»"“”!?;·()[\]]/g, ' ').replace(/(\d)[.,](\d)(?!\d)/g, '$1.$2').replace(/,(?!\d)|\.(?!\d)/g, ' , ').replace(/\s+/g, ' ').trim();
const words = s => flat(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const CLOSE = /^(κλεισ|κλειν|κλειδωσ|κοψ|κοβ|σταματ|μπλοκαρ|σβησ|close|cut|block|pause|stop|lock|off$)/, OPEN = /^(ανοιξ|ανοιγ|ξεκλειδ|ξεμπλοκ|αφησ|επιτρεψ|open|unblock|resume|unlock|allow|restore|on$)/, GIVE = /^(δωσ|βαλ|give|add|plus)/;
const FILL = new Set('το τον την τη τα τουσ τισ οι ο η του τησ των στο στον στη στην στα στουσ στισ σε και με για μου μασ απο ιντερνετ ιντερνετσ wifi wi fi internet net the a an of in at to for from my our and please παρακαλω σε παρακαλω θελω να ακομα more another κι all it its s devices device συσκευεσ συσκευη συσκευων δωματιο room χρονο time μονο only αμεσωσ τωρα now'.split(' '));
const ALL = /^(ολα|ολεσ|ολουσ|ολο|παντα|σπιτι|everything|everyone|house|home|all)$/;
// Kinds as people call them, singular and plural.
const KINDS = [
  [/^(τηλεορασ|τιβι|tvs?$|televis)/, ['tv', 'box'], ['τηλεοράσεις', 'TVs']],
  [/^(κινητ|τηλεφων|phones?$|mobiles?$|smartphones?$)/, ['phone'], ['κινητά', 'phones']],
  [/^(ταμπλετ|tablets?$|ipads?$)/, ['tablet'], ['τάμπλετ', 'tablets']],
  [/^(παιχνιδ|παιχνιδομηχ|κονσολ|games?$|gaming|consoles?$)/, ['console'], ['παιχνίδια', 'game consoles']],
  [/^(υπολογιστ|λαπτοπ|λαπτοπσ|computers?$|laptops?$|pcs?$)/, ['computer'], ['υπολογιστές', 'computers']],
  [/^(ηχει|speakers?$)/, ['speaker'], ['ηχεία', 'speakers']],
  [/^(εκτυπωτ|printers?$)/, ['printer'], ['εκτυπωτές', 'printers']],
  [/^(καμερ|cameras?$)/, ['camera'], ['κάμερες', 'cameras']],
  [/^(ρολοι|ρολογι|watch(es)?$)/, ['watch'], ['ρολόγια', 'watches']],
];
const NUM = { μιση: .5, μισο: .5, half: .5, μια: 1, ενα: 1, εναν: 1, μιαμιση: 1.5, one: 1, δυο: 2, δυομιση: 2.5, δυομισι: 2.5, two: 2, τρια: 3, τρεισ: 3, three: 3, τεσσερα: 4, τεσσερισ: 4, four: 4, πεντε: 5, five: 5, εξι: 6, six: 6, δεκα: 10, ten: 10, δεκαπεντε: 15, fifteen: 15, εικοσι: 20, twenty: 20, τριαντα: 30, thirty: 30, σαραντα: 40, forty: 40, a: 1, an: 1 };
const N = `(\\d+(?:\\.\\d+)?|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')})`, num = s => NUM[s] ?? Number(s);
const HOUR = '(?:ωρα|ωρεσ|ωριτσα|ω|hours?|hrs?|h)', MIN = '(?:λεπτα|λεπτο|λεπτακια|λ|minutes?|mins?|min|m)', END = '(?![\\p{L}\\p{N}])';

// Two forms of the same name: Νίκος, Νίκου, Νίκο · Anna, Anna's. The start has to be the same and only a short ending may differ.
const same = (a, b) => { if (a === b) return true; const n = Math.min(a.length, b.length); if (n < 3 || /\d/.test(a + b)) return false; let i = 0; while (i < n && a[i] === b[i]) i++; return i >= Math.max(3, n - 2) && a.length - i <= 2 && b.length - i <= 2; };
const clockOf = (h, m, part, now) => {
  if (part === 'pm' && h < 12) h += 12; if (part === 'am' && h === 12) h = 0;
  if (h > 24 || m > 59) return null; h %= 24;
  const at = x => { const d = new Date(now); d.setHours(x, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return d; };
  // "until 8" with nothing more means the next eight o'clock, in the morning or in the evening.
  return part || h > 12 || h === 0 ? at(h) : [at(h), at((h + 12) % 24)].sort((a, b) => a - b)[0];
};

// Takes the time out of the sentence: { text, minutes, at }
export function whenOf(s, now = new Date()) {
  let minutes = 0, at = null, m, text = ` ${flat(s)} `; const cut = () => { text = text.replace(m[0], ' '); };
  const part = x => /πρωι|morning|^π ?μ|^am/.test(x || '') ? 'am' : /βραδυ|απογευμα|μεσημερι|evening|tonight|afternoon|^μ ?μ|^pm/.test(x || '') ? 'pm' : '';
  if ((m = new RegExp(`(?:μεχρι|εωσ|ωσ|until|till|til)\\s+(?:αυριο\\s+|tomorrow\\s+)?(?:το\\s+|τισ\\s+|τη\\s+|την\\s+|η\\s+|στισ\\s+|at\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?(\\s+και\\s+μιση)?\\s*(το\\s+πρωι|το\\s+βραδυ|το\\s+απογευμα|το\\s+μεσημερι|π ?μ|μ ?μ|am|pm|in the morning|in the evening|tonight)?${END}`, 'u').exec(text))) { at = clockOf(+m[1], m[2] ? +m[2] : m[3] ? 30 : 0, part((m[4] || '').replace(/^το\s+/, '')), now); if (!at) return { text, wrong: true }; cut(); }
  else if ((m = /(?:μεχρι|εωσ|ωσ|until|till|til)\s+(?:αυριο|tomorrow|το\s+πρωι|the\s+morning|morning)(?:\s+(?:το\s+πρωι|morning))?(?![\p{L}\p{N}])/u.exec(text))) { at = clockOf(7, 0, 'am', now); cut(); }
  else if ((m = new RegExp(`(?:για\\s+|for\\s+|\\+\\s*)?(\\d{1,2}):(\\d{2})\\s*${HOUR}${END}`, 'u').exec(text))) { minutes = +m[1] * 60 + +m[2]; cut(); }
  else if ((m = new RegExp(`(?:για\\s+|for\\s+|\\+\\s*)?(?:μιαμιση\\s+ωρα|μια\\s+ωρα\\s+και\\s+μιση|(?:an\\s+)?hour\\s+and\\s+a\\s+half|one\\s+and\\s+a\\s+half\\s+hours?)${END}`, 'u').exec(text))) { minutes = 90; cut(); }
  else if ((m = new RegExp(`(?:για\\s+|for\\s+|\\+\\s*)?half\\s+an?\\s+hour${END}`, 'u').exec(text))) { minutes = 30; cut(); }
  else if ((m = new RegExp(`(?:για\\s+|for\\s+|\\+\\s*)?${N}\\s*${HOUR}(?:\\s*(?:και\\s+|and\\s+)?${N}\\s*(?:${MIN})?)?${END}`, 'u').exec(text)) && !(m[2] && /^(a|an)$/.test(m[2]))) { minutes = num(m[1]) * 60 + (m[2] ? (num(m[2]) === .5 ? 30 : num(m[2])) : 0); cut(); }
  else if ((m = new RegExp(`(?:για\\s+|for\\s+|\\+\\s*)?${N}\\s*${MIN}${END}`, 'u').exec(text))) { minutes = num(m[1]); cut(); }
  else if ((m = /\+\s*(\d{1,3})(?![\p{L}\p{N}])/u.exec(text))) { minutes = +m[1]; cut(); }
  if (at) minutes = Math.max(1, Math.round((at - now) / 60000));
  minutes = Math.round(minutes); if (minutes < 0 || minutes > 1440) return { text, wrong: true };
  return { text: text.replace(/\s+/g, ' ').trim(), minutes, at };
}

// What the sentence is about. `house` is what the screen knows: { devices, people, rooms, scenes }. Devices are those that can be closed.
export function read(s, house, now = new Date()) {
  const raw = flat(s); if (!raw) return { kind: 'empty' };
  const { devices = [], people = [], rooms = [], scenes = [] } = house, plus = /\+/.test(s), W = whenOf(s, now); if (W.wrong) return { kind: 'when' };
  let on = null, give = plus; const rest = [];
  // "turn off", "switch the TV on": the first word is only half of the verb. Alone, "switch" is the name of a console.
  const text = W.text.replace(/\+/g, ' ').replace(/^(?:turn|switch)\s+(on|off)(?=\s|$)/, '$1').replace(/^(?:turn|switch)\s+(.+)\s+(on|off)$/, '$2 $1');
  for (const w of text.split(' ')) { if (on === null && CLOSE.test(w)) on = false; else if (on === null && OPEN.test(w)) on = true; else if (GIVE.test(w)) give = true; else rest.push(w); }

  // A one-tap button called by its name.
  if (!give && !W.minutes) { const mine = words(rest.join(' ')).filter(w => !FILL.has(w)), sc = on === null && mine.length && scenes.find(c => c.name.some(n => { const l = words(n).filter(w => !FILL.has(w)); return l.length && l.length === mine.length && l.every((x, i) => same(x, mine[i])); })); if (sc) return { kind: 'scene', scene: sc }; }

  const [main, ...ex] = rest.join(' ').split(/(?:^|\s)(?:εκτοσ|πλην|except|but)(?=\s|$)/), names = [], strange = [], who = new Set();
  const pick = text => {
    const out = new Set();
    for (const seg of text.split(/\s*(?:,|(?:^|\s)(?:και|κι|and)(?=\s|$))\s*/)) {
      const all = words(seg), w = all.filter(x => !FILL.has(x)); if (!w.length) { if (all.some(x => ALL.test(x))) { devices.forEach(d => out.add(d.id)); names.push(['όλο το σπίτι', 'the whole house']); } continue; }
      const cover = l => { const left = [...w]; for (const x of l) { const i = left.findIndex(y => same(x, y)); if (i < 0) return null; left.splice(i, 1); } return left; }, core = n => words(n).filter(x => !FILL.has(x));
      // The full name of one device, or a part of it that no other device has.
      const full = devices.filter(d => d.name.some(n => { const c = core(n); return c.length && cover(c)?.length === 0; }));
      if (full.length) { full.forEach(d => { out.add(d.id); names.push(d.name); }); continue; }
      let set = null, left = [...w]; const both = l => { set = set ? set.filter(d => l.includes(d)) : l; }, label = [[], []];
      for (const [re, kinds, n] of KINDS) { const i = left.findIndex(x => re.test(x)); if (i >= 0) { left.splice(i, 1); both(devices.filter(d => kinds.includes(d.kind))); label[0].push(n[0]); label[1].push(n[1]); } }
      for (const p of people) { const c = words(p.name), i = c.length ? left.findIndex(x => same(x, c[0])) : -1; if (i >= 0) { left.splice(i, 1); for (const more of c.slice(1)) { const k = left.findIndex(x => same(x, more)); if (k >= 0) left.splice(k, 1); } both(devices.filter(d => d.owner === p.id || (set && d.name.some(n => words(n).some(x => same(x, c[0])))))); who.add(p.id); label[0].push(p.name); label[1].push(p.name); } }
      for (const r of rooms) for (const n of r.name) { const c = core(n), k = c.map(x => left.findIndex(y => same(x, y))); if (c.length && k.every(i => i >= 0)) { left = left.filter((_, i) => !k.includes(i)); both(devices.filter(d => d.room === r.id)); label[0].push(r.name[0]); label[1].push(r.name[1]); break; } }
      if (left.some(x => ALL.test(x))) { left = left.filter(x => !ALL.test(x)); if (!set) { both(devices); label[0].push('όλο το σπίτι'); label[1].push('the whole house'); } }
      if (left.length) {
        // Part of a name: "samsung", "playstation", "ps5".
        const base = set || devices, hit = base.filter(d => left.every(x => [...d.name, d.maker, d.model].some(n => words(n).some(y => same(x, y) || (x.length >= 3 && y.startsWith(x))))));
        if (!hit.length) { strange.push(...left); continue; }
        hit.forEach(d => { out.add(d.id); names.push(d.name); }); continue;
      }
      (set || []).forEach(d => out.add(d.id)); if (set) names.push([label[0].join(' · '), label[1].join(' · ')]);
    }
    return out;
  };
  const got = pick(main), n0 = names.length, not = ex.length ? pick(ex.join(' ')) : new Set(), but = names.splice(n0); for (const i of not) got.delete(i);
  if (strange.length) return { kind: 'word', word: strange[0] };
  const label = [0, 1].map(i => names.map(n => n[i]).join(', ') + (but.length ? (i ? ', except ' : ', εκτός από ') + but.map(n => n[i]).join(', ') : ''));
  if (give && on === null) { if (who.size === 1 && !ex.length) return { kind: 'give', person: people.find(p => p.id === [...who][0]), minutes: W.minutes || 30 }; if (!got.size) return { kind: 'who' }; return { kind: 'who' }; }
  if (!names.length) return on === null && !W.minutes ? { kind: 'what' } : { kind: 'which', on };
  if (!got.size) return { kind: 'none', label };
  if (on === null && W.minutes) on = false;
  return { kind: 'net', on, ids: [...got], minutes: on ? 0 : W.minutes, at: !on && W.minutes ? new Date(+now + W.minutes * 60000) : null, label };
}

// A few orders that make sense in this home right now, for whoever does not know what to write.
export function ideas(house, L = 0) {
  const { devices = [], people = [], scenes = [] } = house, out = [], near = devices.filter(d => d.online && !d.protected && !d.blocked), shut = devices.filter(d => d.blocked);
  const toy = near.find(d => ['console', 'tablet'].includes(d.kind)) || near.find(d => d.kind === 'tv') || near[0], kid = people.find(p => p.kid && p.limit?.on) || people.find(p => p.limit?.on);
  if (shut.length) out.push(['άνοιξε όλο το σπίτι', 'open the whole house']);
  if (toy) out.push([`κλείσε ${toy.name[0]} για 1 ώρα`, `close ${toy.name[1]} for 1 hour`]);
  if (kid) out.push([`${kid.name} +30`, `${kid.name} +30`]);
  if (near.some(d => d.kind === 'phone')) out.push(['κλείσε τα κινητά μέχρι τις 7 το πρωί', 'close the phones until 7 am']);
  const night = scenes.find(c => c.id === 'bedtime'); if (night) out.push([night.name[0], night.name[1]]);
  return out.slice(0, 4).map(x => x[L]);
}
