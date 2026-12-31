// The public page, Greek and English from the same source. Every text is a pair: [Greek, English].
export const ZIP = 'diakoptis-windows.zip';
const W = [
  ['Cosmote Speedport Plus 2', ['Δείχνει ποιος είναι στο Wi-Fi, κλείνει και ανοίγει το ίντερνετ', 'Shows who is on the Wi-Fi, closes and opens their internet'], 'ok'],
  ['TP-Link Deco', ['Το ίδιο, και δείχνει πόσο τραβάει κάθε συσκευή. Μόνο του ή πίσω από το Speedport', 'The same, and shows how much each device uses. On its own or behind the Speedport'], 'try'],
  ['Android TV, Google TV', ['Ανάβει και κλείνει την τηλεόραση', 'Switches the TV on and off'], 'try'],
  [['Samsung του 2014 και του 2015', 'Samsung of 2014 and 2015'], ['Κλείνει την τηλεόραση', 'Switches the TV off'], 'try'],
  [['Άλλα router', 'Other routers'], ['Βλέπει τις συσκευές, δεν τις κλείνει', 'Sees the devices, cannot close them'], 'no']];
const S = { ok: ['Δοκιμασμένο σε αληθινό', 'Tried on a real one'], try: ['Σε δοκιμή', 'On trial'], no: ['Όχι ακόμα', 'Not yet'] };

