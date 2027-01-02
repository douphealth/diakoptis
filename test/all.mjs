// Every test that needs no browser, four at a time: node test/all.mjs [name name ...]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), ALL = ['scene-proof', 'care', 'pack', 'install', 'makes', 'hold', 'home', 'dual-router', 'routers', 'family', 'speedport', 'say', 'tv', 'next', 'demo', 'traffic', 'away'], queue = process.argv.length > 2 ? process.argv.slice(2) : [...ALL];
const failed = [], one = name => new Promise(done => {
  const from = Date.now(); let out = ''; const p = spawn(process.execPath, [path.join(here, name + '.mjs')], { cwd: path.join(here, '..'), windowsHide: true }), stop = setTimeout(() => { out += '\nstopped after 150 seconds'; p.kill(); }, 150e3);
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => { clearTimeout(stop); console.log(`${code === 0 ? 'ok   ' : 'FAIL '}${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); if (code !== 0) { failed.push(name); const why = out.split('\n').filter(l => !l.startsWith('ok ')).slice(-40).join('\n'); console.log(why); if (process.env.GITHUB_ACTIONS) console.log(`::error title=${name}::${why.slice(-3000).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`); } done(); });
});
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nall tests passed'); process.exit(failed.length ? 1 : 0);
