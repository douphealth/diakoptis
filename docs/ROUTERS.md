# Adding a router

A router is one file in `src/router/`. `keenetic.mjs` is a good one to copy: under 50 lines.

## The file

```js
import { Box, RouterError, ask, mac } from './web.mjs';

export class Example extends Box {
  static kind = 'example';     // short name, kept in the settings
  static label = 'Example';    // what people read
  static flow = false;         // true if it can tell how much each device uses
  static user = 'admin';       // the usual user name, '' if the driver finds it

  // Is this our router? No password yet. Return null, or { name, tls, port }.
  static async probe(host, opt = {}) { … }

  async signIn() { … }         // uses this.user and this.password
  async list() { … }           // who is on the network
  async rules() { … }          // who is closed: [{ mac, name, type }]
  async change(device, close) { … }   // close or open one device
  async before(close) { … }    // optional, once before a round of changes
  async after(done, close) { … }      // optional, once after it: save, end open connections
  async restart() { … }        // optional; without it the button is not shown
}
```

`list()` gives `{ mac, ip, name, type, online, down, up, wired, band }`. `down` and `up` are KB a second; `this.rate(mac, bytesDown, bytesUp)` works them out if the router only counts bytes. `band` is `'2.4g'`, `'5g'`, `'6g'`, `'wired'` or `'wifi'`.

`Box` already does the rest: one question at a time, one new sign-in when the router forgets us, and **reading the rules back after every change**, so the screen never says "closed" because a request merely succeeded.

## Errors

Throw `new RouterError(code, 'what happened')`. People see a clear sentence for each code.

| Code | When |
|---|---|
| `password` | wrong user or password |
| `locked` | too many tries; the router wants us to wait |
| `session` | it signed us out; `Box` signs in again and repeats |
| `busy` | someone else is on its page |
| `away` | no answer |
| `rights` | this user may not change rules |
| `mfa` | it wants a one-time code |
| `full` | its list of rules is full |
| `unsupported` | this model cannot do it |
| `router` | anything else that did not go as expected |

## Rules for everyone's safety

1. **Never touch a rule that is not ours.** Name ours with `TAG`, or remember what was there and put it back.
2. **Never write a password** into an error, a log or a test.
3. **Never try passwords.** One sign-in for each press; routers lock people out.
4. Requests go to the router only, never to the internet.

## Switching it on

1. Add the class to `DRIVERS` in `src/router/find.mjs`.
2. Add its texts to `web/makes.js`: where the password is, what has to be switched on first, what usually goes wrong. Greek and English. If you do not write one of the two languages, leave a note in the pull request. Do not set `tried: true` until somebody has closed and opened a device on a real one.
3. Add an invented router to `FAKES` in `test/fake-routers.mjs`. Make it as strict as the real one: refuse a wrong password, forget the session when `st.drop` is set, hold a rule of its owner that has to survive.
4. Run `npm test`. `routers` tries the driver alone, `makes` puts it in a whole home, alone and with a Deco behind it.

## On a real router

Start the program, sign in, and check with one device you can spare:

- it is in the list, with the right name and band
- close it: a page no longer opens on it, and the rule is on the router's own page
- open it: the page opens, and the rule is gone
- rules you had before are as they were

Then open an issue with the model and firmware version. **Leave out addresses, names of devices and passwords.**
