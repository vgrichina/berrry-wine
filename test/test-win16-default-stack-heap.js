'use strict';
// An authored NE with a shared default stack and DGROUP. Its local allocations
// fit below 64KB together with static data and the entire declared stack.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image() {
  const { b } = modalImage(); b.fill(0, 0x200);
  const ne = 0x80;
  b.writeUInt16LE(0x2000, ne + 0x10); // initial local heap
  b.writeUInt16LE(0x3a00, ne + 0x12); // full reserved stack
  b.writeUInt16LE(0, ne + 0x18); // loader chooses initial SP
  b.writeUInt16LE(0x0a80, ne + 0x4e); // static DGROUP allocation
  const code = [], relocs = [];
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, v >>> 8 & 255);
  const store = (reg, off) => { emit(0x89, 6 | reg << 3); word(off); };
  store(4, 0x20);
  for (const [i, bytes] of [0x8008, 0x0814, 0x0814, 0x0651, 0x0d6a].entries()) {
    emit(0x6a, 0x40, 0x68); word(bytes); // LocalAlloc(LMEM_ZEROINIT, bytes)
    emit(0x9a); relocs.push(code.length); word(0xffff); word(0);
    store(0, 0x40 + i * 2); store(4, 0x60 + i * 2);
  }
  emit(0xc7, 6); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  b.set(code, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  for (const [i, off] of relocs.entries()) {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(off, p + 2);
    b.writeUInt16LE(2, p + 4); b.writeUInt16LE(5, p + 6);
  }
  return b;
}

async function main() {
  const wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm');
  const { exports: e, memory } = await bootRenderHarness({prebuiltModule: new WebAssembly.Module(wasm), fonts: 'none'});
  const b = image(); new Uint8Array(memory.buffer).set(b, e.get_staging());
  assert(e.load_ne(b.length));
  const base = e.win16_seg_base_of(3);
  const get = off => e.guest_read8(base + off) | e.guest_read8(base + off + 1) << 8;
  for (let i = 0; i < 100 && get(0xf0) !== 0x600d; i++) { e.clear_yield(); e.run(1000); }
  assert.equal(get(0xf0), 0x600d, 'all public calls returned to authored code');
  const sizes = [0x8008, 0x814, 0x814, 0x651, 0xd6a];
  const blocks = sizes.map((bytes, i) => ({bytes, handle: get(0x40 + i * 2), sp: get(0x60 + i * 2)}));
  assert(blocks.every(b => b.handle !== 0), 'all five allocations fit with static data and full declared stack: ' + JSON.stringify(blocks));
  const stack = get(0x20);
  for (const block of blocks) {
    assert.equal(block.sp, stack, 'Pascal frame balanced');
    assert(block.handle >= stack, 'heap is above the downward-growing stack');
    for (let i = 0; i < block.bytes; i++) assert.equal(e.guest_read8(base + block.handle + i), 0, 'zeroed payload');
  }
  for (let i = 1; i < blocks.length; i++) assert(blocks[i].handle >= blocks[i-1].handle + sizes[i-1], 'blocks do not overlap');
  assert.equal(e.get_sreg_ds(), e.get_sreg_ss(), 'real shared stack/DGROUP');
  assert.equal(get(0x0e), stack, 'instance stack bottom is actual initial SP');
  assert.equal(get(0x0a), stack - 0x3a00, 'entire declared stack reserved');
  console.log('PASS default-SP shared DGROUP: five real LocalAlloc calls, growth above stack, zeroing, no overlap, stack/instance header preserved');
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
