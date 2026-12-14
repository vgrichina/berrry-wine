'use strict';

const assert = require('node:assert/strict');
const { carrier } = require('./helpers/global-cs-carrier-5620.cjs');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');

// Literal expectations independent of MiniPe's layout calculations. In
// particular, an in-image but wrong entry is not a suitable returning carrier.
function inspect(b) {
  assert.equal(b.length, 0x400);
  assert.equal(b.toString('hex', 0, 2), '4d5a');
  assert.equal(b.readUInt32LE(0x3c), 0x40);
  assert.equal(b.toString('hex', 0x40, 0x44), '50450000');
  assert.equal(b.readUInt16LE(0x44), 0x14c);
  assert.equal(b.readUInt16LE(0x46), 1);
  assert.equal(b.readUInt16LE(0x54), 0xe0);
  assert.equal(b.readUInt16LE(0x56), 0x010f, 'EXE, relocations stripped');
  assert.equal(b.readUInt16LE(0x58), 0x10b);
  assert.equal(b.readUInt32LE(0x68), 0x1020, 'returning entry RVA');
  assert.equal(b.readUInt32LE(0x74), 0x400000);
  assert.equal(b.readUInt32LE(0x78), 0x1000);
  assert.equal(b.readUInt32LE(0x7c), 0x200);
  assert.equal(b.readUInt32LE(0x90), 0x2000);
  assert.equal(b.readUInt32LE(0x94), 0x200);
  assert.equal(b.readUInt16LE(0x9c), 2);
  assert.equal(b.readUInt32LE(0xa0), 0x100000, 'stack reserve');
  assert.equal(b.readUInt32LE(0xa4), 0x1000, 'stack commit');
  assert.equal(b.readUInt32LE(0xa8), 0x100000, 'heap reserve');
  assert.equal(b.readUInt32LE(0xac), 0x1000, 'heap commit');
  assert.equal(b.readUInt32LE(0xb4), 16);
  assert(b.subarray(0xb8, 0x138).every(x => x === 0), 'no directories, including relocations/imports/resources');
  assert.equal(b.toString('hex', 0x138, 0x140), '2e74657874000000');
  assert.equal(b.readUInt32LE(0x140), 0x1000);
  assert.equal(b.readUInt32LE(0x144), 0x1000);
  assert.equal(b.readUInt32LE(0x148), 0x200);
  assert.equal(b.readUInt32LE(0x14c), 0x200);
  assert.equal(b.readUInt32LE(0x15c), 0xe0000060);
  const va = b.readUInt32LE(0x144), raw = b.readUInt32LE(0x14c), size = b.readUInt32LE(0x148);
  assert(raw + size <= b.length && va + b.readUInt32LE(0x140) <= b.readUInt32LE(0x90));
  const entry = b.readUInt32LE(0x68), offset = raw + entry - va;
  assert(entry >= va && offset + 6 <= raw + size);
  assert.equal(b.toString('hex', offset, offset + 6), 'b800000000c3', 'zero result and plain RET ABI');
}

async function main() {
  const bytes = carrier(); inspect(bytes); assert.deepEqual(bytes, carrier());
  for (const [label, change] of [
    ['wrong entry', b => b.writeUInt32LE(0x1030, 0x68)],
    ['raw extent', b => b.writeUInt32LE(0x600, 0x148)],
    ['section outside image', b => b.writeUInt32LE(0x2000, 0x144)],
    ['undersized stack reserve', b => b.writeUInt32LE(0x800, 0xa0)],
    ['wrong entry result', b => b[0x221] = 1],
    ['callee pops nonexistent argument', b => { b[0x225] = 0xc2; b[0x226] = 4; }],
  ]) {
    const mutant = Buffer.from(bytes); change(mutant);
    assert.throws(() => inspect(mutant), assert.AssertionError, label);
  }
  const h = await bootRenderHarness({ fonts: 'none' }), e = h.exports;
  function load(b) {
    new Uint8Array(h.memory.buffer).set(b, e.get_staging());
    return checkLoadPeEntry(e.load_pe(b.length));
  }
  for (const [label, change, code] of [
    ['non-i386', b => b.writeUInt16LE(0x8664, 0x44), -6],
    ['raw pointer outside file', b => b.writeUInt32LE(0x600, 0x14c), -7],
    ['section outside image', b => b.writeUInt32LE(0x2000, 0x144), -8],
    ['image overlaps stack', b => b.writeUInt32LE(0x7fffffff, 0x90), -9],
  ]) {
    const mutant = Buffer.from(bytes); change(mutant);
    assert.throws(() => load(mutant), new RegExp(`load_pe ${code}`), label + ' checked failure before execution');
  }
  function runEntry(b) {
    assert.equal(load(b), 0x401020);
    assert.equal(e.get_eip(), 0x401020);
    assert.equal(e.get_current_thread_id(), 1, 'ordinary checked load has actual guest TID 1');
    assert.equal(e.get_image_base(), 0x400000);
    assert.equal(e.get_code_start(), 0x401000);
    assert.equal(e.get_code_end(), 0x402000);
    assert.equal(e.get_num_thunks(), 0);
    assert(e.get_thunk_base() > 0 && e.get_thunk_end() >= e.get_thunk_base(), 'valid empty thunk range');
    assert.equal(e.get_rsrc_rva(), 0);
    assert.equal(e.get_exe_stack_reserve(), 0x100000);
    const esp = e.get_esp();
    const wa = require('../lib/region-map.generated').g2w(esp, e.get_image_base());
    assert.equal(new DataView(h.memory.buffer).getUint32(wa, true), 0, 'loader return sentinel');
    // These controls deliberately replace code at the same guest address in
    // one bounded Memory. Retire the decoded code before executing each image.
    e.invalidate_code_range(0x401000, 0x1000);
    e.run(32);
    assert.equal(e.get_eip(), 0, 'entry returns to sentinel without trap');
    assert.equal(e.get_eax(), 0, 'entry result');
    assert.equal(e.get_esp(), esp + 4, 'plain return consumes only return word');
  }
  runEntry(bytes);
  const result = Buffer.from(bytes); result[0x221] = 1;
  assert.throws(() => runEntry(result), /entry result/, 'executed wrong-result mutant');
  const pop = Buffer.from(bytes); pop[0x225] = 0xc2; pop[0x226] = 4;
  assert.throws(() => runEntry(pop), /plain return/, 'executed wrong-stack ABI mutant');
  runEntry(bytes);
  const fields = ['get_image_base', 'get_code_start', 'get_code_end', 'get_thunk_base',
    'get_thunk_end', 'get_num_thunks', 'get_rsrc_rva'];
  const metadata = fields.map(n => e[n]());
  const sibling = await bootRenderHarness({ prebuiltModule: h.module, memory: h.memory, fonts: 'none' });
  assert.equal(sibling.memory, h.memory, 'thread instance retains actual shared Memory');
  sibling.exports.init_thread(1, ...metadata);
  assert.equal(sibling.exports.get_current_thread_id(), 2);
  assert.deepEqual(fields.map(n => sibling.exports[n]()), metadata, 'all seven fork/Worker image metadata fields survive init_thread');
  console.log('PASS authored global-CS carrier: deterministic PE32, section/directory bounds, checked rejects, actual TID1 entry/stack ABI and semantic mutants');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
