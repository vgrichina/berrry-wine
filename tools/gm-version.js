#!/usr/bin/env node
// gm-version.js -- identify the Game Maker runner generation of a game file.
//
// Usage: node tools/gm-version.js [--json] [--step] PATH...
// --step locates the FPS accumulator increment in known Delphi runners.
// Verify a candidate against gameplay before adding it to lib/apps.js.
//
//   PATH  a Game Maker exe (the Delphi runner of GM 5-8.1 with the game
//         appended) or a GameMaker:Studio data.win / game.win (IFF "FORM").
//
// The file is read, never executed. What it reports:
//   exe       every dword 1234321 (0x0012D591, the GM 5-8.0 data magic) at a
//             4-aligned file offset, with the dword after it, which is the
//             format version (530 = GM5.3, 600/610 = GM6, 700/701 = GM7,
//             800 = GM8.0, 810 = GM8.1). GM 6-7 place it near 1980000,
//             GM8.0 at 2000000. GM 5.x writes 1230500 (0x0012C6A4) at
//             exactly 1500000, followed by seeds, not a version. GM8.1 runners (Delphi 2009+ RTL)
//             hide the header behind an obfuscated scan, so a GM8.1 game may
//             show no magic at all; the Delphi RTL generation
//             (tools/delphi-detect.js) still tells them apart.
//   data.win  the chunk list and GEN8: bytecode version, IDE major.minor.
//             release.build, game name. Bytecode 13-16 with major 1 is
//             GameMaker:Studio 1.x; major 2 (bytecode 17) is GMS2.
'use strict';
const fs = require('fs');

const MAGIC = 1234321;
const MAGIC5 = 1230500;
const NAMES = { 530: 'GM5.3', 600: 'GM6.0', 610: 'GM6.1', 700: 'GM7.0',
  701: 'GM7.0', 702: 'GM7.0', 800: 'GM8.0', 810: 'GM8.1' };

function cstrAt(buf, off) {
  if (off <= 0 || off >= buf.length) return null;
  let end = off;
  while (end < buf.length && buf[end] !== 0 && end - off < 256) end++;
  return buf.toString('latin1', off, end);
}

function readDataWin(buf) {
  const out = { kind: 'data.win', chunks: [] };
  const formSize = buf.readUInt32LE(4);
  let p = 8;
  const end = Math.min(buf.length, 8 + formSize);
  while (p + 8 <= end) {
    const id = buf.toString('latin1', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    out.chunks.push(id);
    if (id === 'GEN8') {
      const g = p + 8;
      out.debug = buf[g];
      out.bytecode = buf[g + 1];
      out.name = cstrAt(buf, buf.readUInt32LE(g + 0x28));
      out.ide = [0, 1, 2, 3].map(i => buf.readUInt32LE(g + 0x2c + 4 * i)).join('.');
      const major = buf.readUInt32LE(g + 0x2c);
      out.runner = major >= 2 || out.bytecode >= 17 ? 'GMS2' : 'GMS1.x';
    }
    p += 8 + size;
  }
  return out;
}

function readExe(buf) {
  const out = { kind: 'exe', magics: [] };
  for (let off = 0; off + 8 <= buf.length; off += 4) {
    const word = buf.readUInt32LE(off);
    if (word === MAGIC5 && off === 1500000) {
      // GM 5.x: magic 1230500 at 1500000; the dwords after it are seeds.
      out.magics.push({ off, ver: 500, name: 'GM5.x' });
      continue;
    }
    if (word !== MAGIC) continue;
    const ver = buf.readUInt32LE(off + 4);
    out.magics.push({ off, ver, name: NAMES[ver] || null });
  }
  const named = out.magics.find(m => m.name);
  out.runner = named ? named.name : null;
  const s = buf.toString('latin1');
  if (s.includes('GameMaker:Studio') || s.includes('YoYo Games')) {
    out.studioStrings = true;
    if (!out.runner) out.runner = 'GMS (C++ runner exe)';
  }
  return out;
}

// Match the room-speed division and the subsequent FPS publish/reset/increment
// in the same code section. Never search appended game data for code.
function findStep(buf) {
  const pe = require('../lib/pe').readPE(buf);
  const rate = Buffer.from('ff7008b840420f005a8bca99', 'hex');
  const patterns = [
    // GM5 counts in EBX. GM7, GM8 and GM8.1 use [ebp-0x24].
    { body: '891833db8b0424894424188b4424048944241c', inc: '43833eff' },
    { body: '8b55dc891033c08945dc8b45f88945e08b45fc8945e4', inc: 'ff45dca1' },
  ];
  const hits = [];
  for (const s of pe.sections.filter(s => s.isCode)) {
    const code = buf.subarray(s.rawOff, s.rawOff + Math.min(s.rawSize, s.vsize));
    for (const { body, inc } of patterns) {
      const bytes = Buffer.from(body + inc, 'hex');
      for (let i = code.indexOf(bytes); i >= 0; i = code.indexOf(bytes, i + 1)) {
        if (i < 5 || code[i - 5] !== 0xa1 || !code.subarray(Math.max(0, i - 384), i - 5).includes(rate)) continue;
        hits.push({ address: s.va + i + body.length / 2, fpsPointer: code.readUInt32LE(i - 4) });
      }
    }
  }
  return hits.length === 1 ? hits[0] : null;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const step = args.includes('--step');
  const paths = args.filter(a => a !== '--json' && a !== '--step');
  if (!paths.length) {
    console.error('usage: node tools/gm-version.js [--json] [--step] PATH...');
    process.exit(2);
  }
  for (const path of paths) {
    const buf = fs.readFileSync(path);
    const r = buf.toString('latin1', 0, 4) === 'FORM' ? readDataWin(buf) : readExe(buf);
    r.path = path;
    r.size = buf.length;
    if (step) r.step = r.kind === 'exe' && buf.toString('ascii', 0, 2) === 'MZ' ? findStep(buf) : null;
    if (json) { console.log(JSON.stringify(r)); continue; }
    if (r.kind === 'data.win') {
      console.log(`${path} | ${r.size} | ${r.runner} bytecode=${r.bytecode} ide=${r.ide} ` +
        `name=${JSON.stringify(r.name)} chunks=${r.chunks.join(',')}`);
    } else {
      const m = r.magics.map(x => `0x${x.off.toString(16)}:${x.ver}`).join(' ') || 'none';
      console.log(`${path} | ${r.size} | ${r.runner || 'no GM5-8.0 magic'} magic=${m}` +
        (r.studioStrings ? ' studio-strings' : '') +
        (!step ? '' : r.step ? ` step=0x${r.step.address.toString(16)} fpsPointer=0x${r.step.fpsPointer.toString(16)}` : ' step=unknown'));
    }
  }
}

module.exports = { findStep };
if (require.main === module) main();
