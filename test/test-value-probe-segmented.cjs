'use strict';
// Authored exports only: no module, guest program, retained run or game input.
const assert = require('node:assert/strict');
const { ValueProbe, parseExpr } = require('../lib/value-probe');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failed++; console.error(`FAIL ${name}: ${e.message}`); }
}
function fixture() {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 2 });
  const segments = new Map([[2, { base: 0x1000, size: 0x10000 }]]);
  const regs = { eax: 4, edx: 0x17, esp: 0x200, ebx: 0, ecx: 0, ebp: 0, esi: 0, edi: 0, eip: 0x40 };
  const calls = [];
  const e = {
    win16_seg_base: i => { calls.push(i); return segments.get(i)?.base ?? 0; },
    win16_seg_limit: i => segments.get(i)?.size ?? 0,
    set_count() {}, set_count_probe_mask() {},
  };
  for (const r of Object.keys(regs)) e[`get_${r}`] = () => regs[r];
  const f = { memory, segments, regs, e, calls, translate: a => a };
  f.probe = new ValueProbe({ exports: e, memory, g2w: a => f.translate(a) });
  f.read = text => f.probe.eval(parseExpr(text), regs);
  f.bytes = (at, values) => new Uint8Array(memory.buffer).set(values, at);
  f.unknown = text => assert.ok(Number.isNaN(f.read(text)), text);
  return f;
}
for (const [prefix, width, expected] of [['b', 1, 0x12], ['w', 2, 0x3412], ['', 4, 0x78563412]]) {
  test(`selector ${width} byte scalar`, () => {
    const f = fixture(); f.bytes(0x1004, [0x12, 0x34, 0x56, 0x78]);
    assert.equal(f.read(`${prefix}[edx:eax]`), expected); assert.deepEqual(f.calls, [2]);
  });
  test(`exact segment end ${width}`, () => {
    const f = fixture(); f.segments.get(2).size = 4 + width;
    f.bytes(0x1004, [0x12, 0x34, 0x56, 0x78]);
    assert.equal(f.read(`${prefix}[edx:eax]`), expected);
    f.segments.get(2).size--; f.unknown(`${prefix}[edx:eax]`);
  });
}
test('full 64K is size, not zero or inclusive limit', () => {
  const f = fixture(); f.segments.get(2).base = 0x100;
  f.translate = a => a - 0x100; f.bytes(65535, [0xab]);
  assert.equal(f.read('b[edx:0xffff]'), 0xab); f.unknown('w[edx:0xffff]');
  f.segments.get(2).size = 0; f.unknown('b[edx:0]');
});
test('nested flat and segmented expressions', () => {
  const f = fixture(); f.bytes(0x200, [4, 0, 0, 0]); f.bytes(0x1004, [8, 0, 0, 0]);
  f.bytes(0x100a, [0xcd, 0xab]);
  assert.equal(f.read('w[edx:[edx:[esp]]+2]'), 0xabcd);
});
test('discontinuous mapping assembled byte by byte', () => {
  const f = fixture(); const positions = [0x300, 0x500, 0x700, 0x900];
  f.translate = a => positions[a - 0x1004];
  positions.forEach((p, i) => f.bytes(p, [i + 1]));
  assert.equal(f.read('[edx:eax]'), 0x04030201);
});
for (const bad of [0xf0, 0, -1, 65536, 1.5, NaN, undefined]) {
  test(`invalid translation on later byte ${String(bad)}`, () => {
    const f = fixture(); f.translate = a => a === 0x1005 ? bad : a;
    f.unknown('[edx:eax]');
  });
}
test('throwing translation', () => { const f = fixture(); f.translate = () => { throw Error('unmapped'); }; f.unknown('[edx:eax]'); });
test('missing translator', () => { const f = fixture(); delete f.probe.g2w; f.unknown('[edx:eax]'); });
test('zero base rejects even nonzero offset', () => { const f = fixture(); f.segments.get(2).base = 0; f.unknown('[edx:4]'); });
test('invalid size and 64K offset span', () => {
  const f = fixture(); f.segments.get(2).size = 0; f.unknown('[edx:0]');
  f.segments.get(2).size = 0x20000; f.unknown('[edx:0xfffd]');
});
test('flat scalar also rejects discontinuous unreadable tail', () => {
  const f = fixture(); f.translate = a => a === 0x201 ? 0xf0 : a; f.unknown('[esp]');
});
for (const name of ['win16_seg_base', 'win16_seg_limit']) {
  test(`missing ${name}`, () => { const f = fixture(); delete f.e[name]; f.unknown('[edx:eax]'); });
  test(`throwing ${name}`, () => { const f = fixture(); f.e[name] = () => { throw Error('absent'); }; f.unknown('[edx:eax]'); });
}
for (const selector of ['0', '7', '0x10000', '0xffffffff', '0x1f']) {
  test(`invalid/null/unmapped selector ${selector}`, () => fixture().unknown(`[${selector}:0]`));
}
for (const offset of ['0x10000', '0xffffffff', '0-1', '0xffffffff+5', '0x80000000*2', '0x80000000<<1', '0x100000004']) {
  test(`offset no truncation ${offset}`, () => fixture().unknown(`[edx:${offset}]`));
}
test('linear addition cannot wrap', () => {
  const f = fixture(); f.segments.get(2).base = -2; f.unknown('[edx:4]'); f.unknown('[edx:0]');
});
test('linear last byte valid', () => {
  const f = fixture(); f.segments.get(2).base = -4; f.translate = a => a - 0xffffff00;
  f.bytes(255, [0x42]); assert.equal(f.read('b[edx:3]'), 0x42); f.unknown('w[edx:3]');
});
test('buffer end uses scalar width', () => {
  const f = fixture(); f.translate = () => 65535; f.bytes(65535, [0x42]);
  assert.equal(f.read('b[edx:0]'), 0x42);
});
test('memory growth refreshes DataView between hits', () => {
  const f = fixture(); f.bytes(0x1004, [1]); assert.equal(f.read('b[edx:eax]'), 1);
  f.memory.grow(1); f.segments.get(2).base = 65536; f.bytes(65540, [9]);
  assert.equal(f.read('b[edx:eax]'), 9);
});
test('flat compatibility and wrapping arithmetic', () => {
  const f = fixture(); f.bytes(0x200, [4, 0, 0, 0]); f.bytes(8, [0xef, 0xbe, 0, 0]);
  assert.equal(f.read('w[[esp]+4]'), 0xbeef); assert.equal(f.read('0xffffffff+5'), 4);
  assert.equal(f.read('0x100000004'), 4); assert.equal(f.read('eax+2*3'), 18);
  new DataView(f.memory.buffer).setFloat64(0x300, 1.25, true); assert.equal(f.read('d[0x300]'), 1.25);
});
for (const expr of ['[0x10000]+1', '[0x10000]&0xffff', '[0x10000]>>4', 'b[edx:[0x10000]+1]', 'b[[0x10000]:0]']) {
  test(`unknown propagates ${expr}`, () => fixture().unknown(expr));
}
test('selector table reread synchronously at each onTag', () => {
  const f = fixture(); f.probe.arm('40@edx|eax|w[edx:eax+2]');
  f.bytes(0x1006, [0x34, 0x12]); assert.equal(f.probe.onTag(-256), true);
  f.segments.get(2).base = 0x2000; f.bytes(0x2006, [0x78, 0x56]); f.probe.onTag(-256);
  f.segments.delete(2); f.probe.onTag(-256);
  f.regs.edx = 0x27; f.segments.set(4, { base: 0x3000, size: 8 }); f.bytes(0x3006, [0xbc, 0x9a]); f.probe.onTag(-256);
  assert.deepEqual(f.probe.report().probes[0].hist, { '17,4,1234': 1, '17,4,5678': 1, '17,4,?': 1, '27,4,9abc': 1 });
  assert.equal(f.probe.report().probes[0].hits, 4); assert.equal(f.probe.onTag(-1), false);
});
for (const expr of ['d[edx:eax]', '[edx:]', '[:eax]', '[edx:eax:4]']) {
  test(`malformed/unsupported syntax ${expr}`, () => assert.throws(() => parseExpr(expr), /value-probe/));
}
console.log(`ValueProbe authored checks: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
