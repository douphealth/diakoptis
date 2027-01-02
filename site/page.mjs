// The public page, Greek and English from the same source. Every text is a pair: [Greek, English].
import { art } from '../web/draw.js';
export const ZIP = 'diakoptis-windows.zip';
const W = [
  ['Cosmote Speedport Plus 2', ['Δείχνει ποιος είναι στο Wi-Fi, κλείνει και ανοίγει το ίντερνετ', 'Shows who is on the Wi-Fi, closes and opens their internet'], 'ok'],
  ['TP-Link Deco', ['Το ίδιο, και δείχνει πόσο τραβάει κάθε συσκευή. Μόνο του ή πίσω από άλλο router', 'The same, and shows how much each device uses. On its own or behind another router'], 'ok'],
  ['FRITZ!Box, ASUS, NETGEAR, Keenetic', ['Κλείνει και ανοίγει κάθε συσκευή, κάνει επανεκκίνηση στο router', 'Closes and opens each device, restarts the router'], 'new'],
  ['UniFi, MikroTik, OpenWrt, GL.iNet', ['Κλείνει και ανοίγει κάθε συσκευή', 'Closes and opens each device'], 'new'],
  ['Android TV, Google TV', ['Ανάβει και κλείνει την τηλεόραση', 'Switches the TV on and off'], 'try'],
  [['Samsung του 2014 και του 2015', 'Samsung of 2014 and 2015'], ['Κλείνει την τηλεόραση', 'Switches the TV off'], 'try'],
  [['TP-Link Archer, router παρόχων (ZTE, Huawei) και άλλα', 'TP-Link Archer, provider boxes (ZTE, Huawei) and others'], ['Βλέπει τις συσκευές, δεν τις κλείνει. Με ένα Deco ή άλλο router της λίστας από πίσω, γίνεται', 'Sees the devices, cannot close them. With a Deco or another router of this list behind it, it can'], 'no']];
const S = { ok: ['Δοκιμασμένο σε αληθινό', 'Tried on a real one'], try: ['Σε δοκιμή', 'On trial'], new: ['Καινούριο, όχι ακόμα σε αληθινό', 'New, not on a real one yet'], no: ['Όχι ακόμα', 'Not yet'] };


