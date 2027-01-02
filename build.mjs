// Makes dist/: the public page, the demo and the package people download. Needs only Node.
//   node build.mjs                        a trial copy, hidden from search engines
//   SITE_URL=https://example.com node build.mjs      the real address, open to search engines
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { page, ZIP } from './site/page.mjs';

const root = path.dirname(fileURLToPath(import.meta.url)), out = path.join(root, 'dist'), at = (...p) => path.join(root, ...p), site = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
if (site && !/^https:\/\/[a-z0-9.-]+$/i.test(site)) { console.error('SITE_URL must look like https://example.com'); process.exit(1); }
const walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]), write = (f, b) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); };

const crc = (() => { const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); return b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
// A plain zip with a fixed date, so the same source always gives the same file.
export function zip(files, level = 9) {
  const parts = [], dir = []; let o = 0; const day = ((2026 - 1980) << 9) | (12 << 5) | 28;
  for (const [name, body] of files) { const n = Buffer.from(name), z = zlib.deflateRawSync(body, { level }), h = Buffer.alloc(26); h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(day, 8); h.writeUInt32LE(crc(body), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(body.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, z); const c = Buffer.alloc(14); c.writeUInt32LE(o, 10); dir.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, c, n])); o += 4 + 26 + n.length + z.length; }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.write('PK\x05\x06', 0, 'latin1'); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(o, 16); return Buffer.concat([...parts, d, e]);
}

export function build() {
  fs.rmSync(out, { recursive: true, force: true });
  const css = fs.readFileSync(at('site/site.css')), js = fs.readFileSync(at('site/site.js')), web = walk(at('web')), v = crypto.createHash('sha256').update(Buffer.concat([css, js, ...web.map(f => fs.readFileSync(f))])).digest('hex').slice(0, 10);
  write('index.html', page(0, { site, v })); write('en/index.html', page(1, { site, v })); write('site.css', css); write('site.js', js); write('notice.txt', fs.readFileSync(at('NOTICE.md'))); for (const f of fs.readdirSync(at('site')).filter(f => /\.(jpg|webp)$/.test(f))) write(f, fs.readFileSync(at('site', f)));
  for (const f of web) { const r = path.relative(at('web'), f).replaceAll('\\', '/'); let b = fs.readFileSync(f); if (r === 'index.html') b = b.toString().replace('<html lang="el" class="night">', '<html lang="el" class="night" data-demo>').replace('<link rel="icon"', '<meta name="robots" content="noindex">\n<link rel="icon"'); write('demo/' + r, b); }
  // The installed app: the same screen, which finds the home through the relay. Its service worker knows every file by name.
  const { relay } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8')), shell = [];
  for (const f of web) { const r = path.relative(at('web'), f).replaceAll('\\', '/'); if (r === 'sw.js' || r === 'demo.js') continue; let b = fs.readFileSync(f); if (/^(index|kid)\.html$/.test(r)) b = b.toString().replace('<html lang="el" class=', '<html lang="el" data-app class=').replace('<link rel="icon"', `${r === 'index.html' ? '<meta name="robots" content="noindex">\n' : ''}<meta name="relay" content="${relay}">\n<link rel="icon"`); write('app/' + r, b); shell.push(r === 'index.html' ? './' : r.replace(/\.html$/, '')); }
  write('app/sw.js', fs.readFileSync(at('web/sw.js'), 'utf8').replace('__VERSION__', v).replace('/*FILES*/', shell.map(f => JSON.stringify(f)).join(', ')));
  const pack = ['Start.cmd', 'start.mjs', 'package.json', 'icon.ico', 'NOTICE.md', 'windows', 'src', 'web'].flatMap(p => fs.statSync(at(p)).isDirectory() ? walk(at(p)) : [at(p)]).map(f => ['Diakoptis/' + path.relative(root, f).replaceAll('\\', '/'), fs.readFileSync(f)]); write('download/' + ZIP, zip(pack));
  const { version } = JSON.parse(fs.readFileSync(at('package.json'), 'utf8')), news = JSON.parse(fs.readFileSync(at('site/news.json'), 'utf8')), z = fs.readFileSync(path.join(out, 'download', ZIP));
  write('version.json', JSON.stringify({ version, file: 'download/' + ZIP, sha256: crypto.createHash('sha256').update(z).digest('hex'), notes: news[version] || null }));
  write('404.html', page(0, { v }).replace(/<main>[\s\S]*<\/main>/, '<main><section class="s-say" style="min-height:80vh;padding-top:150px"><div class="s-in"><h2>Αυτή η σελίδα δεν υπάρχει</h2><p style="margin:14px 0 24px">This page does not exist.</p><a class="s-btn" href="/">Πίσω στο σπίτι</a></div></section></main>').replace(/<script type="module"[^>]*><\/script>/, '').replace(/(href)="(?!https?:|#|\/)([^"]+)"/g, '$1="/$2"'));
  const csp = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${relay}; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  write('_headers', `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=31536000\n/version.json\n  Content-Type: application/json; charset=utf-8\n  Cache-Control: no-cache\n/demo/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/app/sw.js\n  Cache-Control: no-cache\n`);
  write('robots.txt', site ? `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'); if (site) write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url><url><loc>${site}/en/</loc></url></urlset>\n`);
  return { files: walk(out).length, zip: fs.statSync(path.join(out, 'download', ZIP)).size, site: site || '(none, hidden from search engines)' };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(build());
