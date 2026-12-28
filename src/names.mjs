// Turns the technical name a device gives to the router into one a person would use.
// "SM-S918B" → Samsung Galaxy S23 Ultra, "Nikos-s-S23" → Samsung Galaxy S23 · Nikos, "DESKTOP-4F2K9A1" → Windows PC.
const TABLE = 'G930:S7 G935:S7 edge G950:S8 G955:S8+ G960:S9 G965:S9+ G970:S10e G973:S10 G975:S10+ G980:S20 G981:S20 G985:S20+ G986:S20+ G988:S20 Ultra G780:S20 FE G781:S20 FE G990:S21 FE G991:S21 G996:S21+ G998:S21 Ultra S901:S22 S906:S22+ S908:S22 Ultra S911:S23 S916:S23+ S918:S23 Ultra S711:S23 FE S921:S24 S926:S24+ S928:S24 Ultra S721:S24 FE S931:S25 S936:S25+ S938:S25 Ultra S937:S25 Edge S731:S25 FE N960:Note9 N970:Note10 N975:Note10+ N980:Note20 N981:Note20 N985:Note20 Ultra N986:Note20 Ultra A125:A12 A127:A12 A135:A13 A136:A13 5G A137:A13 A145:A14 A146:A14 5G A155:A15 A156:A15 5G A165:A16 A166:A16 5G A175:A17 A176:A17 5G A202:A20e A217:A21s A225:A22 A226:A22 5G A235:A23 A236:A23 5G A245:A24 A256:A25 A266:A26 A315:A31 A325:A32 A326:A32 5G A336:A33 A346:A34 A356:A35 A366:A36 A505:A50 A515:A51 A516:A51 5G A525:A52 A526:A52 5G A528:A52s A536:A53 A546:A54 A556:A55 A566:A56 A705:A70 A715:A71 A725:A72 F711:Z Flip3 F721:Z Flip4 F731:Z Flip5 F741:Z Flip6 F926:Z Fold3 F936:Z Fold4 F946:Z Fold5 F956:Z Fold6 T500:Tab A7 T505:Tab A7 X200:Tab A8 X205:Tab A8 X110:Tab A9 X115:Tab A9 X210:Tab A9+ X216:Tab A9+ P610:Tab S6 Lite P613:Tab S6 Lite P615:Tab S6 Lite P619:Tab S6 Lite P620:Tab S6 Lite T870:Tab S7 T733:Tab S7 FE T736:Tab S7 FE X700:Tab S8 X706:Tab S8 X900:Tab S8 Ultra X710:Tab S9 X716:Tab S9 X510:Tab S9 FE';
const GALAXY = new Map([...TABLE.matchAll(/([A-Z]\d{3}):(.*?)(?= [A-Z]\d{3}:|$)/g)].map(m => [m[1], m[2]]));

const clean = s => String(s || '').replace(/\.(local|lan|home)\.?$/i, '').replace(/[-_\s]+/g, ' ').trim();
const EMPTY = /^(unknown( device)?|network device|device|client|\*|localhost|wlan0|espressif|null|none|other|-|\?)$/i;
const SHORT = /^(s(?:[789]|1\d|2\d)|a\d\d[se]?|note ?\d+|z (?:flip|fold) ?\d?)((?: ?(?:ultra|plus|fe|5g|lite|edge|\+))*)$/i;
const MODEL = '(?:samsung |xiaomi )?(?:galaxy .+|iphone.*|ipad.*|macbook.*|imac.*|redmi .+|poco .+|pixel .+|z ?(?:flip|fold).*|tab [as]\\d.*|note ?\\d+.*|s(?:[789]|1\\d|2\\d)(?: .*)?|a\\d\\d[se]?(?: .*)?)';
const OWNED = new RegExp(`^(.{2,24}?)(?: s|['’]s|s['’])? (${MODEL})$`, 'i'), OWNED_EL = new RegExp(`^(${MODEL.replace(/\.\+|\.\*/g, m => m + '?')}) (?:του|της)(?: χρήστη)? (.{2,24})$`, 'i');
const BRAND = /^(samsung|xiaomi|apple|google|huawei|honor|sony|lg|the|my|galaxy|redmi|poco)$/i, up = s => s.replace(/(^|\s)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());