// The land behind the house: far mountains, a village whose windows light up when it gets dark, cypresses.
const cot = (x, y, w, h, roof, i) => `<g transform="translate(${x} ${y})"><path class="v-wall" d="M0 ${-h}h${w}V6H0z"/><path class="v-side" d="M${w * .62} ${-h}h${w * .38}V6h-${w * .38}z"/><path class="v-roof" d="${roof ? `M-3 ${-h}l${w / 2 + 3} ${-h * .5} ${w / 2 + 3} ${h * .5}z` : `M-1 ${-h - 3}h${w + 2}v5h-${w + 2}z`}"/><rect class="v-win w${i % 4}" x="${w * .18}" y="${-h * .68}" width="5" height="7" rx="1"/>${w > 26 ? `<rect class="v-win w${(i + 2) % 4}" x="${w * .44}" y="${-h * .68}" width="5" height="7" rx="1"/>` : ''}</g>`;
const cyp = (x, y, h) => `<path class="v-tree" d="M${x} ${y}c-${h * .17} -${h * .1}-${h * .13}-${h * .62} 0-${h} ${h * .13} ${h * .38} ${h * .17} ${h * .9} 0 ${h}z"/>`;
const VILLAGE = [[330, 498, 28, 22, 1], [364, 488, 24, 26, 0], [394, 482, 34, 24, 1], [436, 478, 22, 30, 0], [464, 476, 32, 22, 1], [502, 480, 26, 26, 1], [534, 486, 34, 20, 0], [574, 496, 28, 24, 1], [412, 458, 26, 20, 0], [484, 452, 24, 20, 1], [516, 458, 24, 20, 0], [1404, 540, 30, 22, 1], [1438, 536, 24, 24, 0], [1466, 540, 32, 20, 1], [1502, 548, 26, 24, 1]];
const LAND = `<svg class="s-land" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="v-far" d="M0 520l90-58 70 30 130-108 96 74 74-40 150 92 120-66 130 74 150-120 92 62 84-46 130 86 120-54 164 78v176H0z"/><path class="v-mid" d="M0 548q190-20 320-46t300-4 250 62 280 2 210-28 240 36v130H0z"/>${[[306, 512, 64], [320, 514, 44], [608, 506, 70], [624, 510, 48], [452, 456, 40], [1384, 550, 66], [1540, 556, 72], [1556, 558, 48]].map(a => cyp(...a)).join('')}${VILLAGE.map((a, i) => cot(...a, i)).join('')}<g transform="translate(452 446)"><path class="v-wall" d="M0-26h16V6H0z"/><path class="v-roof" d="M-1-26a9 10 0 0 1 18 0z"/><path class="v-tower" d="M8-36v-9M4.500-41.500h7" fill="none" stroke-width="1.600"/><rect class="v-win w1" x="5.500" y="-18" width="5" height="9" rx="2.500"/></g></svg>`;
const LABEL = t => `<svg class="s-label" viewBox="0 0 440 330" role="img" aria-label="${t(['Σχέδιο: στο αυτοκόλλητο του router ο κωδικός της σελίδας είναι άλλος από του Wi-Fi', 'Drawing: on the router’s sticker, the page password is not the Wi-Fi one'])}"><path d="M34 60h372a26 26 0 0 1 26 26v158a26 26 0 0 1-26 26H34A26 26 0 0 1 8 244V86a26 26 0 0 1 26-26z" fill="#2f3b45"/><path d="M8 214h424v30a26 26 0 0 1-26 26H34A26 26 0 0 1 8 244z" fill="#25303a"/><path d="M70 270h40v14H70zM330 270h40v14h-40z" fill="#1b242c"/><rect x="48" y="84" width="344" height="164" rx="8" fill="#fffdf6"/><path d="M48 92a8 8 0 0 1 8-8h328a8 8 0 0 1 8 8v2H48z" fill="#fff"/><g fill="#2b1d14">${[0, 5, 8, 14, 18, 25, 28, 33, 40, 43, 49, 55, 58, 65, 70, 74].map((x, i) => `<rect x="${298 + x}" y="102" width="${i % 3 ? 2 : 3.5}" height="30"/>`).join('')}</g><g font-family="Commissioner,sans-serif" fill="#2b1d14" font-size="16"><text x="66" y="118" font-weight="750">Router</text><text x="66" y="160" fill="#6a5445">${t(['Όνομα Wi-Fi', 'Wi-Fi name'])}</text><text x="236" y="160">HOME-000000</text><text x="66" y="187" fill="#6a5445">${t(['Κωδικός Wi-Fi', 'Wi-Fi password'])}</text><text x="236" y="187">••••••••••</text><rect x="56" y="201" width="328" height="36" rx="10" fill="#ffe2a6"/><text x="66" y="225" font-weight="750">${t(['Κωδικός router', 'Router password'])}</text><text x="236" y="225" font-weight="750">••••••••</text></g><path d="M352 36c44 2 64 42 64 96 0 56-2 86-22 87" fill="none" stroke="#f0a93a" stroke-width="5" stroke-linecap="round"/><path d="m405 206-15 13 16 11" fill="none" stroke="#f0a93a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="208" y="42" text-anchor="middle" font-family="Commissioner,sans-serif" font-size="19" font-weight="700" class="s-cap">${t(['Αυτόν θέλει, τον κάτω', 'It wants the one at the bottom'])}</text></svg>`;

