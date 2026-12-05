'use strict';
// Opt-in, non-shipping compiler overlay for Windows emulator compatibility.
// Never writes guest memory, changes allocator decisions, or flushes bins.
// Use transform with test/compile-src, then instantiate() for EVERY cooperative
// instance sharing the memory. Native Workers are deliberately unsupported.
const assert = require('node:assert/strict');
const IMPORT = 'allocation_observer';
const extra = `
(func (export "hao_heads") (param $i i32) (result i32)
 (if (result i32) (i32.eqz (local.get $i)) (then (global.get $free_list))
 (else (if (result i32) (i32.eq (local.get $i) (i32.const 1))
 (then (global.get $heap_large_free))
 (else (i32.wrap_i64 (call $heap_bin_get (i32.sub (local.get $i) (i32.const 2)))))))))
(func (export "hao_arenas") (result i32) (global.get $HEAP_ARENAS))
`;
function rename(source, name) {
 const needle = `(func $${name} `;
 assert.equal(source.split(needle).length, 2, `unique ${name} declaration`);
 return source.replace(needle, `(func $hao_original_${name} `);
}
function transform(file, source) {
 if (file === '01-header.wat') return source + `\n(import "host" "${IMPORT}" (func $hao_event (param i32 i32 i32)))\n`;
 if (file === '13-exports.wat') return source + extra;
 if (file === '10-helpers.wat') {
  source = rename(rename(source, 'heap_alloc'), 'heap_free_impl');
  return source + `
(func $heap_alloc (param $size i32) (result i32) (local $p i32)
 (call $hao_event (i32.const 1) (local.get $size) (i32.const 0))
 (local.set $p (call $hao_original_heap_alloc (local.get $size)))
 (call $hao_event (i32.const 2) (local.get $size) (local.get $p)) (local.get $p))
(func $heap_free_impl (param $p i32) (param $global i32) (result i32) (local $ok i32)
 (call $hao_event (i32.const 3) (local.get $p) (local.get $global))
 (local.set $ok (call $hao_original_heap_free_impl (local.get $p) (local.get $global)))
 (call $hao_event (i32.const 4) (local.get $p) (local.get $ok)) (local.get $ok))
`;
 }
 if (file === '09a0b-handlers-base-late.wat') return rename(source, 'heap_compact_free_list_bounded') + `
(func $heap_compact_free_list_bounded (param $budget i32) (result i32) (local $n i32)
 (call $hao_event (i32.const 5) (local.get $budget) (i32.const 0))
 (local.set $n (call $hao_original_heap_compact_free_list_bounded (local.get $budget)))
 (call $hao_event (i32.const 6) (local.get $budget) (local.get $n)) (local.get $n))
`;
 return source;
}
class AllocationObserver {
 constructor({size = 960064, maxRecords = 4096, maxNodes = 65536, emit = () => {}} = {}) {
  assert(Number.isInteger(size) && size > 0 && size < 0x7ffffff0);
  assert(Number.isInteger(maxRecords) && maxRecords > 0);
  assert(Number.isInteger(maxNodes) && maxNodes > 0 && maxNodes <= 65536);
  this.size = size; this.need = Math.max(16, Math.ceil((size + 4) / 8) * 8);
  this.maxRecords = maxRecords; this.maxNodes = maxNodes; this.emit = emit;
  this.Instance = WebAssembly.Instance;
  this.instances = []; this.ranges = []; this.records = []; this.failed = null;
 }
 // Synchronous so the same entry point works for main and cooperative peers.
 instantiate(module, imports) {
  assert(WebAssembly.Module.imports(module).some(x => x.module === 'host' && x.name === IMPORT), 'instrumented module required');
  const state = {id: this.instances.length, exports: null, memory: imports.host.memory, pending: []};
  assert(state.memory instanceof WebAssembly.Memory, 'shared memory import required');
  const host = {...imports.host, [IMPORT]: (op, a, b) => {
   try { this.event(state, op, a >>> 0, b >>> 0); }
   catch (e) { this.failed ||= e.message; throw e; } // Incomplete trace fails closed.
  }};
  const instance = new this.Instance(module, {...imports, host});
  state.exports = instance.exports;
  assert.equal(typeof state.exports.hao_heads, 'function');
  this.instances.push(state); return instance;
 }
 read(s, p) {
  const w = s.exports.guest_to_wasm(p) >>> 0;
  assert(w && w + 4 <= s.memory.buffer.byteLength, 'unmapped observed header');
  return new DataView(s.memory.buffer).getUint32(w, true);
 }
 extent(s, p) {
  assert(p >= 4); const start = p - 4, raw = this.read(s, start), bytes = raw & 0xfffffff8;
  assert(bytes >= 16 && start + bytes <= 0x100000000, 'invalid observed extent');
  return {start, bytes, end: start + bytes, raw,
   wasmPayload: s.exports.guest_to_wasm(p) >>> 0};
 }
 overlaps(x) { return this.ranges.some(y => x.start < y.end && y.start < x.end); }
 census(s) {
  const e = s.exports, dv = new DataView(s.memory.buffer), table = e.hao_arenas() >>> 0;
  const count = dv.getUint32(table, true); assert(count <= 1024, 'arena count');
  const arenas = [];
  for (let i = 0; i < count; i++) {
   const r = table + 16 + i * 16, base = dv.getUint32(r, true);
   if (base) arenas.push({base, end: dv.getUint32(r + 8, true)});
  }
  const seen = new Set(), fit = [], overlap = []; let largest = 0;
  for (let list = 0; list < 33; list++) {
   for (let p = e.hao_heads(list) >>> 0; p; p = this.read(s, p + 4)) {
    assert(!seen.has(p) && seen.size < this.maxNodes, 'cyclic/overbudget private list'); seen.add(p);
    assert(!(p & 7) && arenas.some(a => p >= a.base && p + 8 <= a.end), 'free header outside allocated arena');
    const x = this.extent(s, p + 4);
    assert(!(x.raw & 7) && arenas.some(a => p >= a.base && x.end <= a.end), 'free extent outside allocated arena');
    largest = Math.max(largest, x.bytes);
    if (x.bytes >= this.need) fit.push({...x, list});
    if (this.overlaps(x)) overlap.push({...x, list});
   }
  }
  // Bump tails are distinct from listed free blocks; no aggregate-fit inference.
  return {instance: s.id, nodes: seen.size, largest, fit, overlap,
   lowTail: {start: e.get_heap_ptr() >>> 0, end: e.get_heap_end() >>> 0},
   sparseTail: {start: e.get_heap_sparse_ptr() >>> 0, end: e.get_heap_sparse_end() >>> 0}};
 }
 record(s, op, a, b, extent) {
  assert(this.records.length < this.maxRecords, 'trace record budget exhausted');
  const row = {sequence: this.records.length + 1, instance: s.id, op, a, b,
   eip: s.exports.get_eip() >>> 0, extent,
   owners: this.instances.map(x => this.census(x))};
  this.records.push(row); this.emit(row);
 }
 event(s, op, a, b) {
  assert(s.exports, 'allocator called during instantiation');
  if (op === 1) { if (a === this.size) this.record(s, 'allocate-before', a, b); return; }
  if (op === 2) {
   const x = b ? this.extent(s, b) : null;
   if (a === this.size && x && !this.ranges.some(y => y.start === x.start && y.end === x.end)) {
    assert(this.ranges.length < 256, 'tracked extent budget'); this.ranges.push(x);
   }
   if (a === this.size || (x && this.overlaps(x))) this.record(s, 'allocate-after', a, b, x);
   return;
  }
  if (op === 3) {
   // Invalid/unrelated frees must retain production refusal behavior. Only
   // pointers within a known target extent need observation before freeing.
   const relevant = a >= 4 && this.ranges.some(x => a - 4 >= x.start && a - 4 < x.end);
   s.pending.push(relevant ? this.extent(s, a) : null);
   if (relevant) this.record(s, 'free-before', a, b, s.pending.at(-1));
   return;
  }
  if (op === 4) { const x = s.pending.pop(); if (x) this.record(s, 'free-after', a, b, x); return; }
  if ((op === 5 || op === 6) && this.ranges.length) this.record(s, op === 5 ? 'compact-before' : 'compact-after', a, b);
 }
 report() { return {complete: !this.failed, error: this.failed, size: this.size, need: this.need,
  instances: this.instances.length, ranges: this.ranges, records: this.records.length}; }
}
module.exports = {transform, AllocationObserver};
