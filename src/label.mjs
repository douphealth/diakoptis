// Turns what the network says about a device into a name a person understands.
import { nice } from './names.mjs';
const clean = s => String(s || '').replace(/[_]+/g, ' ').replace(/\.local$/i, '').replace(/\s+/g, ' ').trim();
const MAKERS = [[/samsung/i, 'Samsung'], [/xiaomi|\bmi ?tv\b|\bmitv|\bredmi\b/i, 'Xiaomi'], [/nintendo/i, 'Nintendo'], [/sony interactive/i, 'PlayStation'], [/sony/i, 'Sony'], [/apple/i, 'Apple'], [/lg electronics|lg innotek/i, 'LG'], [/google|nest labs/i, 'Google'], [/amazon/i, 'Amazon'], [/huawei|honor/i, 'Huawei'], [/oneplus/i, 'OnePlus'], [/oppo/i, 'OPPO'], [/realme/i, 'realme'], [/motorola/i, 'Motorola'], [/microsoft/i, 'Microsoft'], [/hewlett|^hp /i, 'HP'], [/canon/i, 'Canon'], [/epson/i, 'Epson'], [/brother/i, 'Brother'], [/bambu/i, 'Bambu Lab'], [/philips|signify/i, 'Philips'], [/tcl/i, 'TCL'], [/hisense/i, 'Hisense'], [/panasonic/i, 'Panasonic'], [/sonos/i, 'Sonos'], [/bose/i, 'Bose'], [/roborock/i, 'Roborock'], [/ecovacs/i, 'Ecovacs'], [/tuya/i, 'Tuya'], [/shelly|allterco/i, 'Shelly'], [/tp-?link/i, 'TP-Link'], [/ezviz|hikvision/i, 'EZVIZ'], [/reolink/i, 'Reolink'], [/ring llc/i, 'Ring'], [/skyworth/i, 'Skyworth'], [/roku/i, 'Roku'], [/lenovo/i, 'Lenovo'], [/dell/i, 'Dell'], [/asus/i, 'ASUS'], [/acer/i, 'Acer'], [/garmin/i, 'Garmin'], [/fitbit/i, 'Fitbit']];
export const makerName = (...s) => { for (const x of s) for (const [r, n] of MAKERS) if (x && r.test(x)) return n; return ''; };
export const isPrivateMac = m => /^.[26AE]/i.test(m || '');

const ROOMS = [['bedroom', /bed ?room|υπνοδωμ|κρεβατοκ|\bbed\b/i], ['living', /living|lounge|salon|σαλόν|καθιστικ|saloni/i], ['kids', /kid|child|παιδικ|\bboys?\b|\bgirls?\b/i], ['kitchen', /kitchen|κουζίν|kouzina/i], ['office', /office|study|γραφεί|desk/i]];
const roomOf = (...s) => { for (const x of s) for (const [id, r] of ROOMS) if (x && r.test(x)) return id; return null; };

const ROUTER_KIND = { phone: 'phone', pc: 'computer', laptop: 'computer', computer: 'computer', tablet: 'tablet', tv: 'tv', television: 'tv', game_console: 'console', gaming: 'console', console: 'console', printer: 'printer', speaker: 'speaker', camera: 'camera', ip_camera: 'camera', iot_device: 'thing', iot: 'thing', light: 'thing', switch: 'thing', plug: 'thing', wearable: 'watch', watch: 'watch', set_top_box: 'box', streaming: 'box' };
const WORDS = [['box', /\btv ?box|chromecast|fire ?tv|firestick|shield|apple ?tv|mi ?box|set-?top|streamer|google tv/i], ['tv', /\btv\b|television|bravia|\[tv\]|webos|mitv|smarttv|τηλεόρ/i], ['console', /playstation|\bps[345]\b|xbox|nintendo|switch|steam ?deck/i], ['tablet', /ipad|tablet|\btab\b|galaxy-?tab|sm-[tx]\d/i], ['phone', /iphone|galaxy|pixel|redmi|\bpoco\b|\bmi ?\d|xiaomi-?\d|huawei|honor|oneplus|oppo|realme|phone|sm-[agnsf]\d|κινητό|android-/i], ['watch', /watch|fitbit|garmin|\bband\b/i], ['computer', /macbook|imac|laptop|desktop|\bpc\b|thinkpad|surface|notebook|win-|υπολογιστ/i], ['printer', /printer|laserjet|officejet|deskjet|envy|epson|canon|brother|bambu|3dprint|\bx1c?\b|\bp1[sp]\b|\ba1\b/i], ['camera', /camera|\bcam\b|ezviz|reolink|doorbell|ring-/i], ['speaker', /speaker|sonos|homepod|echo|alexa|nest ?(mini|audio)|google ?home|soundbar|bose/i], ['thing', /plug|bulb|light|lamp|sensor|thermostat|vacuum|roborock|robot|shelly|tasmota|esp[-_]|tuya|smart ?life|washer|dryer|fridge|aircon|\bac\b|boiler/i]];
const byWords = s => { for (const [k, r] of WORDS) if (r.test(s)) return k; return null; };