// Everything else it does, in four short lists. The picture beside each one comes from the app's own drawings.
const MORE = [
  ['console', ['Κλείνει όπως θέλεις', 'Closes the way you like'], [
    [['Μία συσκευή, ένα δωμάτιο ή όλο το σπίτι', 'One device, one room or the whole house'], ['Για λίγο, ή μέχρι να το ανοίξεις. Κάθε κίνηση παίρνεται πίσω.', 'For a while, or until you open it. Every move can be undone.']],
    [['Με πρόγραμμα', 'On a schedule'], ['Διαλέγεις μέρες και ώρες. Σου δείχνει αν δύο προγράμματα συμπίπτουν.', 'Pick days and times. It shows when two schedules overlap.']],
    [['Δικά σου κουμπιά', 'Buttons of your own'], ['Διάβασμα, Τραπέζι, Καληνύχτα, και όσα άλλα φτιάξεις.', 'Study, Dinner, Goodnight, and any others you make.']]]],
  ['tablet', ['Για τα παιδιά', 'For the children'], [
    [['Χρόνος για κάθε παιδί και κάθε μέρα', 'Time for each child and each day'], ['Μετράει μόνο όσο χρησιμοποιεί ίντερνετ.', 'It counts only while the internet is in use.']],
    [['Δουλειές που δίνουν χρόνο', 'Tasks that earn time'], ['Το παιδί πατάει «Το έκανα», εσύ «Μπράβο».', 'The child presses “Done”, you press “Well done”.']],
    [['Η εβδομάδα με απλά λόγια', 'The week in plain words'], ['Πόση ώρα, σε ποια συσκευή, περισσότερο ή λιγότερο από πριν.', 'How long, on which device, more or less than before.']]]],
  ['router', ['Για το δίκτυο', 'For the network'], [
    [['Ποιος τραβάει τη σύνδεση', 'Who is using the connection'], ['Mbps για κάθε συσκευή, όπου τα δίνει το router, και Speed test.', 'Mbps for each device where the router gives them, and a speed test.']],
    [['Δύο router σαν ένα', 'Two routers as one'], ['Συσκευή που έκλεισε στο ένα δεν περνάει από το άλλο.', 'A device closed on one cannot slip through the other.']],
    [['Άγνωστες συσκευές έξω', 'Strangers stay out'], ['Αν το θέλεις, κάθε καινούρια συσκευή περιμένει το ναι σου.', 'If you like, every new device waits for your yes.']]]],
  ['camera', ['Για την ησυχία σου', 'For your peace of mind'], [
    [['Σου λέει όταν κάτι χάλασε', 'It tells you when something breaks'], ['Έπεσε το ίντερνετ, έσβησε ένα Deco, μπήκε άγνωστη συσκευή.', 'The internet is down, a Deco went off, a stranger joined.']],
    [['Κάμερες και πρίζες μένουν ανοιχτές', 'Cameras and plugs stay on'], ['Δεν κλείνουν ποτέ μαζί με τα άλλα.', 'They are never closed along with the rest.']],
    [['Προσέχει τι κάνεις συχνά', 'It notices what you do often'], ['Κλείνεις την ίδια τηλεόραση κάθε βράδυ; Σε ρωτάει αν θέλεις να το κάνει μόνο του.', 'You close the same TV every night? It asks whether to do it for you.']]]]];

