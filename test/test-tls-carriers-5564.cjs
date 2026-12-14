'use strict';

// Independent PE/ABI expectations for the AUTHORED lifetime carriers. Do not
// derive the expected TLS data/layout from the generator or production loader.
const assert = require('node:assert/strict');
const { carrier } = require('./helpers/tls-lifetime-carriers-5564.cjs');

for (const dll of [false, true]) {
  const b = carrier(dll), base = dll ? 0x01000000 : 0x00400000;
  assert.deepEqual(b, carrier(dll), 'deterministic bytes');
  assert.equal(b.length, 0x400);
  assert.equal(b.toString('hex', 0, 2), '4d5a');
  assert.equal(b.readUInt32LE(0x3c), 0x40);
  assert.equal(b.toString('hex', 0x40, 0x44), '50450000');
  assert.equal(b.readUInt16LE(0x44), 0x14c, 'x86');
  assert.equal(b.readUInt16LE(0x46), 1, 'one section');
  assert.equal(b.readUInt16LE(0x54), 0xe0, 'PE32 optional-header size');
  assert.equal(b.readUInt16LE(0x56), dll ? 0x210e : 0x010f, 'EXE/DLL type and relocation-stripped flag');
  assert.equal(b.readUInt16LE(0x58), 0x10b, 'PE32, not PE32+');
  assert.equal(b.readUInt32LE(0x68), dll ? 0x1060 : 0x1050, 'entry RVA');
  assert.equal(b.readUInt32LE(0x74), base);
  assert.equal(b.readUInt32LE(0x78), 0x1000, 'section alignment');
  assert.equal(b.readUInt32LE(0x7c), 0x200, 'file alignment');
  assert.equal(b.readUInt32LE(0x90), 0x2000, 'image extent');
  assert.equal(b.readUInt32LE(0x94), 0x200, 'header extent');
  assert.equal(b.readUInt16LE(0x9c), 2, 'GUI subsystem');
  assert.equal(b.readUInt32LE(0xb4), 16);
  for (let i = 0; i < 16; i++) {
    assert.equal(b.readUInt32LE(0xb8 + i * 8), i === 9 ? 0x1020 : dll && i === 5 ? 0x1050 : 0, 'TLS and DLL relocation directories only');
    assert.equal(b.readUInt32LE(0xbc + i * 8), i === 9 ? 24 : dll && i === 5 ? 16 : 0);
  }
  assert.equal(b.toString('hex', 0x138, 0x140), '2e74657874000000');
  assert.equal(b.readUInt32LE(0x140), 0x1000, 'virtual section size');
  assert.equal(b.readUInt32LE(0x144), 0x1000, 'section RVA');
  assert.equal(b.readUInt32LE(0x148), 0x200, 'raw extent');
  assert.equal(b.readUInt32LE(0x14c), 0x200, 'raw file offset');
  assert.equal(b.readUInt32LE(0x15c), 0xe0000060, 'read/write/execute section');
  const words = Array.from({ length: 6 }, (_, i) => b.readUInt32LE(0x220 + i * 4));
  assert.deepEqual(words, [base + 0x1038, base + 0x103c, base + 0x1048, 0, 8, 0]);
  assert.equal(b.toString('hex', 0x238, 0x244), dll
    ? 'bebafecaa5a5a5a55a5a5a5a' : '78563412a5a5a5a55a5a5a5a', 'template plus nonzero source boundary');
  assert.equal(b.toString('hex', 0x244, 0x250), '0df0ad0bffffffffadfbcade', 'index starts unassigned, bounded by guards');
  if (dll) assert.equal(b.toString('hex', 0x250, 0x260), '00100000100000002030243028300000', 'three HIGHLOW TLS VA relocations and ABSOLUTE padding');
  const entry = dll ? 0x260 : 0x250;
  assert.equal(b.toString('hex', entry, entry + (dll ? 8 : 6)), dll
    ? 'b801000000c20c00' : 'b800000000c3', 'DllMain BOOL WINAPI three args / EXE return ABI');
  // Every referenced byte is inside both the mapped section and raw file.
  for (const [rva, size] of [[0x1020, 24], [0x1038, 4], [0x1048, 4], [dll ? 0x1060 : 0x1050, dll ? 8 : 6], ...(dll ? [[0x1050, 16]] : [])]) {
    assert(rva >= 0x1000 && rva + size <= 0x1200);
    assert(0x200 + rva - 0x1000 + size <= b.length);
  }
}
console.log('PASS AUTHORED TLS carrier determinism, independent PE32 layout, bounds and entry ABI');
