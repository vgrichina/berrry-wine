'use strict';
const assert = require('node:assert/strict');
const { parseV8Jitdump } = require('../tools/wasm-native');
function dump(rows) {
  const header = Buffer.alloc(40); header.writeUInt32LE(0x4a695444); header.writeUInt32LE(40, 8);
  return Buffer.concat([header, ...rows.map(([name, code]) => {
    const text = Buffer.from(name + '\0'), b = Buffer.alloc(56);
    b.writeUInt32LE(b.length + text.length + code.length, 4);
    b.writeBigUInt64LE(BigInt(code.length), 40);
    return Buffer.concat([b, text, code]);
  })]);
}
const a = Buffer.from([0x90, 0xc3]), b = Buffer.from([0x55, 0x48, 0x89, 0xe5]);
const input = dump([['Builtin:RecordWriteSaveFP', a], ['JS:wasm-function[7]-7-turbofan', a], ['JS:uop_fast-1618-turbofan', b], ['JS:a-12-b-29-turbofan', a]]);
const got = parseV8Jitdump(input);
assert.deepEqual(got.segments, [[7, 0, 2], [1618, 2, 6], [29, 6, 8]]);
assert.deepEqual(got.code, Buffer.concat([a, b, a]));
assert.deepEqual(parseV8Jitdump(dump([['JS:wasm-function[4]', a]])).segments, [[4, 0, 2]]);
assert.throws(() => parseV8Jitdump(dump([['JS:wasm-function[7]-8-turbofan', a]])), /conflicting/);
assert.throws(() => parseV8Jitdump(dump([['JS:x-7-turbofan', a], ['JS:y-7-turbofan', b]])), /duplicate/);
for (const length of [0, 39, 41, input.length - 1]) assert.throws(() => parseV8Jitdump(input.subarray(0, length)), /header|record|extent/);
const bad = Buffer.from(input); bad.writeBigUInt64LE(999999n, 80);
assert.throws(() => parseV8Jitdump(bad), /extent/);
console.log('PASS wasm-native named/unnamed V8 code, exact index/byte extents, malformed and duplicate controls');
