#!/usr/bin/env node
'use strict';
// List registered apps (lib/apps.js) whose EXE image is larger than the
// GUEST_BASE region, i.e. whose tail $load_pe backs through the sparse page
// table instead of the direct window (docs/memory-map.md, "Images larger
// than GUEST_BASE"). Reads only each EXE's headers.
//
// Usage: node tools/pe-image-extent.js [--root=DIR] [--all] [--json]
//   --root=DIR  repo checkout whose test/binaries holds the media (default:
//               this checkout); a worktree without media points at the main one
//   --all       print every app with a readable PE exe, not only large ones
//   --json      one JSON object per line instead of the table
const fs = require('fs');
const path = require('path');
const { APPS } = require('../lib/apps.js');
const regionMap = require('../lib/region-map.generated.js');

const args = process.argv.slice(2);
const rootArg = args.find(a => a.startsWith('--root='));
const root = rootArg ? path.resolve(rootArg.slice(7)) : path.join(__dirname, '..');
const all = args.includes('--all');
const json = args.includes('--json');
const GUEST_BASE_SIZE = regionMap.SIZE.GUEST_BASE;

// Registry paths are either repo-rooted or 'binaries/...' (test/binaries).
function resolveRel(rel) {
  return rel.startsWith('binaries/') ? path.join(root, 'test', rel) : path.join(root, rel);
}

function readHeaders(file) {
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch { return { missing: true }; }
  try {
    const buf = Buffer.alloc(0x2000);
    const got = fs.readSync(fd, buf, 0, buf.length, 0);
    const b = buf.subarray(0, got);
    if (b.length < 0x40 || b.readUInt16LE(0) !== 0x5A4D) return { notPe: true };
    const pe = b.readUInt32LE(0x3C);
    if (pe + 0xF8 > b.length || b.readUInt32LE(pe) !== 0x4550) return { notPe: true };
    const nsec = b.readUInt16LE(pe + 6);
    const opt = b.readUInt16LE(pe + 20);
    const sections = [];
    for (let i = 0; i < nsec; i++) {
      const s = pe + 24 + opt + i * 40;
      if (s + 40 > b.length) break;
      const name = b.toString('latin1', s, s + 8).replace(/\0.*$/, '');
      const vsize = b.readUInt32LE(s + 8), rva = b.readUInt32LE(s + 12), rawSize = b.readUInt32LE(s + 16);
      sections.push({ name, rva, extent: Math.max(vsize, rawSize), rawSize });
    }
    return {
      imageBase: b.readUInt32LE(pe + 52), sizeOfImage: b.readUInt32LE(pe + 80),
      fileSize: fs.fstatSync(fd).size, sections,
    };
  } finally { fs.closeSync(fd); }
}

const hex = n => '0x' + (n >>> 0).toString(16);
// --dir=DIR: every *.exe under DIR instead of the registry's exes.
const dirArg = args.find(a => a.startsWith('--dir='));
const rows = [];
if (dirArg) {
  const dir = path.resolve(dirArg.slice(6));
  (function walk(d) {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.exe$/i.test(e.name)) rows.push([path.relative(dir, p), p]);
    }
  })(dir);
} else {
  for (const [id, app] of Object.entries(APPS)) {
    if (!app || !app.exe) continue;
    const rel = typeof app.exe === 'string' ? app.exe : app.exe.url;
    if (rel) rows.push([id, resolveRel(rel), rel]);
  }
}
let large = 0, scanned = 0, missing = 0;
for (const [id, file, rel = ''] of rows) {
  const h = readHeaders(file);
  if (h.missing) { missing++; continue; }
  if (h.notPe) continue;
  scanned++;
  const big = h.sizeOfImage > GUEST_BASE_SIZE;
  if (big) large++;
  if (!big && !all) continue;
  const tail = h.sections.filter(s => s.rva + s.extent > GUEST_BASE_SIZE)
    .map(s => `${s.name || '?'}@${hex(s.rva)}+${hex(s.extent)}${s.rawSize ? '' : ' bss'}`);
  if (json) {
    console.log(JSON.stringify({ id, exe: rel, imageBase: h.imageBase, sizeOfImage: h.sizeOfImage,
      past: Math.max(0, h.sizeOfImage - GUEST_BASE_SIZE), fileSize: h.fileSize, tailSections: tail }));
  } else {
    console.log(`${id.padEnd(28)} base=${hex(h.imageBase).padEnd(10)} SizeOfImage=${hex(h.sizeOfImage).padEnd(10)} ` +
      `past=${(Math.max(0, h.sizeOfImage - GUEST_BASE_SIZE) / 1048576).toFixed(1).padStart(5)}MB file=${h.fileSize}  ` +
      `${rel}${tail.length ? '  tail: ' + tail.join(', ') : ''}`);
  }
}
if (!json) {
  console.log(`# ${scanned} PE exes read under ${root}, ${missing} not present; ` +
    `${large} larger than the 0x${GUEST_BASE_SIZE.toString(16)}-byte GUEST_BASE region`);
}
