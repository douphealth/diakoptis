# Homeswitch (Διακόπτης)

**Close and open the internet of any device at home, from one screen.** See who is on the Wi-Fi, switch a device, a room or the whole house, give each child a daily time, set schedules. Control it from your phone wherever you are. It runs on your own computer and talks straight to your router. No account, no subscription.

[Ελληνικά](README.el.md) · [Website](https://diakoptis.pages.dev/en/) · [Try it in the browser](https://diakoptis.pages.dev/demo/) with an invented house

![The page](site/share.jpg)

## Install

You need a computer that stays on, connected to the home network.

| | |
|---|---|
| **Windows 10, 11** | [Download the zip](https://diakoptis.pages.dev/en/), unzip it, double-click `Start`. If Node.js is missing it asks first, then gets it from nodejs.org and checks its SHA-256. |
| **Mac, Linux** | Install Node 22 or newer, download this repository, run `node start.mjs`. |
| **Docker on Linux** | Copy `env.example` to `.env`, write the router's password in it, run `docker compose up -d`. |

**If the antivirus stops the installation**, the version you had stays as it was and you are told which file was refused. Restart and open `Start` again. If it happens again, allow only the folder `%LOCALAPPDATA%\Programs\Diakoptis` in the antivirus. Do not turn it off, and do not add an exception for PowerShell or Node.

It opens in the browser, finds your router and tells you where its password is. You type it once. There is nothing to `npm install`.

## On your phone, from anywhere

1. On the home computer press **On phone** and then **New phone**.
2. Scan the QR code with the phone. On an iPhone, first add the page to the Home Screen, then type the 12-character code in the new icon.
3. It opens in its own window, like any app. The same works on another Windows or Mac computer: open <https://diakoptis.pages.dev/app/> and type a code.

Each code works once, for ten minutes, for one device. You can remove a phone at any moment. A child's phone gets only the child's page. There is nothing in the app stores; it installs from the browser. On iPhone, notifications need iOS 16.4 or newer and the icon on the Home Screen.

The home computer has to be on and online. If it is not, the app says so, and what is closed in the router stays closed.

## Which routers

| Router | Close and open | Speed per device | Restart | Tried on |
|---|---|---|---|---|
| Cosmote Speedport Plus 2 | yes | no | no | a real one |
| TP-Link Deco | yes | yes | no | on a real one |
| FRITZ!Box | yes | no | yes | simulation only |
| Keenetic | yes | yes | yes | simulation only |
| ASUS | yes | no | yes | simulation only |
| NETGEAR | yes | no | yes | simulation only |
| UniFi | yes | yes | no | simulation only |
| MikroTik, RouterOS 7 | yes | no | yes | simulation only |
| OpenWrt, GL.iNet | yes | no | no | simulation only |

**"Simulation only" means exactly that.** The driver passes strict tests against an invented router, but nobody has reported it on real hardware yet. If you have one, please [tell us how it went](https://github.com/douphealth/diakoptis/issues/new/choose), good or bad.

**Hardware verification boundary:**
- **Verified on real hardware:** Cosmote Speedport Plus 2, TP-Link Deco M4R (standalone and double-NAT behind Speedport), Windows 11 desktop installation & updates, plus automated Linux and Windows CI ([latest CI](https://github.com/douphealth/diakoptis/actions)).
- **Not yet verified on physical hardware:** non-Speedport/Deco router firmwares above, and pairing/push notifications on physical Android & iPhone handsets (tested end-to-end in mobile Chromium through the real relay).

**Not covered yet:** TP-Link Archer and most boxes that providers give (ZTE, Huawei, Sagemcom). With those you still see who is on the Wi-Fi. To close devices too, put a router from the list behind the provider's box and let everyone join its Wi-Fi. Want yours added? [Ask for it](https://github.com/douphealth/diakoptis/issues/new/choose), or [write it yourself](docs/ROUTERS.md): a router is one file.

TVs: Android TV and Google TV on and off, Samsung of 2014 and 2015 off (both tried in simulation).

## What it does

- **A switch for every device, every room, the whole house.** What you close stays closed until you open it, or for as long as you say.
- **It holds.** After a restart of the router or the computer, for devices that were away, and when a device moves to the other Wi-Fi of the house.
- **What comes next**: what closes or opens by itself and when, with "+30 minutes" and "not tonight" next to it.
- **Only for a while**: open something closed for one hour, or close it in ten minutes. Every press can be undone.
- **Write what you want** (`Ctrl K`): "close the tablet in 10 minutes", "Nick +30", "close the TV every night from 10 until 7". It shows what it understood first. A word it does not know stops it; it never guesses.
- **Your rooms**: up to twelve, with your own names and pictures.
- **Time for each child**: for weekdays and weekends or for each day, with a page where the child sees what is left and asks for more. A warning comes ten minutes before the end.
- **Tasks that earn time**: the child presses “Done”, you say yes, the minutes are added. Once a day each.
- **Notifications** on your phone when a child asks, a stranger joins or the internet drops, and a family summary on Sunday evening.
- **Adult-site filter**: checks whether your network has one and shows how to set it in the router (Cloudflare 1.1.1.1 for Families).
- **One-tap scenes, schedules, a week in plain words, messages** when the internet drops or a stranger joins.
- **It notices habits**: the same device closed by hand around the same hour on three days, and it offers to do it by itself. It decides this on your computer.
- **Why is this closed?** Every device says who or what closed it, since when, and when it opens, with its last seven days.
- **Strangers stay out**: a new device stays without internet until you approve it.
- **Two routers as one**: a Deco behind the provider's router is shown as one home.
- **Updates in one press**, with a way back if something fails.
- Greek and English, day and night, phone and computer.

## Speed, devices and schedules

- Select **Speed test** on Home, then **Start test**. Download and upload are in Mbps, latency in ms. The test runs on the computer at home even when started from a paired phone. For a closer estimate of your line speed, use Ethernet and pause other large transfers. The last five completed tests stay in memory until the program exits.
- **Live usage** opens a list of devices ranked by current traffic. Pick one to see its download and upload graph. The readings depend on the router and firmware. A Speedport-only device has no live reading, even in a house with a Deco. Today shows estimated usage observed while Homeswitch ran. A device's maximum possible speed requires a test on that device.
- **Select devices** pauses or restores home internet for a group of your choice. Protected devices are excluded. Local network access may remain available.
- **Schedules** lets you preview a template, pick weekdays or weekends, and check which devices have overlapping hours. The selected days are when the pause starts.

## Good to know

- Schedules, times and "it holds" work **while the computer is on**. Rules already in the router stay there without it.
- A phone keeps the mobile data of its own card. Nothing at home can close that.
- A phone that keeps changing its private Wi-Fi address can look new. "Lock unknown devices out" covers this.
- With two networks (provider's router and Deco), the computer has to be on the Wi-Fi of the Deco.
- The saved password of the router is sent only inside a home the program knows. With a laptop in another place it asks you first.
- On OpenWrt, a wired device that is in the middle of a video may play on for a little after you close it, unless the package `conntrack` is installed.

## What it does not do

It works at the router, so it sees devices, not apps. It cannot close one specific app, approve app downloads or show where a phone is. For those on an Android phone use Google Family Link next to it; Google does not let other programs control Family Link.

## Privacy

Passwords, names and devices stay on your computer. Router passwords are encrypted locally with AES-256-GCM using a key kept in its own file in the same settings folder, which protects a copied `home.json` but not against someone who already has access to your account (zero PowerShell, `cmd.exe`, `rundll32`, `reg.exe`, or cloud account required). Nothing goes out unless you switch it on:

| Option, off at first | What goes out |
|---|---|
| Speed test | Only when initiated, up to 60 MB of test payload exchanged with [Cloudflare](https://speed.cloudflare.com/), which sees your public IP. The demo uses a simulation. |
| A phone connected from anywhere | What you see and press, encrypted end to end between your home and your phone, through a relay at Cloudflare. The relay sees the public IP addresses, the times and the sizes, and cannot read the content. Keys stay on the two devices. |
| Filter check | When you press it, one DNS question for a test name, through the DNS of your home |
| Notifications of the app | Encrypted for your phone, through the push service of its browser (Google, Apple, Mozilla or Microsoft) |
| Messages with ntfy | Short messages through [ntfy.sh](https://ntfy.sh), without names of people or devices |
| Look for a new version by itself | Once a day, one request for `version.json` on the website |
| Control through Tailscale, instead of the relay | Through your own [Tailscale](https://tailscale.com). No port is opened on the router |

## For developers

| Command | |
|---|---|
| `node start.mjs` | Starts the program at `http://127.0.0.1:8795/` (`?demo=1` for the invented house) |
| `npm test` | Every test that needs no browser |
| `node test/screen.mjs <pictures> <folder with puppeteer-core>` | A walk through the real screen with invented routers |
| `node test/app-screen.mjs <pictures> <folder with puppeteer-core> <ws relay>` | The same for the installed app, through a relay that runs locally |
| `npx wrangler deploy -c relay/wrangler.jsonc` | Puts your own relay online. Write its address as `relay` in `package.json` and build the site again. `HOME_RELAY=off` turns the relay off |
| `node build.mjs` | Makes `dist/`: the website, the demo and the Windows zip |

`src/` is the program, `web/` its screen, `relay/` the relay, `site/` the website. Plain JavaScript, no dependencies. See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/ROUTERS.md](docs/ROUTERS.md).

Parts by others: [NOTICE.md](NOTICE.md). An independent program, not connected with the companies that make the routers and TVs.
