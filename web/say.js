// Orders in plain words, Greek or English: "κλείσε το τάμπλετ για 1 ώρα", "Νίκος +30", "close the TV until 8".
// It reads them right here, nothing is sent anywhere. A word it does not know stops it: it never guesses what to close.
export const flat = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ').replace(/[’'`´]/g, '').replace(/[«»"“”!?;·()[\]]/g, ' ').replace(/(\d)[.,](\d)(?!\d)/g, '$1.$2').replace(/,(?!\d)|\.(?!\d)/g, ' , ').replace(/\s+/g, ' ').trim();
const words = s => flat(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const MOST = 2880;

const CLOSE = /^(κλεισ|κλειν|κλειδωσ|κοψ|κοβ|σταματ|μπλοκαρ|σβησ|close|cut|block|pause|stop|lock|off$)/, OPEN = /^(ανοιξ|ανοιγ|ξεκλειδ|ξεμπλοκ|αφησ|επιτρεψ|open|unblock|resume|unlock|allow|restore|on$)/, GIVE = /^(δωσ|βαλ|give|add|plus)/, NOT = /^(μη|μην|δεν|dont|not|never)$/, EXTRA = /^(ακομα|ακομη|επιπλεον|more|another|extra)$/, MINE = /^(μου|my)$/;
const FILL = new Set('το τον την τη τα τουσ τισ οι ο η του τησ των στο στον στη στην στα στουσ στισ σε και με για μου μασ απο ιντερνετ ιντερνετσ wifi wi fi internet net the a an of in at to for from my our and please παρακαλω θελω να ακομα ακομη επιπλεον extra more another κι all it its s devices device συσκευεσ συσκευη συσκευων δωματιο room χρονο time μονο only αμεσωσ τωρα now'.split(' '));
const ALL = /^(ολα|ολεσ|ολουσ|ολο|παντα|σπιτι|everything|everyone|house|home|all)$/;
// Kinds as people call them, singular and plural.
const KINDS = [
  [/^(τηλεορασ|τιβι|tvs?$|televis)/, ['tv', 'box'], ['τηλεοράσεις', 'TVs']],
  [/^(κινητ|τηλεφων|phones?$|mobiles?$|smartphones?$)/, ['phone'], ['κινητά', 'phones']],
  [/^(ταμπλετ|tablets?$|ipads?$)/, ['tablet'], ['τάμπλετ', 'tablets']],
  [/^(παιχνιδ|παιχνιδομηχ|κονσολ|games?$|gaming|consoles?$)/, ['console'], ['παιχνίδια', 'game consoles']],
  [/^(υπολογιστ|λαπτοπ|computers?$|laptops?$|pcs?$)/, ['computer'], ['υπολογιστές', 'computers']],
  [/^(ηχει|speakers?$)/, ['speaker'], ['ηχεία', 'speakers']],
  [/^(εκτυπωτ|printers?$)/, ['printer'], ['εκτυπωτές', 'printers']],
  [/^(καμερ|cameras?$)/, ['camera'], ['κάμερες', 'cameras']],
  [/^(ρολοι|ρολογι|watch(es)?$)/, ['watch'], ['ρολόγια', 'watches']],
];
const COMMON = ['τηλεόραση', 'κινητό', 'τάμπλετ', 'παιχνίδια', 'υπολογιστής', 'ηχείο', 'εκτυπωτής', 'κάμερα', 'ρολόι', 'κλείσε', 'άνοιξε', 'σπίτι', 'phone', 'tablet', 'console', 'computer', 'speaker', 'printer', 'camera', 'close', 'open', 'everything'];
const NUM = { μιση: .5, μισο: .5, half: .5, μια: 1, ενα: 1, εναν: 1, μιαμιση: 1.5, one: 1, δυο: 2, δυομιση: 2.5, δυομισι: 2.5, two: 2, τρια: 3, τρεισ: 3, three: 3, τεσσερα: 4, τεσσερισ: 4, four: 4, πεντε: 5, five: 5, εξι: 6, six: 6, δεκα: 10, ten: 10, δεκαπεντε: 15, fifteen: 15, εικοσι: 20, twenty: 20, τριαντα: 30, thirty: 30, σαραντα: 40, forty: 40, a: 1, an: 1 };
const N = `(\\d+(?:\\.\\d+)?|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')})`, num = s => NUM[s] ?? Number(s);
const HOUR = '(?:ωρα|ωρεσ|ωριτσα|ω|hours?|hrs?|h)', MIN = '(?:λεπτα|λεπτο|λεπτακια|λ|minutes?|mins?|min|m)', END = '(?![\\p{L}\\p{N}])';

// Two forms of the same name: Νίκος, Νίκου, Νίκο · Anna, Anna's. Endings go in families, so Μαρία is never Μάριος and Νίκος is never Νίκη.
const FORMS = ['οσ ου ο ε οι ουσ ων', 'α ασ εσ ων', 'η ησ εσ εισ εωσ ων εων', 'ησ η εσ ηδεσ', 'ασ α εσ', 'ι ια', 'ι ιου', 'μα ματοσ ματα ματων', 'ω ωσ'].map(s => s.split(' ')), LATIN = ['', 's', 'es'];
export function same(a, b) {
  if (a === b) return true; if (/\d/.test(a + b)) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const sets = /[^a-z]/.test(a + b) ? FORMS : [LATIN];
  for (let k = i; k >= 2; k--) { const x = a.slice(k), y = b.slice(k); if (sets.some(f => f.includes(x) && f.includes(y))) return true; }
  return false;
}
// One wrong letter: only ever used to ask "did you mean".
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/* ---- the time ---- */
const PART = '(?:το |in the |at )?(πρωι|βραδυ|απογευμα|μεσημερι|νυχτα|ξημερωματα|π ?μ|μ ?μ|am|pm|morning|evening|afternoon|night|tonight)', DAYS = '(?:(αυριο|tomorrow|αποψε|tonight|σημερα|today)\\s+)?', CLOCK = `${DAYS}(?:το\\s+|τισ\\s+|τη\\s+|την\\s+|η\\s+|στισ\\s+|στη\\s+|at\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s+(και μιση|και τεταρτο|παρα τεταρτο|(?:και|παρα) \\d{1,2}(?!\\s*(?:λ|m))))?(?:\\s*${PART})?(?:\\s+(αυριο|tomorrow|αποψε|tonight))?${END}(?!\\s*(?:${HOUR}|${MIN})${END})`;
const partOf = x => !x ? '' : /πρωι|morning|^π ?μ|^am/.test(x) ? 'am' : /απογευμα|μεσημερι|afternoon|evening|^μ ?μ|^pm/.test(x) ? 'pm' : /ξημερ/.test(x) ? 'dawn' : 'night';
// "12 at night" is midnight and "2 at night" comes after it.
function hours(h, m, part) {
  if (h > 24 || m > 59 || m < -59) return null; if (h > 12) part = part && 'set';
  if (part === 'pm' && h < 12) h += 12; else if (part === 'am' || part === 'dawn') h = h === 12 ? 0 : h; else if (part === 'night') h = h === 12 ? 0 : h > 4 ? h + 12 : h;
  return { min: (h * 60 + m + 1440) % 1440, both: !part && h > 0 && h <= 12 };
}
const onDay = (t, min, add = 0) => { const d = new Date(t); d.setDate(d.getDate() + add); d.setHours(0, min, 0, 0); return d; };
// "until 8" with nothing more means the next eight o'clock, in the morning or in the evening.
function next(c, from, now) {
  if (c.tomorrow) { const early = c.both && c.min % 720 < 360 && c.min !== 720; return onDay(now, early ? c.min + 720 : c.min, 1); }
  const one = min => { let d = onDay(from, min); if (d <= from) d = onDay(from, min, 1); return d; };
  return c.both ? [one(c.min % 720), one(c.min % 720 + 720)].sort((a, b) => a - b)[0] : one(c.min);
}
function clock(m, i) {
  const extra = m[i + 3] || '', q = /τεταρτο/.test(extra) ? 15 : /μιση/.test(extra) ? 30 : Number(extra.match(/\d+/)?.[0]) || 0, day = `${m[i] || ''} ${m[i + 5] || ''}`, part = partOf((m[i + 4] || '').trim()) || (/αποψε|tonight/.test(day) && Number(m[i + 1]) <= 12 ? 'night' : '');
  const c = hours(Number(m[i + 1]), m[i + 2] ? Number(m[i + 2]) : /παρα/.test(extra) ? -q : q, part); return c && { ...c, tomorrow: /αυριο|tomorrow/.test(day), part };
}
const BY = [[/(?:αυριο|tomorrow)/, 420, true], [/(?:(?:το|την|τη|the)\s+)?(?:πρωι|morning)/, 420], [/(?:το\s+)?μεσημερι/, 840], [/noon/, 720], [/(?:το\s+|the\s+)?(?:απογευμα|afternoon)/, 1080], [/(?:το\s+|the\s+)?(?:βραδυ|evening|tonight|night|αποψε)/, 1260], [/(?:τα\s+)?(?:μεσανυχτα|midnight)/, 0]];
const LONG = [[/(?:μιαμιση\s+ωρα|μια\s+ωρα\s+και\s+μιση|(?:an\s+)?hour\s+and\s+a\s+half|one\s+and\s+a\s+half\s+hours?)/, () => 90], [/half\s+an?\s+hour/, () => 30], [new RegExp(`(\\d{1,2}):(\\d{2})\\s*${HOUR}`), m => +m[1] * 60 + +m[2]], [new RegExp(`(?:ενα\\s+)?τεταρτο`), () => 15], [new RegExp(`${N}\\s*${HOUR}\\s*(?:και\\s+|and\\s+)?(?!a |an )${N}\\s*(?:${MIN})?`), m => num(m[1]) * 60 + (num(m[2]) === .5 ? 30 : num(m[2]))], [new RegExp(`${N}\\s*${HOUR}`), m => num(m[1]) * 60], [new RegExp(`${N}\\s*${MIN}`), m => num(m[1])]];

// Takes the time out of the sentence: how long (minutes), when it starts (wait), when it ends (at), and whether it is for every day.
export function whenOf(s, now = new Date()) {
  let minutes = 0, wait = 0, text = ` ${flat(s)} `.replace(/\sanother (?=(?:\d|hour|half))/, ' more 1 ').replace(/ more 1 (?=\d|half)/, ' more '), from = null, to = null, days = null, m; const out = { text }, bad = () => ({ text, wrong: true });
  const take = (before, body, after = END) => { m = new RegExp(`(?<![\\p{L}\\p{N}])${before}${body}${after}`, 'u').exec(text); if (m) text = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length); return m; };
  const span = before => { for (const [re, f] of LONG) if (take(before, re.source)) return Math.round(f(m)); return 0; };

  if (take('', '(?:καθε\\s+(μερα|βραδυ|πρωι|νυχτα|καθημερινη|σαββατοκυριακο)|every\\s+(day|night|evening|morning|weekday|weekend)|(καθημερινα|daily|nightly)|(?:τισ\\s+)?(καθημερινεσ|weekdays)|(?:τα\\s+)?(σαββατοκυριακα|weekends))')) { const w = m.slice(1).find(Boolean); days = { days: /καθημερινη|καθημερινεσ|weekday/.test(w) ? [1, 2, 3, 4, 5] : /σαββατο|weekend/.test(w) ? [0, 6] : [0, 1, 2, 3, 4, 5, 6], night: /βραδυ|νυχτα|night|evening/.test(w) }; }
  const TILL = '(?:μεχρι|εωσ|ωσ|until|till|til)\\s+(?:και\\s+)?';
  if (take(TILL, CLOCK, '')) { to = clock(m, 1); if (!to) return bad(); }
  else for (const [re, min, tomorrow] of BY) if (take(TILL, re.source + (tomorrow ? '(?:\\s+(?:το\\s+)?(?:πρωι|morning))?' : ''))) { to = { min, both: false, tomorrow, part: 'set' }; break; }
  const AT = '(?:στισ|στη|απο\\s+τισ|απο\\s+τη|απο|at|from)\\s+';
  if (take('', CLOCK.replace(DAYS, '(αυριο|tomorrow|αποψε|tonight)\\s+' + AT), '') || take(AT, CLOCK, '')) { from = clock(m, 1); if (!from) return bad(); }
  else wait = span('(?:σε|μετα\\s+απο|μετα|in|after)\\s+');
  minutes = span('(?:για\\s+|for\\s+|\\+\\s*)?');
  if (!minutes && take('', '\\+\\s*(\\d{1,3})')) minutes = Number(m[1]);

  if (days) {
    if (!from || !to) return { text, wrong: true, daily: true };
    // "Every night from 10 to 7": ten in the evening, seven in the morning.
    if (from.both && days.night && from.min % 720 >= 300) from.min = from.min % 720 + 720;
    if (to.both && !to.part) to.min = days.night || from.min >= 720 ? to.min % 720 + (to.min % 720 + 720 > from.min && to.min % 720 >= 480 && from.min < 1200 ? 720 : 0) : to.min;
    const hhmm = x => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; if (from.min === to.min) return bad();
    return { text: text.replace(/\s+/g, ' ').trim(), minutes: 0, wait: 0, at: null, daily: { days: days.days, start: hhmm(from.min), end: hhmm(to.min) } };
  }
  // "Tonight" or "today" without an hour: until the morning, until midnight.
  if (!to && !minutes && !from && take('(?:για\\s+|for\\s+)?', '(?:αποψε|tonight)')) to = { min: 420, both: false }; else if (!to && !minutes && take('(?:για\\s+|for\\s+)?', '(?:σημερα|today)')) to = { min: 0, both: false }; else take('', '(?:αποψε|tonight|σημερα|today)');
  if (/(?:^|\s)(?:αυριο|tomorrow|μεχρι|until|till|καθε|every)(?=\s|$)/.test(text)) return bad();

  const begin = from ? next(from, now, now) : wait ? new Date(+now + wait * 60000) : null; let at = null;
  if (to) { at = next(to, begin || now, now); if (begin && at <= begin) return bad(); minutes = Math.max(1, Math.round((at - (begin || now)) / 60000)); }
  if (begin) wait = Math.max(1, Math.round((begin - now) / 60000));
  if (minutes < 0 || minutes > MOST || wait > MOST || !Number.isFinite(minutes + wait)) return bad();
  return Object.assign(out, { text: text.replace(/\s+/g, ' ').trim(), minutes, wait, begin, at: at || (minutes ? new Date(+(begin || now) + minutes * 60000) : null) });
}

