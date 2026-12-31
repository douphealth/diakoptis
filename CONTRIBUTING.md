# Helping out

**The most useful thing: try it on your router and [tell us](https://github.com/douphealth/diakoptis/issues/new/choose).** Seven makes have only been tried in simulation. "It works on a FRITZ!Box 7590" is worth as much as a fix. You can write in Greek or English.

Never post passwords, MAC addresses, names of devices, or a screenshot that shows them. The model and the firmware version are enough.

## Changing the code

- Node 22 or newer. There is nothing to install and no build step while you work: `node start.mjs`, then reload the page.
- `npm test` has to pass.
- No dependencies. The program holds the password of people's routers, so every line in it should be readable here.
- Every text on the screen is a pair, `['Ελληνικά', 'English']`, in short plain words.
- The screen never says something happened before the router confirms it.
- Whatever goes out to the internet is off until the person switches it on.

A new router: [docs/ROUTERS.md](docs/ROUTERS.md).

## A security problem

Please do not open a public issue. Use **Security → Report a vulnerability** on GitHub.