function model(s) {
  const short = SHORT.exec(s); if (short) return { kind: 'phone', name: 'Samsung Galaxy ' + up(s).replace(/\bfe\b/i, 'FE').replace(/\b5g\b/i, '5G') };
  const t = s.replace(/^samsung (?=galaxy)/i, '').replace(/^xiaomi (?=redmi|poco|mi )/i, '');
  if (/^z ?(flip|fold)/i.test(t)) return { kind: 'phone', name: 'Samsung Galaxy ' + up(t) }; if (/^tab [as]\d/i.test(t)) return { kind: 'tablet', name: 'Samsung Galaxy ' + up(t) };
  for (const [r, kind, to] of [[/^galaxy (?=tab)/i, 'tablet', 'Samsung Galaxy '], [/^galaxy (?=watch)/i, 'watch', 'Samsung Galaxy '], [/^galaxy (?=buds)/i, 'speaker', 'Samsung Galaxy '], [/^galaxy /i, 'phone', 'Samsung Galaxy '], [/^redmi (?=pad)/i, 'tablet', 'Xiaomi Redmi '], [/^redmi /i, 'phone', 'Xiaomi Redmi '], [/^mi (?=\d)/i, 'phone', 'Xiaomi Mi '], [/^xiaomi (?=\d)/i, 'phone', 'Xiaomi '], [/^poco /i, 'phone', 'POCO '], [/^pixel /i, 'phone', 'Google Pixel '], [/^huawei /i, null, 'Huawei '], [/^honor /i, 'phone', 'Honor '], [/^oneplus /i, 'phone', 'OnePlus '], [/^iphone/i, 'phone', 'iPhone'], [/^ipad/i, 'tablet', 'iPad'], [/^macbook/i, 'computer', 'MacBook'], [/^imac/i, 'computer', 'iMac']]) if (r.test(t)) return { kind, name: to + up(t.replace(r, '')).replace(/\b5g\b/i, '5G') };
  return null;
}

// → { name: [Greek, English], kind?, vague? } or null when the device said nothing useful
export function nice(raw) {
  let s = clean(raw); if (!s || EMPTY.test(s) || /^[0-9a-f]{2}([: ]?[0-9a-f]{2}){5}$/i.test(s)) return null; const both = (n, more) => ({ name: [n, n], ...more });
  if (/^(desktop|win) [a-z0-9]{6,}$/i.test(s)) return { kind: 'computer', name: ['Υπολογιστής Windows', 'Windows PC'] }; if (/^laptop [a-z0-9]{6,}$/i.test(s)) return { kind: 'computer', name: ['Φορητός υπολογιστής', 'Laptop'] };
  if (/^android( ?\d{1,2}| [0-9a-f]{6,}| device| phone)?$/i.test(s)) return { kind: 'phone', vague: true, name: ['Κινητό Android', 'Android phone'] }; if (/^(esp|tasmota|tuya|shelly)[ \w]*$/i.test(s)) return { kind: 'thing', name: ['Έξυπνη συσκευή', 'Smart device'] };
  const code = /\bSM ?([A-Z]\d{3})/i.exec(s); if (code) { const c = code[1].toUpperCase(), g = GALAXY.get(c), kind = /^[TXP]/.test(c) ? 'tablet' : c[0] === 'R' ? 'watch' : 'phone'; return both('Samsung Galaxy' + (g ? ' ' + g : kind === 'tablet' ? ' Tab' : kind === 'watch' ? ' Watch' : ''), { kind }); }
  s = s.replace(/ (?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{5,12}$/i, ''); // the random tail some makers add
  const own = OWNED.exec(s), gr = OWNED_EL.exec(s), who = gr ? gr[2] : own && !BRAND.test(own[1]) && own[1], m = model(gr ? gr[1] : who ? own[2] : s);
  if (m) return both(m.name + (who ? ' · ' + up(who) : ''), m.kind ? { kind: m.kind } : {}); return both(s === s.toLowerCase() ? up(s) : s);
}
