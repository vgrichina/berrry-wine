'use strict';

const assert = require('node:assert/strict');
const { findStep } = require('../tools/gm-version');
const rate = 'ff7008b840420f005a8bca99';
const gm5 = '891833db8b0424894424188b4424048944241c';
const gm8 = '8b55dc891033c08945dc8b45f88945e08b45fc8945e4';

function fixture(body, increment) {
  const file = Buffer.alloc(0x500);
  file.write('MZ');
  file.writeUInt32LE(0x80, 0x3c);
  file.write('PE', 0x80);
  file.writeUInt16LE(1, 0x86);
  file.writeUInt16LE(0xe0, 0x94);
  file.writeUInt32LE(0x400000, 0xb4);
  const section = 0x178;
  file.writeUInt32LE(0x200, section + 8);
  file.writeUInt32LE(0x1000, section + 12);
  file.writeUInt32LE(0x200, section + 16);
  file.writeUInt32LE(0x200, section + 20);
  file.writeUInt32LE(0x60000020, section + 36);
  file.write(rate, 0x200, 'hex');
  file.write('a1d8f35800' + body + increment, 0x240, 'hex');
  return file;
}

for (const [body, inc] of [[gm5, '43833eff'], [gm8, 'ff45dca1']]) {
  const file = fixture(body, inc);
  file.copy(file, 0x400, 0x200, 0x300); // Same bytes in appended game data.
  assert.deepEqual(findStep(file), { address: 0x401045 + body.length / 2, fpsPointer: 0x58f3d8 });
  file.copy(file, 0x300, 0x200, 0x300);
  assert.equal(findStep(file), null, 'ambiguous code matches');
  file.fill(0, 0x300, 0x400);
  file[0x200] = 0;
  assert.equal(findStep(file), null, 'missing room speed calculation');
}
console.log('GameMaker step signatures passed');
