'use strict';

// Self-contained authored NE, actual imported far CALLs; no game assets.
// Microsoft Windows 3.0 SDK Reference vol. 1: OutputDebugString and Windows
// Calling Convention: one long string pointer, Pascal cleanup, void, all registers
// preserved. NULL/invalid input behavior below is emulator diagnostic policy,
// not a claim about historical Windows invalid-pointer behavior.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), relocs = [], entries = [];
  b.fill(0, 0x200);
  // Two independent real import relocation sites, both KERNEL.115.
  for (const at of [0, 64]) {
    entries.push(at);
    b.set([0xff, 0x36, 0x02, 0x03, // push selector (high half of far ptr)
      0xff, 0x36, 0x00, 0x03, // push offset
      0x8c, 0x26, 0x20, 0x03, 0x8c, 0x2e, 0x22, 0x03, // save FS/GS
      0x9a, 0xff, 0xff, 0, 0, // relocated far CALL
      0x8c, 0x26, 0x24, 0x03, 0x8c, 0x2e, 0x26, 0x03, // observe FS/GS
      0xc7, 0x06, 0x1e, 0x03, 0x0d, 0x60, 0xeb, 0xfe], 0x200 + at);
    relocs.push(at + 17);
  }
  b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((at, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(at, p + 2);
    b.writeUInt16LE(2, p + 4); b.writeUInt16LE(115, p + 6);
  });
  return { b, relocs, entries };
}

async function run(bytes) {
  const diagnostics = [], messages = [];
  let memory;
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = v => diagnostics.push(v >>> 0);
      host.log = (p, n) => messages.push(Buffer.from(new Uint8Array(memory.buffer, p >>> 0, n >>> 0)));
    } });
  memory = h.memory;
  try {
    const e = h.exports, f = image();
    new Uint8Array(memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public NE load');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const read16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const write16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
    for (const at of f.relocs) {
      const off = read16(code + at);
      assert.equal(read16(code + at + 2), e.win16_thunk_sel());
      assert.equal(e.win16_thunk_module(off), 1);
      assert.equal(e.win16_thunk_ordinal(off), 115);
    }
    const stack = e.get_esp(), selectors = ['cs', 'ds', 'es', 'ss'];
    const saved = selectors.map(n => e['get_sreg_' + n]());
    const guards = { eax: 0xfacea55a, ebx: 0x13572468, ecx: 0x24681357,
      edx: 0x89abcdef, ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    const ds = e.get_sreg_ds(), cs = e.get_sreg_cs();
    const limit = e.win16_seg_limit(ds >>> 3);
    const codeLimit = e.win16_seg_limit(cs >>> 3);
    assert(limit > 0x700 && limit <= 65536);
    assert(codeLimit > 0x700 && codeLimit < 65536, 'small selector proves bounds independently of offset wrap');
    let calls = 0;
    function call(sel, off, expected, entry = calls % 2) {
      write16(data + 0x300, off); write16(data + 0x302, sel);
      write16(data + 0x31e, 0);
      e.set_esp(stack);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      const eax = (guards.eax ^ calls) >>> 0;
      e.set_eax(eax);
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      const count = messages.length;
      e.clear_yield(); e.set_eip(code + f.entries[entry]);
      for (let n = 0; n < 32 && read16(data + 0x31e) !== 0x600d; n++) {
        try { e.run(16); } catch (error) {
          console.error(JSON.stringify({ calls, sel, off, diagnostics, moduleSha256: hash(bytes) }));
          throw error;
        }
        assert.equal(e.get_yield_reason(), 0, 'synchronous diagnostic');
      }
      assert.equal(read16(data + 0x31e), 0x600d, 'returns to original CS:IP');
      assert.equal(e.get_esp(), stack, 'exact four-byte Pascal argument plus four-byte far return cleanup');
      for (const [reg, value] of Object.entries(guards))
        assert.equal(e['get_' + reg]() >>> 0, reg === 'eax' ? eax : value >>> 0, 'SDK register preservation: ' + reg);
      assert.deepEqual(selectors.map(n => e['get_sreg_' + n]()), saved, 'selector integrity');
      assert.equal(read16(data + 0x324), read16(data + 0x320), 'FS preserved');
      assert.equal(read16(data + 0x326), read16(data + 0x322), 'GS preserved');
      for (let i = -48; i < -8; i++) assert.equal(e.guest_read8(stack + i), 0xa5, 'lower stack guard');
      for (let i = 0; i < 16; i++) assert.equal(e.guest_read8(stack + i), 0xa5, 'upper stack guard');
      assert.equal(messages.length, count + (expected === null ? 0 : 1), 'exact host log count');
      if (expected !== null) assert.deepEqual(messages[count], expected, 'exact bounded ANSI bytes, without NUL');
      calls++;
    }
    const text = Buffer.from([0x41, 0x80, 0xff, 0x0d, 0x0a]);
    put(data + 0x601, Buffer.concat([text, Buffer.from([0, 0x58, 0]) ]));
    call(ds, 0x601, text); call(ds, 0x601, text);
    // Same nonzero offset in a different readable selector; catches DS-only
    // conversions and passing a host-linear rather than guest-linear pointer.
    const other = Buffer.from('code selector');
    put(code + 0x601, Buffer.concat([other, Buffer.from([0])]));
    call(cs, 0x601, other);
    put(data + 0x601, Buffer.from([0])); call(ds, 0x601, null);
    put(data, Buffer.from([0x5a, 0])); call(ds, 0, Buffer.from('Z'));
    call(0, 0, null); call(0, 0x601, null);
    call(0xfff7, 0x601, null); call(ds & ~7, 0x601, null);
    // A terminator on the final valid byte is accepted. A terminator only
    // outside the selector limit must never make that unterminated input log.
    put(data + limit - 3, Buffer.from([0x42, 0x43, 0]));
    call(ds, limit - 3, Buffer.from('BC')); call(ds, limit - 1, null);
    put(data + limit - 3, Buffer.from([0x42, 0x43, 0x44, 0]));
    call(ds, limit - 3, null);
    if (limit < 65536) { call(ds, limit, null); call(ds, limit + 1, null); }
    put(code + codeLimit - 3, Buffer.from([0x55, 0x56, 0]));
    call(cs, codeLimit - 3, Buffer.from('UV'));
    put(code + codeLimit - 3, Buffer.from([0x55, 0x56, 0x57, 0]));
    call(cs, codeLimit - 3, null); call(cs, codeLimit, null); call(cs, codeLimit + 1, null);
    // Input stays borrowed and unchanged; a later call sees fresh bytes.
    put(data + 0x601, Buffer.from([0x51, 0, 0x52]));
    call(ds, 0x601, Buffer.from('Q'));
    assert.deepEqual(Buffer.from([0, 1, 2].map(i => e.guest_read8(data + 0x601 + i))), Buffer.from([0x51, 0, 0x52]));
    console.log(JSON.stringify({ result: 'PASS', calls, logCount: messages.length,
      moduleSha256: hash(bytes), fixtureSha256: hash(f.b),
      source: process.argv.includes('--source'), tailCalls: !process.argv.includes('--compat') }));
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run };