/* ---- what it is about ---- */
// `house` is what the screen knows: { devices, people, rooms, scenes, mine }. Devices are those that can be closed.
export function read(s, house, now = new Date()) {
  const raw = flat(s); if (!raw) return { kind: 'empty' };
  const { devices = [], people = [], rooms = [], scenes = [], mine = null } = house, plus = /\+/.test(s), core = n => { const l = words(n), c = l.filter(x => !FILL.has(x)); return c.length ? c : l; };

  // A one-tap button called by its name.
  { const said = core(raw), sc = scenes.find(c => c.name.some(n => { const l = core(n); return l.length === said.length && l.every((x, i) => x === said[i] || same(x, said[i])); })); if (sc) return { kind: 'scene', scene: sc }; }
  if (words(raw).some(w => NOT.test(w))) return { kind: 'not' };
  const W = whenOf(s, now); if (W.wrong) return { kind: W.daily ? 'daily' : 'when' };

  let on = null, give = plus, extra = false; const rest = [];
  // "turn off", "switch the TV on": the first word is only half of the verb. Alone, "switch" is the name of a console.
  const text = W.text.replace(/\+/g, ' ').replace(/^(?:turn|switch)\s+(on|off)(?=\s|$)/, '$1').replace(/^(?:turn|switch)\s+(.+)\s+(on|off)$/, '$2 $1');
  let verb = false;
  for (const w of text.split(' ')) {
    if (on === null && CLOSE.test(w)) { on = false; verb = true; continue; } if (on === null && OPEN.test(w)) { on = true; verb = true; continue; }
    // "Κλείσε μου την τηλεόραση" is only a polite way to ask. "Το κινητό μου" is a phone of one's own.
    if (verb && MINE.test(w) && w === 'μου') { verb = false; continue; } verb = false;
    if (GIVE.test(w)) give = true; else { if (EXTRA.test(w)) extra = true; rest.push(w); }
  }
  if (extra && W.minutes) give = true;

  const [main, ...ex] = rest.join(' ').split(/(?:^|\s)(?:εκτοσ|πλην|except|but)(?=\s|$)/), names = [], strange = [], who = new Set(); let twins = null, own = null;
  // Who is meant by a word. The whole name wins over a part of it, the exact form over another form. If two are left, the person is asked.
  const personOf = left => {
    let best = [], top = 0;
    for (const p of people) {
      const c = core(p.name), at = c.map(n => { const i = left.indexOf(n); return i >= 0 ? i : left.findIndex(x => same(x, n)); }); if (at[0] === undefined || at[0] < 0) continue;
      const hit = at.filter(i => i >= 0), score = hit.length * 10 + (hit.length === c.length ? 5 : 0) + (left[at[0]] === c[0] ? 1 : 0);
      if (score > top) { top = score; best = [{ p, hit }]; } else if (score === top) best.push({ p, hit });
    }
    return best;
  };
  const pick = text => {
    const out = new Set();
    for (const seg of text.split(/\s*(?:,|(?:^|\s)(?:και|κι|and)(?=\s|$))\s*/)) {
      const all = words(seg), w = all.filter(x => !FILL.has(x)); if (!w.length) { if (all.some(x => ALL.test(x))) { devices.forEach(d => out.add(d.id)); names.push(['όλο το σπίτι', 'the whole house']); } continue; }
      const cover = l => { const left = [...w]; for (const x of l) { const i = left.findIndex(y => same(x, y)); if (i < 0) return null; left.splice(i, 1); } return left; };
      // The full name of one device, or a part of it that no other device has.
      const full = devices.filter(d => d.name.some(n => { const c = core(n); return c.length && cover(c)?.length === 0; }));
      if (full.length) { full.forEach(d => { out.add(d.id); names.push(d.name); }); continue; }
      const sets = { kind: null, who: null, room: null }, label = [[], []], add = (k, l) => { sets[k] = new Set([...(sets[k] || []), ...l]); }, say = n => { label[0].push(n[0]); label[1].push(n[1]); }; let left = [...w], first = '';
      for (const [re, kinds, n] of KINDS) { const i = left.findIndex(x => re.test(x)); if (i >= 0) { left.splice(i, 1); add('kind', devices.filter(d => kinds.includes(d.kind))); say(n); } }
      for (let n = 0; n < 6; n++) {
        const best = personOf(left); if (!best.length) break; if (best.length > 1) { twins ||= { word: left[best[0].hit[0]], people: best.map(b => b.p) }; break; }
        const { p, hit } = best[0]; first = core(p.name)[0]; left = left.filter((_, i) => !hit.includes(i)); add('who', devices.filter(d => d.owner === p.id || (!d.owner && sets.kind && d.name.some(n => words(n).some(x => same(x, first)))))); who.add(p.id); say([p.name, p.name]);
      }
      for (const { r, n, c } of rooms.flatMap(r => r.name.map(n => ({ r, n, c: core(n) }))).sort((a, b) => b.c.length - a.c.length)) { const k = c.map(x => left.findIndex(y => same(x, y))); if (c.length && k.every(i => i >= 0)) { left = left.filter((_, i) => !k.includes(i)); add('room', devices.filter(d => d.room === r.id)); say(r.name); } }
      const used = Object.values(sets).filter(Boolean); let set = used.length ? devices.filter(d => used.every(u => u.has(d))) : null;
      if (left.some(x => ALL.test(x))) { left = left.filter(x => !ALL.test(x)); if (!set) { set = devices; say(['όλο το σπίτι', 'the whole house']); } }
      if (set && sets.kind && !sets.who && all.some(x => MINE.test(x))) {
        // One's own phone: the device in one's hand, or the only one there is. Otherwise it asks.
        const me = set.find(d => d.id === mine) || (set.length === 1 ? set[0] : null); if (!me && set.length) { own ||= set; continue; } if (me) { set = [me]; label[0] = [me.name[0]]; label[1] = [me.name[1]]; }
      }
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
  if (twins) return { kind: 'both', ...twins };
  if (strange.length) return { kind: 'word', word: strange[0], near: guess(strange[0], house) };
  if (own) return { kind: 'mine', ids: own.map(d => d.id) };
  const person = who.size === 1 && !ex.length ? people.find(p => p.id === [...who][0]) : null, label = [0, 1].map(i => names.map(n => n[i]).join(', ') + (but.length ? (i ? ', except ' : ', εκτός από ') + but.map(n => n[i]).join(', ') : ''));
  if (give && on === null) {
    if (person && (person.limit?.on || W.minutes)) return { kind: 'give', person, minutes: W.minutes || 30 };
    if (person && got.size) on = true; else return { kind: 'who' };
  }
  if (!names.length) return on === null && !W.minutes ? { kind: 'what' } : { kind: 'which', on };
  if (!got.size) return { kind: 'none', label };
  if (W.daily) return on === true ? { kind: 'daily' } : { kind: 'plan', ...W.daily, ids: [...got], whole: names.some(n => n[1] === 'the whole house'), person, label };
  if (on && W.wait && W.minutes) return { kind: 'when' };
  return { kind: 'net', on, ids: [...got], minutes: W.minutes, wait: W.wait, begin: W.begin, at: W.at, person, label };
}

// A word with one wrong letter: the closest one this home has.
function guess(word, { devices = [], people = [], rooms = [], scenes = [] }) {
  const known = [...people.map(p => p.name), ...rooms.flatMap(r => r.name), ...scenes.flatMap(c => c.name), ...devices.flatMap(d => d.name), ...COMMON].flatMap(n => String(n).split(/[^\p{L}\p{N}’']+/u)).filter(x => x.length > 2 && !FILL.has(flat(x)));
  return known.find(k => near(word, flat(k))) || '';
}

// A few orders that make sense in this home right now, for whoever does not know what to write.
export function ideas(house, L = 0) {
  const { devices = [], people = [], scenes = [] } = house, out = [], open = devices.filter(d => d.online && !d.protected && !d.blocked), shut = devices.filter(d => d.blocked);
  const toy = open.find(d => ['console', 'tablet'].includes(d.kind)) || open.find(d => d.kind === 'tv') || open[0], tv = open.find(d => d.kind === 'tv' && d !== toy), kid = people.find(p => p.kid && p.limit?.on) || people.find(p => p.limit?.on);
  if (shut.length) out.push(['άνοιξε όλο το σπίτι', 'open the whole house']);
  if (toy) out.push([`κλείσε ${toy.name[0]} για 1 ώρα`, `close ${toy.name[1]} for 1 hour`]);
  if (kid) out.push([`${kid.name} +30`, `${kid.name} +30`]);
  if (tv) out.push([`κλείσε ${tv.name[0]} σε 15 λεπτά`, `close ${tv.name[1]} in 15 minutes`]);
  if (open.some(d => d.kind === 'phone')) out.push(['κλείσε τα κινητά μέχρι τις 7 το πρωί', 'close the phones until 7 am']);
  const night = scenes.find(c => c.id === 'bedtime'); if (night) out.push([night.name[0], night.name[1]]);
  return out.slice(0, 4).map(x => x[L]);
}