export function page(L, { site = '', v = '1' } = {}) {
  const t = p => Array.isArray(p) ? p[L] : p, r = L ? '../' : '', name = t(['Διακόπτης', 'Homeswitch']), desc = t(['Δες ποιος είναι στο Wi-Fi του σπιτιού και κλείσε το ίντερνετ σε όποια συσκευή ή δωμάτιο θέλεις, από μία οθόνη. Τρέχει στον υπολογιστή σου.', 'See who is on your home Wi-Fi and close the internet for any device or room from one screen. It runs on your own computer.']);
  const get = `<a class="s-btn" href="${r}download/${ZIP}" download>${t(['Κατέβασέ το για Windows', 'Download for Windows'])}</a>`;
  return `<!DOCTYPE html>
<html lang="${t(['el', 'en'])}" class="dusk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: ${t(['όλο το σπίτι σε έναν διακόπτη', 'the whole house on one switch'])}</title>
<meta name="description" content="${desc}">
<meta name="theme-color" content="#1b315b">
<meta property="og:type" content="website"><meta property="og:title" content="${t(['Όλο το σπίτι σε έναν διακόπτη', 'The whole house on one switch'])}"><meta property="og:description" content="${desc}"><meta name="twitter:card" content="summary_large_image">
${site ? `<link rel="canonical" href="${site}/${t(['', 'en/'])}"><link rel="alternate" hreflang="el" href="${site}/"><link rel="alternate" hreflang="en" href="${site}/en/"><link rel="alternate" hreflang="x-default" href="${site}/en/"><meta property="og:url" content="${site}/${t(['', 'en/'])}"><meta property="og:image" content="${site}/share.jpg">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="${r}demo/icon.svg" type="image/svg+xml">
<link rel="preload" href="${r}demo/fonts/commissioner-${t(['greek', 'latin'])}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}demo/style.css?v=${v}"><link rel="stylesheet" href="${r}site.css?v=${v}">
</head>
<body class="site">
<header class="s-top">
  <a class="mark" href="./"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 37 17v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V17z" fill="#c2613f"/><rect x="13" y="15" width="14" height="19" rx="7" fill="#fff4d8"/><circle cx="20" cy="22" r="5" fill="#2b1d14"/></svg><span>${name}</span></a>
  <nav aria-label="${t(['Μενού', 'Menu'])}"><a href="#features">${t(['Τι κάνει', 'Features'])}</a><a href="#works">${t(['Το router μου', 'My router'])}</a><a href="#install">${t(['Πώς μπαίνει', 'Set it up'])}</a><a href="${t(['en/', '../'])}" lang="${t(['en', 'el'])}">${t(['English', 'Ελληνικά'])}</a></nav>
</header>
<main>
<section class="s-hero" aria-label="${t(['Ένα απόγευμα στο σπίτι', 'An evening at home'])}">
  <div class="s-sky" aria-hidden="true"><i class="d"></i><i class="u"></i><i class="n"></i><i class="m"></i><b class="s-stars"></b><b class="s-glow" id="glow"></b><b class="s-sun" id="sun"></b><b class="s-moon" id="moon"></b>${LAND}</div>
  <h1>${t(['Όλο το σπίτι σε έναν διακόπτη', 'The whole house on one switch'])}</h1>
  <div class="s-lead"><p>${t(['Δες ποιος είναι στο Wi-Fi και κλείσε όποια συσκευή ή δωμάτιο θέλεις.', 'See who is on the Wi-Fi and close any device or room you like.'])}</p>
    <div class="s-go">${get}<a class="s-btn quiet" href="${r}demo/?lang=${t(['el', 'en'])}">${t(['Δοκίμασέ το εδώ', 'Try it here'])}</a></div></div>
  <div class="master"><div><h2>${t(['Όλο το σπίτι', 'Whole house'])}</h2><p id="count" role="status">&nbsp;</p></div><button class="rocker" type="button" role="switch" aria-checked="true" aria-label="${t(['Όλο το σπίτι', 'Whole house'])}" id="all"><i></i></button></div>
  <div class="s-house"><div class="house" id="house"></div></div><div class="tip" id="tip" hidden></div>
  <div class="s-time"><div class="s-now"><output id="clock" for="hour">19:15</output><p id="what" aria-live="polite">${t(['Το διάβασμα τελείωσε. Άνοιξαν όλα μόνα τους.', 'Homework is over. Everything opened by itself.'])}</p></div>
    <input id="hour" type="range" min="0" max="1000" value="286" step="1" aria-label="${t(['Η ώρα στο σπίτι', 'The hour at home'])}">
    <div class="s-stops">${[['1020', '17:00', ['Διάβασμα', 'Homework']], ['1230', '20:30', ['Τραπέζι', 'Dinner']], ['1320', '22:00', ['Καληνύχτα', 'Good night']], ['1860', '07:00', ['Πρωί', 'Morning']]].map(([m, h, n]) => `<button type="button" data-at="${m}"><b>${h}</b> ${t(n)}</button>`).join('')}</div></div>
</section>

<section class="s-say" id="say-it"><div class="s-in">
  <h2>${t(['Πες το με δικά σου λόγια', 'Say it in your own words'])}</h2>
  <p class="s-sub">${t(['Γράψε μια φράση και δες τα ράφια. Διαβάζεται εδώ, στη συσκευή σου, και δεν πάει πουθενά.', 'Write a sentence and watch the shelves. It is read right here, on your device, and goes nowhere.'])}</p>
  <form class="s-ask" id="ask"><label class="sr" for="sayIn">${t(['Γράψε τι θέλεις', 'Write what you want'])}</label><input id="sayIn" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="90" enterkeyhint="go" placeholder="${t(['κλείσε το τάμπλετ σε 10 λεπτά', 'close the tablet in 10 minutes'])}"><button type="submit">${t(['Κάν’ το', 'Do it'])}</button></form>
  <div class="s-tries">${t([['κλείσε τα παιδικά για 1 ώρα', 'κλείσε τις τηλεοράσεις σε 10 λεπτά', 'Νίκος +30', 'κλείσε όλα εκτός από τον εκτυπωτή', 'άνοιξε όλο το σπίτι'], ['close the kids’ room for 1 hour', 'close the TVs in 10 minutes', 'Nick +30', 'close everything except the printer', 'open the whole house']]).map(x => `<button type="button">${x}</button>`).join('')}</div>
  <p class="s-heard" id="heard" role="status">&nbsp;</p>
  <ul class="s-shelf" id="shelf"></ul>
</div></section>

<section class="s-kid" id="away"><div class="s-in">
  <div class="s-kid-t"><h2>${t(['Το παιδί ρωτάει. Εσύ απαντάς, όπου κι αν είσαι.', 'They ask. You answer, wherever you are.'])}</h2><p>${t(['Το κινητό συνδέεται μία φορά με έναν κωδικό που σκανάρεις και γίνεται εφαρμογή. Ό,τι λένε μεταξύ τους κλειδώνεται από άκρη σε άκρη.', 'A phone connects once, with a code you scan, and becomes an app. What they say to each other is encrypted end to end.'])}</p></div>
  <figure class="s-ph kid"><figcaption>${t(['Το κινητό του Νίκου', 'Nick’s phone'])}</figcaption><div class="s-scr" id="kidScr"></div></figure>
  <div class="s-wire" id="wire" aria-hidden="true"><svg viewBox="0 0 300 120"><path d="M6 78C70 8 230 8 294 78" fill="none"/></svg><i></i></div>
  <figure class="s-ph you"><figcaption>${t(['Το δικό σου', 'Yours'])}</figcaption><div class="s-scr" id="youScr"></div></figure>
</div></section>

<section class="s-more-all" id="features"><div class="s-in">
  <div class="s-app"><div><h2>${t(['Όλα σε μία οθόνη', 'Everything on one screen'])}</h2><p>${t(['Άνοιξέ την τώρα, με ένα εικονικό σπίτι. Δεν χρειάζεται εγκατάσταση.', 'Open it now, with a made-up house. Nothing to install.'])}</p><a class="s-btn" href="${r}demo/?lang=${t(['el', 'en'])}">${t(['Άνοιξε το τηλεχειριστήριο', 'Open the remote'])}</a></div>
    <a class="s-shot" href="${r}demo/?lang=${t(['el', 'en'])}" tabindex="-1" aria-hidden="true"><picture><source media="(max-width:699px)" srcset="${r}app-${t(['el', 'en'])}-phone.webp" width="780" height="1400"><img src="${r}app-${t(['el', 'en'])}.webp" width="1920" height="1200" alt="" loading="lazy" decoding="async"></picture></a></div>
  <div class="s-lists">${MORE.map(([k, h, l]) => `<section><div class="s-obj dev on k-${k}">${art(k).replace(/\bp(\d+)\b/g, `b${k}$1`)}</div><h3>${t(h)}</h3><dl>${l.map(([a, b]) => `<div><dt>${t(a)}</dt><dd>${t(b)}</dd></div>`).join('')}</dl></section>`).join('')}</div>
</div></section>

<section class="s-router" id="works"><div class="s-in">
  <div><h2>${t(['Δουλεύει με το router σου;', 'Does it work with your router?'])}</h2>
    <label for="rCheck">${t(['Γράψε τη μάρκα, ή διάλεξε:', 'Type the make, or pick one:'])}</label>
    <input id="rCheck" type="search" autocomplete="off" placeholder="${t(['π.χ. Speedport', 'e.g. Speedport'])}">
    <div class="s-chips">${['Speedport Plus 2', 'TP-Link Deco', 'FRITZ!Box', 'ASUS', 'OpenWrt', 'ZTE / Huawei'].map(n => `<button type="button" data-rpick="${n}">${n}</button>`).join('')}</div></div>
  <div class="s-verdict" id="rCheckOut" role="status" aria-live="polite"></div>
  <details><summary>${t(['Όλη η λίστα, και τι έχει δοκιμαστεί', 'The full list, and what has been tried'])}</summary>
    <ul class="s-works">${W.map(([a, b, s]) => `<li class="${s === 'new' ? 'try' : s}"><b>${t(a)}</b><span>${t(b)}</span><em>${t(S[s])}</em></li>`).join('')}</ul>
    <p class="s-note">${t(['Σε αληθινό εξοπλισμό έχουν δοκιμαστεί το Speedport Plus 2, το TP-Link Deco M4R και τα Windows 11. Τα υπόλοιπα έχουν περάσει δοκιμές σε προσομοίωση. Σε πραγματικά κινητά Android και iPhone δεν έχει επιβεβαιωθεί ακόμα.', 'Tried on real equipment: Speedport Plus 2, TP-Link Deco M4R and Windows 11. The others have passed simulated tests. Real Android and iPhone handsets are not confirmed yet.'])}</p></details>
</div></section>

<section class="s-setup" id="install"><div class="s-in">
  <div><h2>${t(['Τρία βήματα', 'Three steps'])}</h2>
    <ol><li><b>${t(['Κατέβασε το αρχείο και αποσυμπίεσέ το.', 'Download the file and unzip it.'])}</b></li><li><b>${t(['Διπλό κλικ στο «Start».', 'Double-click “Start”.'])}</b> ${t(['Αν λείπει το Node.js, σε ρωτάει πρώτα και το κατεβάζει από το nodejs.org.', 'If Node.js is missing, it asks first and gets it from nodejs.org.'])}</li><li><b>${t(['Γράψε τον κωδικό του router.', 'Type the router’s password.'])}</b> ${t(['Μία φορά. Συνήθως είναι στο αυτοκόλλητο, και δεν είναι ο κωδικός του Wi-Fi.', 'Once. It is usually on the sticker, and it is not the Wi-Fi password.'])}</li></ol>
    ${get}<p class="s-note">${t(['Για Windows 10 ή 11, σε υπολογιστή που μένει ανοιχτός. Τα Windows μπορεί να ρωτήσουν αν το εμπιστεύεσαι, γιατί δεν έχει ακόμα ψηφιακή υπογραφή. Αν το σταματήσει το antivirus, σου λέει ποιο αρχείο και τι να κάνεις.', 'For Windows 10 or 11, on a computer that stays on. Windows may ask whether you trust it, because it is not digitally signed yet. If the antivirus stops it, it tells you which file and what to do.'])}</p><p><a class="s-link" href="https://github.com/douphealth/diakoptis#install">${t(['Έχεις Mac, Linux ή Docker;', 'On a Mac, Linux or Docker?'])}</a></p></div>
  ${LABEL(t)}
</div>
<div class="s-in s-three">
  <div><h3>${t(['Τα κινητά δεν σβήνουν', 'Phones do not switch off'])}</h3><p>${t(['Χάνουν μόνο το ίντερνετ του σπιτιού. Τα δεδομένα της κάρτας τους μένουν.', 'They only lose the home internet. Their mobile data stays.'])}</p></div>
  <div><h3>${t(['Αν έχεις και δεύτερο router', 'If you have a second router'])}</h3><p>${t(['Με TP-Link Deco δουλεύει όπως είναι. Άλλο router πρέπει να μπει σε λειτουργία Access Point, και η εφαρμογή στο λέει.', 'A TP-Link Deco works as it is. Any other router has to be in access point mode, and the app tells you so.'])}</p></div>
  <div><h3>${t(['Μένει στο σπίτι σου', 'It stays at home'])}</h3><p>${t(['Κωδικοί, ονόματα και συσκευές μένουν στον υπολογιστή σου. Αν συνδέσεις κινητό, τα μηνύματα περνούν κλειδωμένα από δικό μας ενδιάμεσο στο Cloudflare. Στο Speed test το Cloudflare βλέπει τη δημόσια IP σου και ανταλλάσσονται έως 60 MB. Αυτή η σελίδα δεν έχει cookies και δεν μετράει επισκέψεις.', 'Passwords, names and devices stay on your computer. If you connect a phone, messages pass locked through our relay at Cloudflare. In a speed test, Cloudflare sees your public IP and up to 60 MB are exchanged. This page has no cookies and counts no visits.'])}</p></div>
</div></section>

<section class="s-dawn"><div class="s-in"><h2>${t(['Επτά το πρωί. Όλα άνοιξαν μόνα τους.', 'Seven in the morning. Everything opened by itself.'])}</h2><div class="s-go">${get}</div></div>
  <svg viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><radialGradient id="rise"><stop offset="0" stop-color="#fff6d6"/><stop offset=".18" stop-color="#ffe9ae" stop-opacity=".9"/><stop offset="1" stop-color="#ffe1aa" stop-opacity="0"/></radialGradient></defs><circle cx="1010" cy="250" r="330" fill="url(#rise)"/><circle cx="1010" cy="250" r="46" fill="#fffaf0"/><path d="M0 250l120-60 110 48 140-98 120 82 150-52 170 88 160-70 170 76 190-92 130 66 140-44v226H0z" fill="#b993a0"/><path d="M0 300q190-76 400-40t420 20 380-22 400 10v152H0z" fill="#8f8c86"/><path d="M0 352q260-62 560-28t560-4 480 2v98H0z" fill="#64795a"/><g transform="translate(690 236) scale(.26)"><path d="M14 120 230 0l216 120z" fill="#a84a30"/><path d="M40 116h380v220H40z" fill="#f1e3c8"/><path d="M230 0l216 120h-26v216H300V116z" fill="#000" opacity=".1"/>${[[70, 146], [190, 146], [310, 146], [70, 246], [310, 246]].map(([x, y]) => `<path d="M${x} ${y}h76v62h-76z" fill="#ffd37a"/><path d="M${x + 38} ${y}v62M${x} ${y + 31}h76" stroke="#8a5a3a" stroke-width="6"/>`).join('')}<path d="M196 236h66v100h-66z" fill="#a34c31"/></g><g fill="#3f5b41">${[[640, 330, 92], [662, 334, 64], [846, 332, 104], [872, 334, 70], [300, 340, 84], [1240, 334, 96], [1262, 336, 60]].map(([x, y, h]) => `<path d="M${x} ${y}c-${h * .17}-${h * .1}-${h * .13}-${h * .62} 0-${h} ${h * .13} ${h * .38} ${h * .17} ${h * .9} 0 ${h}z"/>`).join('')}</g><path d="M0 384q400-44 800-22t800-6v64H0z" fill="#4f6a49"/></svg>
</section>
</main>
<footer class="s-foot"><div class="s-in"><p>${t([`${name}. Ανεξάρτητο πρόγραμμα, χωρίς σχέση με τις εταιρείες που φτιάχνουν τα router και τις τηλεοράσεις.`, `${name}. An independent program, not connected with the companies that make the routers and TVs.`])}</p><p><a href="${r}notice.txt">${t(['Άδειες τρίτων', 'Third-party licences'])}</a> &nbsp; <a href="https://github.com/douphealth/diakoptis">GitHub</a></p></div></footer>
<script type="module" src="${r}site.js?v=${v}"></script>
</body>
</html>
`;
}