export const KIND_NAME = { tv: ['Τηλεόραση', 'TV'], box: ['TV Box', 'TV box'], console: ['Παιχνιδομηχανή', 'Game console'], phone: ['Κινητό', 'Phone'], tablet: ['Τάμπλετ', 'Tablet'], computer: ['Υπολογιστής', 'Computer'], printer: ['Εκτυπωτής', 'Printer'], speaker: ['Ηχείο', 'Speaker'], camera: ['Κάμερα', 'Camera'], watch: ['Ρολόι', 'Watch'], thing: ['Έξυπνη συσκευή', 'Smart device'], router: ['Router', 'Router'], unknown: ['Άγνωστη συσκευή', 'Unknown device'] };
const HOME = { tv: 'living', box: 'living', console: 'kids', computer: 'office', printer: 'office', speaker: 'living', camera: 'hall', thing: 'kitchen', phone: 'hall', tablet: 'bedroom', watch: 'bedroom', router: 'hall', unknown: 'hall' };

// d: { mac, routerName, routerType, maker (from the address), hints, self, node }
export function describe(d) {
  const h = d.hints || {}, u = h.upnp || {}, s = h.samsung, t = h.text || {}, said = [u.name, u.model, t.fn, t.md, s?.name, s?.modelName, ...(h.names || [])].map(clean).filter(Boolean).join(' | ');
  const given = clean(d.routerName), own = nice(d.routerName), generic = !own;
  const maker = makerName(s && 'samsung', u.maker, t.md, said, given, d.maker);
  let kind = d.node ? 'router' : null, model = '';
  if (!kind && s) kind = 'tv'; if (!kind && h.droid) kind = /\bbox\b|stick|shield|chromecast/i.test(said) || !/tv/i.test(said) ? 'box' : 'tv'; if (!kind && (h.roku || h.lg)) kind = 'tv';
  if (!kind && (h.services || []).some(x => /_ipp|_printer/.test(x))) kind = 'printer'; if (!kind && (h.services || []).some(x => /_sonos/.test(x))) kind = 'speaker';
  if (!kind && maker === 'Nintendo' || !kind && maker === 'PlayStation') kind = 'console'; if (!kind && maker === 'Bambu Lab') kind = 'printer';
  if (!kind && own?.kind) kind = own.kind; if (!kind && !generic) kind = byWords(given); if (!kind && said) kind = byWords(said); if (!kind) kind = ROUTER_KIND[String(d.routerType || '').toLowerCase()] || null;
  if (!kind && d.self) kind = 'computer'; const guess = !kind || !!own?.vague; if (!kind) kind = isPrivateMac(d.mac) ? 'phone' : ['Garmin', 'Fitbit'].includes(maker) ? 'watch' : ['Tuya', 'Shelly', 'Roborock', 'Ecovacs'].includes(maker) ? 'thing' : ['EZVIZ', 'Reolink', 'Ring'].includes(maker) ? 'camera' : ['HP', 'Canon', 'Epson', 'Brother'].includes(maker) ? 'printer' : 'unknown';
  if (s?.modelName) model = s.modelName; else if (u.model && !/^tv box$/i.test(u.model)) model = u.model; else if (t.md) model = t.md;
  const inch = s && /^[A-Z]{2}(\d{2})/.exec(s.modelName || ''), [el, en] = KIND_NAME[kind]; let name;
  if (d.self) name = ['Αυτός ο υπολογιστής', 'This computer'];
  else if (kind === 'router') name = [`${d.main ? 'Κεντρικό router' : 'Δεύτερο router'}${given && !generic ? ' · ' + given : ''}`, `${d.main ? 'Main router' : 'Second router'}${given && !generic ? ' · ' + given : ''}`];
  else if (kind === 'tv') name = [`${el}${maker ? ' ' + maker : ''}${inch ? ` ${inch[1]}″` : ''}`, `${maker ? maker + ' ' : ''}${en}${inch ? ` ${inch[1]}″` : ''}`];
  else if (kind === 'box') name = maker && maker !== 'Skyworth' && !/box/i.test(maker) ? [`${maker} TV Box`, `${maker} TV box`] : [el, en];
  else if (kind === 'console') name = maker === 'Nintendo' ? ['Nintendo Switch', 'Nintendo Switch'] : maker === 'PlayStation' ? ['PlayStation', 'PlayStation'] : own ? own.name : [el, en];
  else if (own) name = own.name;
  else name = guess && kind === 'phone' ? ['Άγνωστο κινητό', 'Unnamed phone'] : [`${el}${maker ? ' ' + maker : ''}`, `${maker ? maker + ' ' : ''}${kind === 'unknown' && maker ? 'device' : en}`];
  return { kind, name, maker, model, guess, said: given && !(name[0] === given) ? given : '', room: roomOf(said, given) || HOME[kind] || 'hall' };
}

// Which way, if any, the device itself can be switched off.
export function powerWay(h) { if (!h) return null; if (h.droid) return 'androidtv'; const m = /^(\d\d)_/.exec(h.samsung?.model || ''); if (h.samsung && m && +m[1] >= 14 && +m[1] <= 15) return 'samsung-h'; return null; }
