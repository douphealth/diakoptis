// Does the home already keep adult pages out? One question to the router's own DNS, for a name that exists only for this test.
import dns from 'node:dns';
const TEST = 'nudity.testcategory.com', PLAIN = 'example.com', NULLS = /^(0\.0\.0\.0|127\.0\.0\.1)$/;
async function one(server) {
  const r = new dns.promises.Resolver({ timeout: 2500, tries: 2 }); if (server) r.setServers([server]);
  try { const l = await r.resolve4(TEST); return l.length && l.every(a => NULLS.test(a)) ? 'on' : 'off'; } catch (e) { if (!/^(ENOTFOUND|ENODATA|EREFUSED)$/.test(e.code)) return 'unknown'; }
  try { await r.resolve4(PLAIN); return 'on'; } catch { return 'unknown'; } // other filters say "no such page"
}
// on: for the whole home · pc: only this computer · off · unknown
export async function filterState(router, ask = one) {
  const [home, here] = await Promise.all([router ? ask(router) : 'unknown', ask('')]);
  return home === 'on' ? 'on' : here === 'on' ? 'pc' : home === 'off' || here === 'off' ? 'off' : 'unknown';
}
