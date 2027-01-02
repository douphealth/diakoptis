// Pure-JavaScript Windows Shell Link (.lnk) writer following [MS-SHLLINK].
// Supports full UTF-16LE Unicode paths (e.g. Greek folder names) with zero C# compilation (csc.exe), COM, or PowerShell.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff, 0); return b; };
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0, 0); return b; };
const strData = s => Buffer.concat([u16(s.length), Buffer.from(s, 'utf16le')]);
const itemId = p => Buffer.concat([u16(p.length + 2), p]);

function makeIdList(targetPath) {
  const norm = path.win32.normalize(targetPath);
  const parts = norm.split('\\').filter(Boolean);
  if (!parts.length || !/^[A-Za-z]:$/.test(parts[0])) return null;
  const drive = parts.shift() + '\\';
  // My Computer root CLSID {20D04FE0-3AEA-1069-A2D8-08002B30309D}
  const root = itemId(Buffer.concat([Buffer.from([0x1f, 0x50]), Buffer.from('e04fd020ea3a6910a2d808002b30309d', 'hex')]));
  const drvPayload = Buffer.alloc(23);
  drvPayload[0] = 0x2f;
  Buffer.from(drive, 'latin1').copy(drvPayload, 1);
  const items = [root, itemId(drvPayload)];
  for (let i = 0; i < parts.length; i++) {
    const name = parts[i], isFile = i === parts.length - 1;
    const ascii = Buffer.from(name.replace(/[^\x20-\x7e]/g, '_') + '\0', 'latin1');
    const padAscii = ascii.length % 2 ? Buffer.concat([ascii, Buffer.from([0])]) : ascii;
    const uni = Buffer.from(name + '\0', 'utf16le');
    // Standard beef0004 v3 Unicode filename extension block (Windows XP–11)
    const firstOffset = 2 + 12 + padAscii.length;
    const ext = Buffer.concat([u16(20 + uni.length + 2), u16(0x0003), u32(0xbeef0004), u32(0), u32(0), u32(0x0014), uni, u16(firstOffset)]);
    items.push(itemId(Buffer.concat([Buffer.from([isFile ? 0x32 : 0x31, 0x00]), u32(0), u16(0), u16(0), u16(isFile ? 0x20 : 0x10), padAscii, ext])));
  }
  const list = Buffer.concat([...items, u16(0)]);
  return Buffer.concat([u16(list.length), list]);
}

function makeLinkInfo(targetPath) {
  const norm = path.win32.normalize(targetPath);
  const volId = Buffer.concat([u32(17), u32(3), u32(0), u32(16), Buffer.from([0])]);
  const ansiPath = Buffer.from(norm.replace(/[^\x20-\x7e]/g, '?') + '\0', 'latin1');
  const ansiSuffix = Buffer.from([0]);
  const uniPath = Buffer.from(norm + '\0', 'utf16le');
  const uniSuffix = Buffer.from([0, 0]);
  const headerSize = 36; // >= 0x24 enables LocalBasePathOffsetUnicode & CommonPathSuffixOffsetUnicode
  const volOff = headerSize;
  const localOff = volOff + volId.length;
  const suffixOff = localOff + ansiPath.length;
  const localUniOff = suffixOff + ansiSuffix.length;
  const suffixUniOff = localUniOff + uniPath.length;
  return Buffer.concat([
    u32(suffixUniOff + uniSuffix.length), u32(headerSize), u32(1),
    u32(volOff), u32(localOff), u32(0), u32(suffixOff),
    u32(localUniOff), u32(suffixUniOff),
    volId, ansiPath, ansiSuffix, uniPath, uniSuffix,
  ]);
}

export function buildShortcut({ target, args = '', dir = '', icon = '', show = 7 } = {}) {
  if (!target) throw new Error('shortcut target required');
  const idList = makeIdList(target);
  const h = Buffer.alloc(76);
  h.writeUInt32LE(0x4c, 0);
  Buffer.from('0114020000000000c000000000000046', 'hex').copy(h, 4);
  let flags = 0x02 | 0x80; // HasLinkInfo | IsUnicode
  if (idList) flags |= 0x01; // HasLinkTargetIDList
  if (dir) flags |= 0x10; // HasWorkingDir
  if (args) flags |= 0x20; // HasArguments
  if (icon) flags |= 0x40; // HasIconLocation
  h.writeUInt32LE(flags, 20);
  h.writeUInt32LE(0x20, 24); // FILE_ATTRIBUTE_ARCHIVE
  h.writeUInt32LE(show, 60); // 7 = SW_SHOWMINNOACTIVE
  const parts = [h];
  if (idList) parts.push(idList);
  parts.push(makeLinkInfo(target));
  if (dir) parts.push(strData(dir));
  if (args) parts.push(strData(args));
  if (icon) parts.push(strData(icon));
  parts.push(u32(0)); // TerminalBlock
  return Buffer.concat(parts);
}

export function writeShortcut(file, opts) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buildShortcut(opts));
  return file;
}

export function shortcutPointsTo(file, needle) {
  if (!file || !needle || !fs.existsSync(file)) return false;
  try {
    const b = fs.readFileSync(file);
    const want = Buffer.from(needle, 'utf16le');
    return b.includes(want);
  } catch { return false; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = name => { const i = process.argv.indexOf('--' + name); return i >= 0 ? (process.argv[i + 1] ?? '') : ''; };
  const file = arg('file'), target = arg('target'), script = arg('script'), extra = arg('extra').trim();
  const args = script ? `"${script}"${extra ? ' ' + extra : ''}` : arg('args');
  const dir = arg('dir'), icon = arg('icon'), show = Number(arg('show') || 7);
  const twin = arg('twin'), match = arg('match');
  if (!file || !target) { console.error('usage: shortcut.mjs --file <lnk> --target <exe> [--script <mjs> | --args ...] [--dir ...] [--icon ...]'); process.exit(1); }
  writeShortcut(file, { target, args, dir, icon, show });
  if (twin && match && shortcutPointsTo(twin, match)) {
    try { fs.rmSync(twin, { force: true }); } catch {}
  }
}
