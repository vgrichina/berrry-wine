// INT 21h AH=58h allocation strategy, as AH=48h honours it (dos.js memAlloc).
//
// Borland's DPMI host (Jazz Jackrabbit's DPMI.000/RTM.000) sets last fit
// around its DOS-memory allocations. RTM has just shrunk its own block over
// the tail of its image, and a first-fit allocation (which the host zeroes)
// landed on that tail: "Unhandled exception 000D at 00EF 0208". Last fit
// must take the HIGHEST region and carve from its top, best fit the smallest
// region, and first fit stays as it was. Every case keeps a walkable MCB
// chain and leaves the bytes below the new block alone.
'use strict';
const assert = require('assert'), path = require('path');
const { Machine, MCB_FIRST, DEFAULT_ALLOC_TOP } = require(path.resolve(process.argv[2] || path.join(__dirname, '..'), 'tools/toyvm/dos.js'));
const u = (m, a) => m[a] | m[a + 1] << 8;

function setup() {
  const m = new Machine(new Uint8Array(1 << 20));
  m.installEnvironment('PARENT.EXE');
  m.curPsp = m.pspSeg = 0x100; m.imageTop = m.allocTop = 0x300;
  m.installArena();
  return m;
}
function call(m, ah, al, regs) {
  const out = { ...regs };
  m.int21Call(ah, al, { get: k => out[k] || 0, set: (k, v) => { out[k] = v; }, setResultCf: v => { out.cf = v; } });
  return out;
}
const strategy = (m, s) => assert.equal(call(m, 0x58, 1, { bx: s }).cf, false);
const alloc = (m, paras) => { const r = call(m, 0x48, 0, { bx: paras }); assert.equal(r.cf, false, `alloc ${paras}`); return r.ax; };
const free = (m, seg) => assert.equal(call(m, 0x49, 0, { es: seg }).cf, false);
function walk(m) {
  m.mcbSync();
  const rows = [];
  for (let header = MCB_FIRST, i = 0; i < 200; i++) {
    const at = header << 4, tag = m.mem[at], size = u(m.mem, at + 3);
    assert(tag === 0x4d || tag === 0x5a, 'MCB M/Z marker');
    rows.push({ seg: header + 1, size, owner: u(m.mem, at + 1) });
    if (tag === 0x5a) { assert.equal(header + 1 + size, DEFAULT_ALLOC_TOP); return rows; }
    header += 1 + size;
  }
  throw Error('unterminated MCB chain');
}

let groups = 0;
function test(name, fn) { fn(); groups++; console.log('PASS ' + name); }

test('AH=58h AL=00h reads back the strategy AL=01h set', () => {
  const m = setup();
  strategy(m, 2);
  assert.equal(call(m, 0x58, 0, {}).ax & 0xff, 2);
});

test('last fit from the frontier takes the top of conventional memory', () => {
  const m = setup();
  m.mem.fill(0xa5, 0x301 << 4, 0x400 << 4);        // what a shrunk image left above its block
  strategy(m, 2);
  const seg = alloc(m, 0x21d);
  assert.equal(seg, DEFAULT_ALLOC_TOP - 0x21d, 'block ends at the ceiling');
  assert(m.mem.slice(0x301 << 4, 0x400 << 4).every(v => v === 0xa5), 'memory just above the frontier untouched');
  const rows = walk(m);
  assert(rows.some(r => r.seg === seg && r.size === 0x21d && r.owner === m.curPsp));
  // The rest below it is still allocatable, first fit from the bottom.
  strategy(m, 0);
  assert.equal(alloc(m, 0x10), 0x301);
  walk(m);
  // Freeing the top block gives the ceiling back.
  free(m, seg);
  const big = DEFAULT_ALLOC_TOP - (0x301 + 0x10) - 1;   // frontier above the 0x10 block, less a header
  assert.equal(call(m, 0x48, 0, { bx: 0xffff }).bx, big);
  walk(m);
});

test('last fit picks the highest free region and carves from its top', () => {
  const m = setup();
  const a = alloc(m, 0x40), b = alloc(m, 0x10), c = alloc(m, 0x40), d = alloc(m, 0x10);
  // Take the rest so the frontier is gone, then open two holes.
  const rest = alloc(m, DEFAULT_ALLOC_TOP - m.allocTop - 1);
  free(m, a); free(m, c);
  strategy(m, 2);
  assert.equal(alloc(m, 0x8), c + 0x40 - 0x8, 'top of the higher hole');
  assert.deepEqual([b, d, rest].map(s => m.memBlocks.has(s)), [true, true, true]);
  walk(m);
});

test('best fit picks the smallest hole that fits', () => {
  const m = setup();
  const a = alloc(m, 0x80), b = alloc(m, 0x10), c = alloc(m, 0x20), d = alloc(m, 0x10);
  free(m, a); free(m, c);
  strategy(m, 1);
  assert.equal(alloc(m, 0x18), c, 'the 0x20 hole, not the 0x80 one or the frontier');
  assert.deepEqual([b, d].map(s => m.memBlocks.has(s)), [true, true]);
  walk(m);
});

test('first fit is unchanged: lowest hole first', () => {
  const m = setup();
  const a = alloc(m, 0x80); alloc(m, 0x10);
  free(m, a);
  strategy(m, 0);
  assert.equal(alloc(m, 0x10), a);
  walk(m);
});

test('UMB bits without UMBs fall back to conventional memory under the low bits', () => {
  const m = setup();
  strategy(m, 0x82);                                  // UMB first, then last fit
  assert.equal(alloc(m, 0x10), DEFAULT_ALLOC_TOP - 0x10);
  walk(m);
});

console.log(JSON.stringify({ groups, status: 'PASS' }));
