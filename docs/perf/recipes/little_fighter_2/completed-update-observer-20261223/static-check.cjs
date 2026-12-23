'use strict';
// Read-only stock PE checks. Does not instantiate Wasm or execute guest code.
const fs = require('node:fs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const file = process.argv[2];
assert(file, 'usage: node static-check.cjs /path/to/stock/lf2.exe');
const b = fs.readFileSync(file);
const sha256 = crypto.createHash('sha256').update(b).digest('hex');
assert.equal(sha256, '41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251');
const pe = b.readUInt32LE(0x3c), opt = pe + 24;
assert.equal(b.readUInt16LE(opt), 0x10b);
const base = b.readUInt32LE(opt + 28), sections = [];
for (let i = 0, p = opt + b.readUInt16LE(pe + 20); i < b.readUInt16LE(pe + 6); i++, p += 40) {
  sections.push({ rva: b.readUInt32LE(p + 12), size: b.readUInt32LE(p + 16), raw: b.readUInt32LE(p + 20) });
}
function off(va) {
  const rva = va - base, s = sections.find(s => rva >= s.rva && rva < s.rva + s.size);
  assert(s, 'unmapped original file byte: ' + va.toString(16));
  return s.raw + rva - s.rva;
}
function str(p) { return b.toString('ascii', p, b.indexOf(0, p)); }
const imports = {};
for (let p = off(base + b.readUInt32LE(opt + 104)); b.readUInt32LE(p + 12); p += 20) {
  const dll = str(off(base + b.readUInt32LE(p + 12)));
  const lookup = b.readUInt32LE(p) || b.readUInt32LE(p + 16), iat = b.readUInt32LE(p + 16);
  for (let i = 0; ; i++) {
    const v = b.readUInt32LE(off(base + lookup + i * 4)); if (!v) break;
    imports['0x' + (base + iat + i * 4).toString(16)] = { dll, name: v >>> 31 ? '#' + (v & 65535) : str(off(base + v) + 2) };
  }
}
const rows = [];
function bytes(va, hex, meaning) {
  assert.equal(b.subarray(off(va), off(va) + hex.length / 2).toString('hex'), hex);
  rows.push({ va: '0x' + va.toString(16), hex, meaning });
}
assert.equal(imports['0x442178'].name, 'timeGetTime');
assert.equal(imports['0x442140'].name, 'PeekMessageA');
assert.equal(imports['0x442144'].name, 'GetMessageA');
bytes(0x43929b, '8b3d78214400', 'load original timeGetTime IAT');
bytes(0x439303, '83f82176b2', 'unsigned <=33 returns to message pump');
bytes(0x43930c, '83f8647607', 'unsigned <=100 avoids backlog clamp');
bytes(0x43931e, '83c621', 'accumulator advances 33ms');
bytes(0x439322, 'e8c9010000', 'scheduled dispatch call 0x4394f0');
bytes(0x42398f, '7d2e', 'signed age>=100 skips 0x4239bc, targets 0x4239bf');
assert.equal(0x42398f + 2 + b.readInt8(off(0x42398f) + 1), 0x4239bf);
bytes(0x4239b4, '7c06', 'round counter below wrap threshold targets 0x4239bc');
bytes(0x4239b6, '893d04804400', 'round counter wrap stores EDI');
bytes(0x4239bc, '83f864', 'conditional-path comparison; rejected as universal marker');
bytes(0x4239bf, '0f8e96060000', 'conditional branch to primary-render join; unqualified observation lead');
bytes(0x424062, 'e829540100', 'full-body primary-helper call 0x439490');
bytes(0x423991, '393538804400750839353c804400751b', 'pause/one-step gates before round-counter advance');
bytes(0x4239a1, '8b0d048044004181f924ea0000890d04804400', 'round-counter increment and signed comparison with 59940');
bytes(0x420327, 'a1388044008b0d9459440033ff83f802893d3c804400', 'pause gate clears the single-step flag');
bytes(0x42033f, 'b801000000a33c804400a338804400e98f000000', 'pause value 2 sets pause and single-step to 1 then enters body');
bytes(0x4208b3, '8b0d9459440085c90f85c5370000', 'nonzero screen diverts to menu path 0x424086');
bytes(0x4210a1, '833d8c59440002750cc7058c59440000000000eb0e', 'load flag 2 clears flag and skips call 0x41b910');
bytes(0x4210bf, 'e84ca8ffff', 'call skipped by load-flag-2 branch; callee semantics not qualified');
const primaryCallSites = [0x411dd4, 0x416f9a, 0x41967d, 0x41d891, 0x4203b8, 0x424062, 0x424123, 0x424ddb, 0x427f25];
for (const va of primaryCallSites) {
  assert.equal(b[off(va)], 0xe8);
  assert.equal(va + 5 + b.readInt32LE(off(va) + 1), 0x439490);
}
rows.push({ primaryCallSites: primaryCallSites.map(v => '0x' + v.toString(16)), target: '0x439490', meaning: 'nine known direct callers; shared primary helper cannot identify an ordinary update' });
console.log(JSON.stringify({ pass: true, file, sha256, base, imports: Object.fromEntries(['0x442178', '0x442140', '0x442144'].map(k => [k, imports[k]])), rows, completedUpdateObserverQualified: false, guestExecution: false }, null, 2));
