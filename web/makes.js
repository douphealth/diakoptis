// What a person needs to know about each make of router: where its password is, what has to be switched on first, what usually goes wrong.
// Every text is a pair: [Greek, English]. `name` says whether the user name is asked openly ('ask'), or tucked away because it is almost always the same.
const LOCAL = ['Είναι ο λογαριασμός στο cloud.', 'It is the cloud account.'], WIFI = ['Είναι ο κωδικός του Wi-Fi.', 'It is the Wi-Fi password.'], OLD = ['Τον έχεις αλλάξει κάποτε.', 'You changed it once.'], USER = ['Το όνομα χρήστη είναι άλλο.', 'The user name is different.'];
export const MAKES = {
  speedport: {
    label: 'Cosmote Speedport Plus 2', tried: true,
    where: ['Ο κωδικός είναι στο αυτοκόλλητο πάνω στο router. Προσοχή: γράφει δύο, και δεν είναι αυτός του Wi-Fi.', 'The password is on the sticker of the router. Careful: there are two, and it is not the Wi-Fi one.'],
    why: [[WIFI, ['Το αυτοκόλλητο έχει δύο: ένας είναι για το Wi-Fi, άλλος για τη σελίδα του router.', 'The sticker has two: one for Wi-Fi, another for the router page.']], [OLD, ['Τότε του αυτοκόλλητου δεν ισχύει πια.', 'Then the one on the sticker no longer works.']]],
  },
  deco: {
    label: 'TP-Link Deco', tried: true, name: 'none',
    where: ['Είναι ο κωδικός με τον οποίο μπαίνεις στην εφαρμογή Deco στο κινητό. Δεν είναι ο κωδικός του Wi-Fi.', 'It is the password you use in the Deco app on your phone. It is not the Wi-Fi password.'],
    why: [[OLD, ['Το Deco κρατάει δικό του αντίγραφο και μπορεί να έχει μείνει στον παλιό κωδικό TP-Link.', 'The Deco keeps a copy of its own and may still have your previous TP-Link password.']], [WIFI, ['Το Deco ζητάει τον κωδικό του λογαριασμού TP-Link.', 'The Deco asks for the password of your TP-Link account.']]],
  },
  fritz: {
    label: 'FRITZ!Box', user: ['Βρίσκεται μόνο του. Συμπλήρωσέ το μόνο αν έχεις φτιάξει δικό σου χρήστη.', 'Found by itself. Fill it in only if you made a user of your own.'],
    where: ['Είναι ο κωδικός της σελίδας fritz.box. Αν δεν τον άλλαξες, είναι στο αυτοκόλλητο κάτω από το FRITZ!Box.', 'It is the password of the fritz.box page. If you never changed it, it is on the sticker under the FRITZ!Box.'],
    first: ['Στο fritz.box: Home Network → Network → Network Settings, και τσέκαρε «Allow access for applications».', 'In fritz.box: Home Network → Network → Network Settings, and tick “Allow access for applications”.'],
    why: [[WIFI, ['Το αυτοκόλλητο έχει δύο: ο ένας λέγεται «WLAN network key», ο άλλος «FRITZ!Box password». Θέλει τον δεύτερο.', 'The sticker has two: the “WLAN network key” and the “FRITZ!Box password”. It wants the second.']], [USER, ['Αν στο fritz.box διαλέγεις χρήστη πριν τον κωδικό, γράψε εδώ τον ίδιο χρήστη.', 'If fritz.box asks you to pick a user first, type the same user here.']]],
  },
  keenetic: {
    label: 'Keenetic',
    where: ['Είναι ο κωδικός που έβαλες όταν έστησες το Keenetic, ο ίδιος με τη σελίδα my.keenetic.net.', 'It is the password you set when you set up the Keenetic, the same as on my.keenetic.net.'],
    why: [[WIFI, ['Θέλει τον κωδικό του διαχειριστή.', 'It wants the administrator password.']], [USER, ['Συνήθως είναι admin. Αν έφτιαξες άλλον χρήστη, πρέπει να έχει πλήρη δικαιώματα.', 'It is usually admin. A user of your own needs full rights.']]],
  },
  unifi: {
    label: 'UniFi', name: 'ask', blank: true,
    where: ['Θέλει έναν τοπικό διαχειριστή, όχι τον λογαριασμό ui.com. Φτιάξ’ τον μία φορά: UniFi → Settings → Admins & Users → Create New, με «Restrict to local access only».', 'It needs a local admin, not your ui.com account. Make one once: UniFi → Settings → Admins & Users → Create New, with “Restrict to local access only”.'],
    why: [[LOCAL, ['Ο λογαριασμός ui.com ζητάει και κωδικό μιας χρήσης, γι’ αυτό δεν γίνεται. Θέλει τοπικό διαχειριστή.', 'The ui.com account also asks for a one-time code, so it cannot be used. It needs a local admin.']], [['Ο χρήστης βλέπει μόνο.', 'The user can only look.'], ['Χρειάζεται δικαιώματα διαχειριστή στο Network.', 'It needs admin rights for Network.']]],
  },
  asus: {
    label: 'ASUS',
    where: ['Είναι ο κωδικός της σελίδας asusrouter.com (ή router.asus.com), που έβαλες όταν το έστησες.', 'It is the password of the asusrouter.com page (or router.asus.com), set when you set it up.'],
    why: [[WIFI, ['Το ASUS έχει χωριστό κωδικό για τη σελίδα του.', 'ASUS has a separate password for its page.']], [USER, ['Συνήθως είναι admin, αλλά στο στήσιμο μπορεί να έβαλες άλλο.', 'It is usually admin, but you may have chosen another at setup.']]],
  },
  netgear: {
    label: 'NETGEAR',
    where: ['Είναι ο κωδικός της σελίδας routerlogin.net. Δεν είναι ο λογαριασμός NETGEAR.', 'It is the password of the routerlogin.net page. It is not your NETGEAR account.'],
    why: [[LOCAL, ['Ο λογαριασμός NETGEAR της εφαρμογής Nighthawk είναι άλλος. Θέλει αυτόν του ίδιου του router.', 'The NETGEAR account of the Nighthawk app is another one. It wants that of the router itself.']], [WIFI, ['Το router έχει δικό του κωδικό.', 'The router has a password of its own.']]],
  },
  mikrotik: {
    label: 'MikroTik', name: 'ask',
    where: ['Είναι το όνομα και ο κωδικός που βάζεις στο WinBox ή στο WebFig.', 'It is the user and password you use in WinBox or WebFig.'],
    first: ['Θέλει RouterOS 7 και ανοιχτή υπηρεσία www-ssl ή www (IP → Services). Ο χρήστης χρειάζεται read, write, rest-api και, για επανεκκίνηση, reboot.', 'It needs RouterOS 7 and the www-ssl or www service on (IP → Services). The user needs read, write, rest-api and, for restarting, reboot.'],
    why: [[USER, ['Ο admin μπορεί να είναι κλειστός. Γράψε τον δικό σου χρήστη.', 'The admin user may be disabled. Type your own.']], [['Δεν επιτρέπεται το REST.', 'REST is not allowed.'], ['Στο System → Users → Groups, η ομάδα του χρήστη χρειάζεται το rest-api.', 'In System → Users → Groups the user’s group needs rest-api.']]],
  },
  openwrt: {
    label: 'OpenWrt, GL.iNet',
    where: ['Είναι ο κωδικός της σελίδας LuCI (του χρήστη root). Στα GL.iNet είναι ο ίδιος με της σελίδας τους.', 'It is the password of the LuCI page (user root). On GL.iNet it is the same as on their page.'],
    why: [[WIFI, ['Θέλει τον κωδικό του διαχειριστή.', 'It wants the administrator password.']], [['Δεν έχει βάλει κανείς κωδικό.', 'No password was ever set.'], ['Βάλε έναν στο LuCI: System → Administration.', 'Set one in LuCI: System → Administration.']]],
  },
};
export const makeOf = kind => MAKES[kind] || { label: '', where: ['Είναι ο κωδικός της σελίδας του router. Δεν είναι του Wi-Fi.', 'It is the password of the router’s page. It is not the Wi-Fi one.'], why: [[WIFI, ['Το router έχει δικό του κωδικό.', 'The router has a password of its own.']], [OLD, ['Τότε του αυτοκόλλητου δεν ισχύει.', 'Then the one on the sticker no longer works.']]] };
export const SUPPORTED = Object.values(MAKES).map(m => m.label);

// A router that looks like one we know but did not open its door: what to switch on.
export const nearly = title => /fritz/i.test(title) ? MAKES.fritz.first : /routeros|mikrotik|webfig/i.test(title) ? MAKES.mikrotik.first
  : /luci|openwrt/i.test(title) ? ['Θέλει το LuCI με το uhttpd-mod-ubus, όπως έρχεται στο κανονικό OpenWrt.', 'It needs LuCI with uhttpd-mod-ubus, as standard OpenWrt comes.']
  : /unifi|asus|netgear|keenetic/i.test(title) ? ['Το μοντέλο αυτό δεν άνοιξε τη γνωστή του πόρτα. Βάλε την τελευταία έκδοση λογισμικού του και δοκίμασε ξανά.', 'This model did not open its usual door. Install its latest firmware and try again.'] : null;
export const REPO = 'https://github.com/douphealth/diakoptis';
