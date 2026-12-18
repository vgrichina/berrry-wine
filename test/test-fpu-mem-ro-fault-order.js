'use strict';
// Invoke the production handler with malformed threaded operands. A Wasm
// bounds trap must retain the eager base-read / IP-write / displacement-read
// order, including an IP addition that wraps to zero.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {instrument} = require('./helpers/fpu-mem-ro-6872-fixture.cjs');
const {checkLoadPeEntry} = require('../lib/process-boot');

function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm',
  factFile = 'build/watx-facts.json') {
  const fixture = instrument(fs.readFileSync(file), JSON.parse(fs.readFileSync(factFile)));
  const module = new WebAssembly.Module(fixture.bytes);
  const memory = new WebAssembly.Memory({initial: 8192, maximum: 8192, shared: true});
  const imports = {};
  for (const entry of WebAssembly.Module.imports(module)) {
    (imports[entry.module] ||= {})[entry.name] = entry.kind === 'memory' ? memory
      : entry.name === 'math_log2' ? Math.log2
      : entry.name === 'math_pow2' ? value => 2 ** value : () => 0;
  }
  const e = new WebAssembly.Instance(module, imports).exports;
  const bytes = new Uint8Array(memory.buffer), view = new DataView(memory.buffer);
  const global = name => e['__ro6872g' + name];
  const set = (name, value) => { global(name).value = value; };
  const get = name => global(name).value >>> 0;
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/notepad.exe'));
  bytes.set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_fault_unmapped(2);
  e.set_uop(0);
  const guest = 0xc10000, operand = e.guest_to_wasm(guest) >>> 0;
  const thread = operand + 4096, registers = get('reg_base');
  const fp = get('fpu_base'), image = get('fpu_image_base');
  const originalFP = () => Buffer.concat([
    Buffer.from(bytes.subarray(fp, fp + 64)),
    Buffer.from(bytes.subarray(image, image + 32)),
  ]);
  function seed(ip, base = registers) {
    set('reg_base', base);
    set('ip', ip);
    set('resume_ip', 0x12345678);
    set('steps', 0);
    set('eip_redirected', 0);
    set('mmx_pend', 0);
    set('fpu_direct', 1);
    set('fpu_direct_on', 1);
    set('fpu_top', 0);
    set('fpu_tag', 1);
    set('fpu_ext', 0);
    set('fpu_cw', 0x37f);
    set('fpu_sw', 0);
    view.setUint32(registers, guest, true);
    view.setInt32(thread, 0, true);
    view.setFloat64(operand, 1.25, true);
  }
  const op = 5 << 8; // DD /0: FLD qword [base + displacement].
  let cases = 0;
  for (const ip of [thread, 0xfffffffc]) {
    seed(ip, memory.buffer.byteLength);
    const before = originalFP();
    assert.throws(() => e.__ro6872(op), WebAssembly.RuntimeError);
    assert.equal(get('ip'), ip, 'base fault precedes the IP write');
    assert.equal(get('resume_ip'), 0x12345678);
    assert(originalFP().equals(before));
    cases++;
  }
  for (const ip of [memory.buffer.byteLength - 2, 0xfffffffc, 0xffffffff]) {
    seed(ip);
    const before = originalFP();
    assert.throws(() => e.__ro6872(op), WebAssembly.RuntimeError);
    assert.equal(get('ip'), (ip + 4) >>> 0, 'displacement fault follows the IP write');
    assert.equal(get('resume_ip'), 0x12345678);
    assert.equal(get('fpu_top'), 0);
    assert.equal(get('fpu_tag'), 1);
    assert(originalFP().equals(before));
    cases++;
  }
  // Both loads read the same word. Its value serves as a guest base and as
  // the displacement, while the subsequent group decoding still selects FLD.
  seed(thread, thread);
  view.setUint32(thread, guest / 2, true);
  e.__ro6872(op);
  assert.equal(get('ip'), thread + 4);
  assert.equal(get('resume_ip'), thread + 4);
  assert.equal(get('fpu_top'), 7);
  assert.equal(get('fpu_tag'), 129);
  assert.equal(view.getFloat64(fp + 56, true), 1.25);
  cases++;
  console.log('PASS production x87 base/displacement fault order, wrapping IP and aliased operand (' + cases + ' cases)');
  return {pass: true, cases};
}

module.exports = {run};
if (require.main === module) {
  try { run(process.argv[2], process.argv[3]); }
  catch (error) { console.error(error); process.exitCode = 1; }
}