export function page(L, { site = '', v = '1' } = {}) {
  const t = p => Array.isArray(p) ? p[L] : p, r = L ? '../' : '', name = t(['Διακόπτης', 'Homeswitch']), desc = t(['Δες ποιος είναι στο Wi-Fi του σπιτιού και κλείσε το ίντερνετ σε όποια συσκευή ή δωμάτιο θέλεις, από μία οθόνη. Τρέχει στον υπολογιστή σου.', 'See who is on your home Wi-Fi and close the internet for any device or room from one screen. It runs on your own computer.']);
  const get = `<a class="s-btn" href="${r}download/${ZIP}" download>${t(['Κατέβασέ το για Windows', 'Download for Windows'])}</a>`;
  return `<!DOCTYPE html>
<html lang="${t(['el', 'en'])}" class="day">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${name}: ${t(['όλο το σπίτι σε έναν διακόπτη', 'the whole house on one switch'])}</title>
<meta name="description" content="${desc}">
<meta name="theme-color" content="#7fb6cf">
<meta property="og:type" content="website"><meta property="og:title" content="${t(['Όλο το σπίτι σε έναν διακόπτη', 'The whole house on one switch'])}"><meta property="og:description" content="${desc}"><meta name="twitter:card" content="summary_large_image">
${site ? `<link rel="canonical" href="${site}/${t(['', 'en/'])}"><link rel="alternate" hreflang="el" href="${site}/"><link rel="alternate" hreflang="en" href="${site}/en/"><link rel="alternate" hreflang="x-default" href="${site}/en/"><meta property="og:url" content="${site}/${t(['', 'en/'])}"><meta property="og:image" content="${site}/share.jpg">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="${r}demo/icon.svg" type="image/svg+xml">
<link rel="preload" href="${r}demo/fonts/commissioner-${t(['greek', 'latin'])}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}demo/style.css?v=${v}"><link rel="stylesheet" href="${r}site.css?v=${v}">
</head>
<body class="site">
<header class="s-top">
  <a class="mark" href="${t(['./', './'])}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 37 17v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V17z" fill="#c2613f"/><rect x="13" y="15" width="14" height="19" rx="7" fill="#fff4d8"/><circle cx="20" cy="22" r="5" fill="#2b1d14"/></svg><span>${name}</span></a>
  <nav aria-label="${t(['Μενού', 'Menu'])}"><a href="#features">${t(['Τι κάνει', 'Features'])}</a><a href="#install">${t(['Πώς μπαίνει', 'Set it up'])}</a><a href="#works">${t(['Με τι δουλεύει', 'What it works with'])}</a><a href="${t(['en/', '../'])}" lang="${t(['en', 'el'])}">${t(['English', 'Ελληνικά'])}</a></nav>
</header>
<main>
<section class="s-story" aria-label="${t(['Ένα απόγευμα στο σπίτι', 'An evening at home'])}">
  <div class="s-scene"><div class="s-sky"><i class="d"></i><i class="u"></i><i class="n"></i></div><div class="s-ground"></div><div class="house" id="house"></div><div class="tip" id="tip" hidden></div></div>
  <div class="s-steps">
    <article data-scene="day" class="s-hero"><h1>${t(['Όλο το σπίτι σε έναν διακόπτη', 'The whole house on one switch'])}</h1>
      <p>${t(['Δες ποιος είναι στο Wi-Fi και κλείσε όποια συσκευή ή δωμάτιο θέλεις. Μένει κλειστό μέχρι να το ανοίξεις εσύ. <span>Πάτησε τον διακόπτη, ή μια συσκευή μέσα στο σπίτι.</span>', 'See who is on the Wi-Fi and close any device or room you like. It stays closed until you open it. <span>Press the switch, or a device inside the house.</span>'])}</p>
      <div class="master"><div><h2>${t(['Όλο το σπίτι', 'Whole house'])}</h2><p id="count" role="status">&nbsp;</p></div><button class="rocker" type="button" role="switch" aria-checked="true" aria-label="${t(['Όλο το σπίτι', 'Whole house'])}" id="all"><i></i></button></div>
      <div class="s-go">${get}<a class="s-btn quiet" href="${r}demo/">${t(['Άνοιξε το τηλεχειριστήριο', 'Open the remote'])}</a></div></article>
    <article data-scene="study"><h2>${t(['Ώρα για διάβασμα', 'Homework time'])}</h2><p>${t(['Κλείνεις την παιχνιδομηχανή και το τάμπλετ για δύο ώρες. Μετά ανοίγουν μόνα τους.', 'Close the console and the tablet for two hours. Then they open by themselves.'])}</p></article>
    <article data-scene="table"><h2>${t(['Όλοι στο τραπέζι', 'Everyone at the table'])}</h2><p>${t(['Ένα πάτημα για τα κινητά, ένα για τις τηλεοράσεις. Ο υπολογιστής που τρέχει το πρόγραμμα δεν κλείνει ποτέ.', 'One press for the phones, one for the TVs. The computer that runs the program is never closed.'])}</p></article>
    <article data-scene="bed"><h2>${t(['Καληνύχτα', 'Good night'])}</h2><p>${t(['Όλα χωρίς ίντερνετ ως τις επτά το πρωί, με μία κίνηση.', 'Everything offline until seven in the morning, in one move.'])}</p></article>
  </div>
</section>
<section class="s-band" id="features" data-scene="day"><div class="s-in">
  <h2>${t(['Όλο το δίκτυο του σπιτιού, με ένα πάτημα', 'Your whole home Wi-Fi, one tap away'])}</h2>
  <div class="s-feats">
    <div class="s-feat"><h3>${t(['Χρόνος για κάθε παιδί', 'Time for each child'])}</h3><p>${t(['Δύο ώρες τις καθημερινές, τρεις το Σαββατοκύριακο. Μετράει μόνο όσο το παιδί χρησιμοποιεί ίντερνετ, και όταν τελειώσει κλείνουν όλες οι συσκευές του.', 'Two hours on weekdays, three on weekends. It counts only while the child is using the internet, and when it runs out all of their devices close.'])}</p></div>
    <div class="s-feat"><h3>${t(['Το παιδί ζητάει, εσύ απαντάς', 'They ask, you answer'])}</h3><p>${t(['Το παιδί βλέπει στο κινητό του πόσος χρόνος μένει και ζητάει λίγο ακόμα. Εσύ πατάς Ναι, Μόνο 15 λεπτά ή Όχι τώρα.', 'The child sees on their phone how much time is left and asks for a little more. You press Yes, Only 15 minutes or Not now.'])}</p></div>
    <div class="s-feat"><h3>${t(['Η εβδομάδα με απλά λόγια', 'The week in plain words'])}</h3><p>${t(['Πόση ώρα τη μέρα, σε ποια συσκευή, και αν ήταν περισσότερο ή λιγότερο από την προηγούμενη εβδομάδα.', 'How long each day, on which device, and whether it was more or less than the week before.'])}</p></div>
    <div class="s-feat"><h3>${t(['Σου λέει όταν κάτι χάλασε', 'It tells you when something breaks'])}</h3><p>${t(['Έπεσε το ίντερνετ, έσβησε ένα Deco, μπήκε άγνωστη συσκευή: το βλέπεις στον υπολογιστή και, αν θέλεις, στο κινητό σου όπου κι αν είσαι.', 'The internet is down, a Deco went off, a stranger joined: you see it on the computer and, if you like, on your phone wherever you are.'])}</p></div>
    <div class="s-feat"><h3>${t(['Σενάρια με ένα κουμπί', 'One-tap scenes'])}</h3><p>${t(['Όλα ανοιχτά, Διάβασμα (2 ώρες), Τραπέζι (1 ώρα), Καληνύχτα (ως τις 07:00) — συν όσα δικά σου κουμπιά θέλεις.', 'All online, Study time (2h), Dinner (1h), Goodnight (until 07:00) — plus unlimited custom buttons with instant Undo.'])}</p></div>
    <div class="s-feat"><h3>${t(['Αυτόματο πρόγραμμα', 'Automatic schedules'])}</h3><p>${t(['Ορίζεις μέρες και ώρες για ύπνο ή διάβασμα. Αν ανοίξεις κάτι χειροκίνητα, το πρόγραμμα σέβεται την επιλογή σου.', 'Set daily or overnight quiet hours. If you manually restore a device, the schedule respects your choice for that window.'])}</p></div>
    <div class="s-feat"><h3>${t(['Δωμάτια', 'Rooms'])}</h3><p>${t(['Ένας διακόπτης για κάθε δωμάτιο. Ό,τι κλείσεις μένει κλειστό, ακόμα κι αν γίνει επανεκκίνηση το router ή αν η συσκευή λείπει και γυρίσει αργότερα. Κάμερες και έξυπνες πρίζες δεν κλείνουν ποτέ μαζί με τα άλλα.', 'One switch for every room. What you close stays closed, even if the router restarts or the device is out and comes back later. Cameras and smart plugs are never closed along with the rest.'])}</p></div>
    <div class="s-feat"><h3>${t(['Speedport και Deco μαζί', 'Speedport and Deco together'])}</h3><p>${t(['Αν το σπίτι έχει δύο δίκτυα, τα δείχνει σαν ένα. Συσκευή που έκλεισε στο ένα δεν γλιτώνει περνώντας στο άλλο.', 'If the house has two networks, it shows them as one. A device closed on one cannot slip through the other.'])}</p></div>
    <div class="s-feat"><h3>${t(['Άγνωστες συσκευές έξω', 'Strangers stay out'])}</h3><p>${t(['Με έναν διακόπτη, κάθε συσκευή που μπαίνει πρώτη φορά στο Wi-Fi μένει χωρίς ίντερνετ μέχρι να την εγκρίνεις.', 'With one switch, any device that joins the Wi-Fi for the first time stays offline until you approve it.'])}</p></div>
  </div>
</div></section>
<section class="s-band" id="install" data-scene="day"><div class="s-in s-two">
  <div><h2>${t(['Πώς μπαίνει στο σπίτι σου', 'Set it up at home'])}</h2>
    <ol><li><b>${t(['Κατέβασε το αρχείο και αποσυμπίεσέ το.', 'Download the file and unzip it.'])}</b></li><li><b>${t(['Διπλό κλικ στο «Start».', 'Double-click “Start”.'])}</b> ${t(['Βάζει ένα εικονίδιο στην επιφάνεια εργασίας. Αν λείπει το Node.js, σε ρωτάει πρώτα και το κατεβάζει από το nodejs.org.', 'It puts an icon on the desktop. If Node.js is missing, it asks first and gets it from nodejs.org.'])}</li><li><b>${t(['Γράψε τον κωδικό του router.', 'Type the router’s password.'])}</b> ${t(['Είναι στο αυτοκόλλητό του, όχι ο κωδικός του Wi-Fi. Αν έχεις και Deco, θα σου ζητήσει μία φορά και τον κωδικό της εφαρμογής Deco.', 'It is on its sticker, and it is not the Wi-Fi password. If you also have a Deco, it asks once for the password of the Deco app.'])}</li></ol>
    ${get}<p class="s-note">${t(['Θέλει Windows 10 ή 11, σε υπολογιστή που μένει ανοιχτός. Τα Windows μπορεί να σε ρωτήσουν αν το εμπιστεύεσαι, γιατί δεν έχει ακόμα ψηφιακή υπογραφή.', 'Needs Windows 10 or 11, on a computer that stays on. Windows may ask whether you trust it, because it is not digitally signed yet.'])}</p></div>
  <svg class="s-label" viewBox="0 0 440 330" role="img" aria-label="${t(['Σχέδιο: στο αυτοκόλλητο του router ο κωδικός της σελίδας είναι άλλος από του Wi-Fi', 'Drawing: on the router’s sticker, the page password is not the Wi-Fi one'])}"><path d="M34 60h372a26 26 0 0 1 26 26v158a26 26 0 0 1-26 26H34A26 26 0 0 1 8 244V86a26 26 0 0 1 26-26z" fill="#2f3b45"/><path d="M8 214h424v30a26 26 0 0 1-26 26H34A26 26 0 0 1 8 244z" fill="#25303a"/><path d="M70 270h40v14H70zM330 270h40v14h-40z" fill="#1b242c"/><rect x="48" y="84" width="344" height="164" rx="8" fill="#fffdf6"/><path d="M48 92a8 8 0 0 1 8-8h328a8 8 0 0 1 8 8v2H48z" fill="#fff"/><g fill="#2b1d14">${[0, 5, 8, 14, 18, 25, 28, 33, 40, 43, 49, 55, 58, 65, 70, 74].map((x, i) => `<rect x="${298 + x}" y="102" width="${i % 3 ? 2 : 3.5}" height="30"/>`).join('')}</g><g font-family="Commissioner,sans-serif" fill="#2b1d14" font-size="16"><text x="66" y="118" font-weight="750">Router</text><text x="66" y="160" fill="#6a5445">${t(['Όνομα Wi-Fi', 'Wi-Fi name'])}</text><text x="236" y="160">HOME-000000</text><text x="66" y="187" fill="#6a5445">${t(['Κωδικός Wi-Fi', 'Wi-Fi password'])}</text><text x="236" y="187">••••••••••</text><rect x="56" y="201" width="328" height="36" rx="10" fill="#ffe2a6"/><text x="66" y="225" font-weight="750">${t(['Κωδικός router', 'Router password'])}</text><text x="236" y="225" font-weight="750">••••••••</text></g><path d="M352 36c44 2 64 42 64 96 0 56-2 86-22 87" fill="none" stroke="#f0a93a" stroke-width="5" stroke-linecap="round"/><path d="m405 206-15 13 16 11" fill="none" stroke="#f0a93a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="208" y="42" text-anchor="middle" font-family="Commissioner,sans-serif" font-size="19" font-weight="700" class="s-cap">${t(['Αυτόν θέλει, τον κάτω', 'It wants the one at the bottom'])}</text></svg>
</div></section>
<section class="s-band alt" id="works"><div class="s-in"><h2>${t(['Με τι δουλεύει σήμερα', 'What it works with today'])}</h2>
  <ul class="s-works">${W.map(([a, b, s]) => `<li class="${s}"><b>${t(a)}</b><span>${t(b)}</span><em>${t(S[s])}</em></li>`).join('')}</ul></div></section>
<section class="s-band"><div class="s-in s-three">
  <div><h3>${t(['Τα κινητά δεν σβήνουν', 'Phones do not switch off'])}</h3><p>${t(['Χάνουν μόνο το ίντερνετ του σπιτιού. Τα δεδομένα της κάρτας τους μένουν.', 'They only lose the home internet. Their mobile data stays.'])}</p></div>
  <div><h3>${t(['Αν έχεις και δεύτερο router', 'If you have a second router'])}</h3><p>${t(['Με TP-Link Deco δουλεύει όπως είναι. Άλλο router πρέπει να μπει σε λειτουργία Access Point, αλλιώς κρύβει τις συσκευές του, και η εφαρμογή στο λέει.', 'A TP-Link Deco works as it is. Any other router has to be in access point mode, otherwise it hides its devices, and the app tells you so.'])}</p></div>
  <div><h3>${t(['Μένει στο σπίτι σου', 'It stays at home'])}</h3><p>${t(['Κωδικοί, ονόματα και συσκευές μένουν στον υπολογιστή σου. Αν ζητήσεις μηνύματα στο κινητό, περνούν από το ntfy.sh χωρίς ονόματα. Αυτή η σελίδα δεν έχει cookies και δεν μετράει επισκέψεις.', 'Passwords, names and devices stay on your computer. If you ask for phone messages, they go through ntfy.sh without names. This page has no cookies and counts no visits.'])}</p></div>
</div></section>
</main>
<footer class="s-foot"><div class="s-in"><p>${t([`${name}. Ανεξάρτητο πρόγραμμα, χωρίς σχέση με την Cosmote, την TP-Link, τη Samsung ή τη Google.`, `${name}. An independent program, not connected with Cosmote, TP-Link, Samsung or Google.`])}</p><p><a href="${r}notice.txt">${t(['Άδειες τρίτων', 'Third-party licences'])}</a></p></div></footer>
<script type="module" src="${r}site.js?v=${v}"></script>
</body>
</html>
`;
}
