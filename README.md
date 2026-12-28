# Διακόπτης (Homeswitch)

Όλες οι συσκευές του σπιτιού σε ένα τηλεχειριστήριο: ποιος είναι στο Wi-Fi, κόψε ή άνοιξε το ίντερνετ σε όποια συσκευή θέλεις.

**Ζωντανά:** https://diakoptis.pages.dev/

![Η σελίδα](site/share.jpg)

Έχει δύο κομμάτια, γιατί μια σελίδα στο ίντερνετ δεν μπορεί να μιλήσει στο router ενός σπιτιού:

| | Πού τρέχει | Τι είναι |
|---|---|---|
| **Η σελίδα** (`site/`) | Στο ίντερνετ, π.χ. Cloudflare Pages | Ένα ζωντανό σπίτι για δοκιμή, και το αρχείο για κατέβασμα |
| **Το πρόγραμμα** (`src/`, `web/`) | Σε έναν υπολογιστή στο σπίτι | Ο αληθινός έλεγχος, μέσα από το κεντρικό router |

## Ανέβασε μια αλλαγή στη σελίδα

Η σελίδα είναι το έργο `diakoptis` στο Cloudflare Pages. Μια αλλαγή στο GitHub δεν ανεβαίνει μόνη της. Σε PowerShell, μέσα στον φάκελο:

```powershell
$env:SITE_URL = 'https://diakoptis.pages.dev'
node build.mjs
npx wrangler pages deploy
```

Δεν χρειάζεται `npm install`. Χωρίς το `SITE_URL` η σελίδα δουλεύει, αλλά μένει κρυφή από τη Google.

**Σε άλλο λογαριασμό, με αυτόματη ενημέρωση από το GitHub:** Workers & Pages → Create → Pages → Connect to Git, Build command `node build.mjs`, Build output directory `dist`, και `SITE_URL` με τη δική του διεύθυνση.

Όποιος έχει τη διεύθυνση μπορεί να κατεβάσει το πρόγραμμα δωρεάν.

## Βάλε το πρόγραμμα στο σπίτι

**Windows 10 ή 11:** διπλό κλικ στο `Start.cmd`. Φτιάχνει εικονίδιο στην επιφάνεια εργασίας. Αν λείπει το Node.js, ρωτάει και το κατεβάζει από το nodejs.org, και το ανοίγει μόνο αν ταιριάζει με το επίσημο αποτύπωμα. Για να ξεκινάει μαζί με τα Windows: `Start.cmd -WithWindows`.

**Mac, Linux** (Node 22 ή νεότερο): `node start.mjs`. Δεν έχει δοκιμαστεί. Ο κωδικός του router δεν αποθηκεύεται εκεί.

**Μικρός υπολογιστής που μένει πάντα ανοιχτός** (Linux με Docker): αντίγραψε το `env.example` σε `.env`, γράψε τον κωδικό του router και τρέξε `docker compose up -d`. Το `docker compose logs` γράφει τη διεύθυνση για τα κινητά. Δεν έχει δοκιμαστεί.

## Με τι δουλεύει

| | Τι κάνει | Πόσο σίγουρο είναι |
|---|---|---|
| Cosmote Speedport Plus 2 | Δείχνει, κόβει και ανοίγει. Δεν δίνει ταχύτητα ανά συσκευή | Δοκιμασμένο σε αληθινό |
| TP-Link Deco ως κεντρικό router | Το ίδιο, και ταχύτητα ανά συσκευή | Μόνο με ψεύτικο router στις δοκιμές |
| Android TV, Google TV | Ανάβει και κλείνει, με κωδικό μία φορά | Μόνο στις δοκιμές |
| Samsung 2014 και 2015 | Κλείνει. Το άναμμα μπορεί να μη γίνεται | Μόνο στις δοκιμές |

Τα κινητά χάνουν μόνο το ίντερνετ του σπιτιού, όχι τα δεδομένα τους. Ένα δεύτερο router πρέπει να δουλεύει ως Access Point, αλλιώς κρύβει τις συσκευές από το κεντρικό. Κάθε κόψιμο διαβάζεται ξανά από το router πριν η οθόνη πει ότι έγινε. Το router και ο υπολογιστής που τρέχει το πρόγραμμα δεν κόβονται ποτέ.

## Ασφάλεια

- Τίποτα δεν φεύγει από το σπίτι. Ονόματα, χρήση και ζευγαρώματα μένουν στον φάκελο `.home-remote` του χρήστη.
- Ο κωδικός του router αποθηκεύεται μόνο αν το ζητήσεις, κλειδωμένος από τα Windows.
- Απαντάει μόνο σε αυτόν τον υπολογιστή. Κινητά μπαίνουν μόνο αφού πατήσεις «Στο κινητό», με μυστική διεύθυνση, μέσα στο Wi-Fi.
- Το `.env` δεν ανεβαίνει ποτέ στο GitHub.

## For developers

No packages to install: Node 22 or newer is enough. Nothing runs on GitHub by itself.

| Command | What it does |
|---|---|
| `node start.mjs` | Starts the program, opens `http://127.0.0.1:8795/` (`?demo=1` shows the invented house) |
| `node build.mjs` | Makes `dist/`: page, demo, download, security headers |
| `npm test` | Program, routers, televisions, and on Windows a full install in a throw-away folder |
| `node test/site.mjs <pictures> <folder with puppeteer-core>` | Walks through the page at seven screen sizes |
| `node test/play.mjs`, then `node test/screen.mjs <address> <pictures> <folder with puppeteer-core>` | Walks through the program |

Settings: `PORT`, `HOME_REMOTE_DATA`, `ROUTER_USER`, `ROUTER_PASSWORD`, `PHONE=1` (opens the door for phones and prints the link), `SITE_URL` (build only).

Protocol knowledge: [rdkcentral/webui](https://github.com/rdkcentral/webui), [ha-deco](https://github.com/dkwolf1/ha-deco), [tplink-deco-api](https://github.com/roquerodrigo/tplink-deco-api), [androidtvremote2](https://github.com/tronikos/androidtvremote2), [samsung-tv-ws-api](https://github.com/xchwarze/samsung-tv-ws-api). Included parts and their licences: [NOTICE.md](NOTICE.md).

An independent program, not connected with Cosmote, TP-Link, Samsung or Google.
