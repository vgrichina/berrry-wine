'use strict';

// Authored NE imports, no game assets or retained observations. Default: shipped
// module. --source compiles the actual full source closure in RAM; --compat
// selects the other shipped compiler mode. Neither mode writes a module.
// Win16 SDK: UINT WINAPI GetSystemPaletteUse(HDC), FAR Pascal, one WORD.
// Microsoft KB Q68228 also corrects the 3.0 header to WORD FAR PASCAL ...(HDC).
// https://learn.microsoft.com/windows/win32/api/wingdi/nf-wingdi-getsystempaletteuse
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), code = [], relocs = [], entries = {};
  b.fill(0, 0x200);
  // USER, KERNEL retain the common fixture's module indices; add GDI.
  b.writeUInt16LE(3, 0x80 + 0x1e);
  b.writeUInt16LE(12, 0x80 + 0x94);
  b[0x80 + 0xbc] = 3; b.write('GDI', 0x80 + 0xbd);
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const pushMem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module = 3) => {
    emit(0x9a); relocs.push({ at: code.length, ordinal, module });
    word(0xffff); word(0);
  };
  // Each entry is ordinary guest code with its own relocated public far CALL.
  // Host chooses an entry and supplies argument data, never modifies code.
  for (const [name, ordinal, args, module] of [
    ['query', 374, [0x300], 3], ['set', 373, [0x300, 0x302], 3],
    ['getDC', 66, [0x300], 1], ['releaseDC', 68, [0x300, 0x302], 1],
    ['saveDC', 30, [0x300], 3], ['restoreDC', 39, [0x300, 0x302], 3],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem); api(ordinal, module);
    // Store full EAX: catches a DWORD/handle return or unmasked upper bits.
    emit(0x66, 0xa3); word(0x310);
    emit(0xc7, 0x06); word(0x31e); word(0x600d);
    emit(0xeb, 0xfe);
  }
  assert(code.length < 0x1000);
  b.set(code, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  return { b, entries, relocs };
}

async function run(bytes) {
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = value => diagnostics.push(value >>> 0);
    } });
  try {
    const e = h.exports, f = image();
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public image loader recognizes NE');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const read16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const write16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = read16(code + r.at);
      assert.equal(read16(code + r.at + 2), e.win16_thunk_sel(), 'real imported selector');
      assert.equal(e.win16_thunk_module(off), r.module === 1 ? 2 : 3, 'public module binding');
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal, 'public ordinal binding');
    }
    const stack = e.get_esp(), segments = ['cs', 'ds', 'es', 'ss'];
    const savedSegments = segments.map(n => e['get_sreg_' + n]());
    const guards = { ebx: 0x13572468, ecx: 0x24681357, edx: 0x89abcdef,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let calls = 0;
    function call(name, args) {
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Only args + far return may touch the caller's stack. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      e.clear_yield(); e.set_eip(code + f.entries[name]);
      for (let n = 0; n < 32 && read16(data + 0x31e) !== 0x600d; n++) {
        try { e.run(32); }
        catch (error) {
          console.error(JSON.stringify({ entry: name, diagnostics,
            moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
          throw error;
        }
        assert.equal(e.get_yield_reason(), 0, name + ' stays synchronous');
      }
      assert.equal(read16(data + 0x31e), 0x600d, name + ' returns to caller CS:IP');
      assert.equal(e.get_esp(), stack, name + ' removes exact Pascal argument/far-return bytes');
      for (const [reg, value] of Object.entries(guards))
        assert.equal(e['get_' + reg]() >>> 0, value >>> 0, name + ' preserves ' + reg);
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      for (let i = -48; i < -4 - 2 * args.length; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const a = call('getDC', [0]), b = call('getDC', [0]);
    assert(a && b && a !== b && a <= 0xffff && b <= 0xffff, 'distinct mapped Win16 HDCs');
    assert.equal(call('query', [a]), 0, 'nonpalettized device returns SYSPAL_ERROR');
    assert.equal(call('set', [a, 2]), 0, 'nonpalettized setter fails');
    e.set_desktop_color_depth(8);
    assert.equal(call('query', [a]), 1, 'fresh physical palette is STATIC');
    assert.equal(call('query', [b]), 1, 'second public HDC sees same physical palette');
    // A mapped HDC is not its 32-bit backing value: passing that narrow token
    // straight to the backend must fail. The public bridge must widen it.
    assert.equal(e.test_call_GetSystemPaletteUse(a), 0, 'narrow HDC is not a backend HDC');
    const wide = e.test_call_GetDC(0) >>> 0;
    assert(wide > 0xffff, 'real backend HDC requires more than a Win16 WORD');
    assert.equal(e.test_call_SetSystemPaletteUse(wide, 2), 1);
    assert.equal(call('query', [a]), 2, 'public Win16 query observes actual Win32 backend mutation');
    assert.equal(call('set', [b, 1]), 2);
    assert.equal(e.test_call_GetSystemPaletteUse(wide), 1, 'Win32 query observes public Win16 setter');
    assert.equal(e.test_call_ReleaseDC(0, wide), 1);
    assert.equal(call('saveDC', [a]), 1);
    assert.equal(call('set', [a, 2]), 1, 'GDI.373 returns previous device usage');
    assert.equal(call('query', [b]), 2, 'GDI.374 sees another DC changing device usage');
    assert.equal(call('restoreDC', [a, 0xffff]), 1);
    assert.equal(call('query', [a]), 2, 'RestoreDC does not restore physical palette usage');
    assert.equal(call('query', [b]), 2);
    // Unknown mapped-handle indices deliberately fail fast in win16_h32;
    // these invalid values are accepted by the translator and reach GDI.
    for (const invalid of [0, 0x42, 0xffff]) {
      assert.equal(call('query', [invalid]), 0, 'invalid HDC ' + invalid);
      assert.equal(call('set', [invalid, 1]), 0, 'invalid setter cannot mutate device');
    }
    for (const usage of [0, 4, 0xffff]) assert.equal(call('set', [a, usage]), 0, 'invalid usage');
    assert.equal(call('query', [b]), 2, 'invalid calls preserve shared usage');
    // Retain the backend's existing NOSTATIC256 contract without claiming it
    // was defined by the historical Win16 SDK (which names only values 1/2).
    assert.equal(call('set', [b, 3]), 2);
    assert.equal(call('query', [a]), 3, 'existing backend NOSTATIC256 is shared');
    e.set_desktop_color_depth(32);
    assert.equal(call('query', [a]), 0, 'truecolor does not expose retained indexed usage');
    assert.equal(call('set', [a, 1]), 0, 'truecolor cannot change retained indexed usage');
    e.set_desktop_color_depth(8);
    assert.equal(call('query', [b]), 3, 'indexed usage survives rejected truecolor call');
    assert.equal(call('releaseDC', [0, a]), 1);
    assert.equal(call('query', [a]), 0, 'released mapping is invalid');
    const c = call('getDC', [0]);
    assert(c && c <= 0xffff);
    assert.equal(call('query', [c]), 3, 'new DC inherits device usage');
    assert.equal(call('set', [c, 1]), 3);
    assert.equal(call('query', [b]), 1, 'STATIC restored through a different public DC');
    assert.equal(call('releaseDC', [0, b]), 1);
    assert.equal(call('releaseDC', [0, c]), 1);
    console.log(JSON.stringify({ result: 'PASS', calls, moduleSha256: hash(bytes),
      fixtureSha256: hash(f.b), source: process.argv.includes('--source'),
      tailCalls: !process.argv.includes('--compat') }));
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
