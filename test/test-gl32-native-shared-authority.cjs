#!/usr/bin/env node
'use strict';
// Actual interpreter module, with exports only; production memory helpers and
// production shared-heap allocation/validation remain intact.
const assert = require('node:assert/strict');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const { SharedHeap, BASE } = require('../lib/shared-heap');
const { GUEST_BASE } = require('../lib/region-map.generated');
const extra = `
  (func (export "probe_base") (param $base i32) (global.set $image_base (local.get $base)))
  (func (export "probe_native") (param $p i32) (result i32) (call $gl32_native (local.get $p)))
  (func (export "probe_gl32") (param $p i32) (result i32) (call $gl32 (local.get $p)))
  (func (export "probe_operand") (param $p i32) (param $group i32) (result f64)
    (call $fpu_load_mem (local.get $p) (local.get $group)))
  (func (export "probe_fld") (param $p i32) (result f64)
    (global.set $fpu_top (i32.const 0))
    (global.set $fpu_tag (i32.const 255))
    (call $fpu_exec_mem (i32.const 1) (i32.const 0) (local.get $p))
    (call $fpu_pop))
`;
async function main() {
  const bytes = compileSrcWasm((name, source) => name === '13-exports.wat' ? source + extra : source);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const heap = new SharedHeap(), calls = [];
  const context = { exports: null, getMemory: () => memory.buffer,
    sharedHeapOperation: (...args) => { calls.push(args.slice(0, 5)); return heap.call(...args.map(x => x >>> 0)); } };
  const imports = createHostImports(context);
  imports.host.memory = memory;
  const { instance } = await WebAssembly.instantiate(bytes, imports);
  const e = context.exports = instance.exports, view = new DataView(memory.buffer);
  const handle = heap.call(1, 0, 0, 0, 0).value;
  const ptr = heap.call(3, handle, 8, 8192, 0).value >>> 0;
  assert.equal(ptr, BASE, 'first production authority allocation witnesses the overlap');
  const put = (bits, address = ptr) => heap.call(11, address, 4, bits, 0);
  const wa = (ga, base) => (ga - base + GUEST_BASE) >>> 0;
  // Includes aligned overlap, a guest-page-edge DWORD, and modular wrap in
  // the intermediate subtraction. Private bytes deliberately disagree.
  for (const base of [0x7f000000, 0x79000000, 0x80010000]) {
    for (const address of [ptr, ptr + 4093]) {
      e.probe_base(base);
      view.setUint32(wa(address, base), 0x40200000, true); // private 2.5
      put(0x3fa00000, address); // authority 1.25
      assert.equal(e.probe_gl32(address) >>> 0, 0x3fa00000);
      assert.equal(e.probe_fld(address), 1.25, 'original FLD m32 uses authority');
      calls.length = 0;
      assert.equal(e.probe_native(address) >>> 0, 0x3fa00000, `native authority at base ${base.toString(16)}`);
      assert.deepEqual(calls, [[10, address | 0, 4, 0, 0]], 'exact authority DWORD read');
      assert.equal(e.probe_operand(address, 0), 1.25, 'native x87 floating operand');
      assert.equal(e.probe_fld(address), 1.25, 'original FLD m32 execution');
      put(0xffffff85, address);
      assert.equal(e.probe_operand(address, 2), -123, 'native x87 signed integer operand');
      put(0x80000000, address);
      assert(Object.is(e.probe_fld(address), -0), 'native FLD preserves negative zero');
    }
  }
  // Ordinary direct loads, including guest page edges and the last complete
  // direct DWORD, must keep native bit/float semantics without authority calls.
  e.probe_base(0x400000);
  for (const raw of [GUEST_BASE + 0x100, GUEST_BASE + 0xffd, 0x08000000 - 4]) {
    const ga = (raw - GUEST_BASE + 0x400000) >>> 0;
    view.setUint32(raw, 0x3fa00000, true);
    calls.length = 0;
    assert.equal(e.probe_native(ga) >>> 0, 0x3fa00000);
    assert.equal(e.probe_fld(ga), 1.25);
    assert.equal(calls.length, 0, 'ordinary direct memory never invokes authority');
  }
  // Nonoverlapping shared reads must work too, and an aliased private value
  // cannot make a retired allocation readable.
  put(0x3fa00000);
  assert.equal(e.probe_native(ptr) >>> 0, 0x3fa00000);
  assert.equal(heap.call(4, handle, 0, ptr, 0).value, 1);
  e.probe_base(0x7f000000);
  assert.throws(() => e.probe_native(ptr), { code: 'ESHAREDHEAP_ACCESS' });
  assert.throws(() => e.probe_fld(ptr), { code: 'ESHAREDHEAP_ACCESS' });
  console.log('PASS actual-module native shared authority: three aliased bases, publication, FLD/signed operands/negative zero, ordinary direct edges, retired allocation');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
