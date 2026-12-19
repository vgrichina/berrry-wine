#!/usr/bin/env node
'use strict';
// Public authored PE callers and a real x86 SEH catch/unwind. No game input,
// private handler exports, substituted catch result, or host control transfer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const raw = r => r - 0x1000 + 0x200;
function fixture() {
  const b = pe([]), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  for (const [i, dll, api] of [[0, 'MSVCR80.dll', '_CxxThrowException'], [1, 'KERNEL32.dll', 'RtlUnwind']]) {
    const d = raw(0x1800 + i * 20), t = 0x1900 + i * 16;
    b.writeUInt32LE(t, d); b.writeUInt32LE(0x1880 + i * 32, d + 12); b.writeUInt32LE(t, d + 16);
    b.write(dll + '\0', raw(0x1880 + i * 32)); b.writeUInt32LE(0x1a00 + i * 64, raw(t));
    b.write(api + '\0', raw(0x1a02 + i * 64));
  }
  b.writeUInt32LE(60, o + 108); return b;
}
(async () => {
  const bytes = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256: ' + require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const exits = [], payloads = [];
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule: new WebAssembly.Module(bytes), fonts: 'none',
    extraHostOverrides: { exit: code => exits.push(code >>> 0),
      cxx_throw: p => payloads.push([0, 4, 8].map(k => e.guest_read32(p + k) >>> 0)) },
  });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000);
  const stack = e.guest_alloc(0x10000) + 0xff00, tib = e.guest_alloc(64), out = e.guest_alloc(128);
  // Registrations belong to callers above the raising ESP. Space below ESP
  // is scratch for real dispatcher/handler/unwind frames.
  const object = e.guest_alloc(16), info = e.guest_alloc(16), frame = stack + 128, inner = frame - 32;
  const put = (a, v) => e.guest_write32(a, v), get = a => e.guest_read32(a) >>> 0;
  put(object, 0x1234abcd);
  const code = bytes => { const p = e.guest_alloc(bytes.length); bytes.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stop = code([0xeb, 0xfe]);
  // Inner frame: distinguish the real search call from RtlUnwind's cleanup call.
  const cleanup = code([0x8b, 0x44, 0x24, 4, 0xf6, 0x40, 4, 2, 0x74, 8,
    0xff, 0x05, ...le(out + 64), 0xeb, 6, 0xff, 0x05, ...le(out + 68), 0xb8, ...le(1), 0xc3]);
  // Catch runs only after the guest handler calls RtlUnwind to its registration.
  const caught = code([0xc7, 0x05, ...le(out + 72), ...le(1), 0xe9, ...le(0)]);
  // Patch the relative final jump to our bounded observation loop.
  put(caught + 11, stop - (caught + 15));
  const handler = code([
    0x8b, 0x74, 0x24, 4,                 // esi = ExceptionRecord
    0xbf, ...le(out), 0xb9, ...le(8), 0xf3, 0xa5, // copy real record before unwind mutates flags
    0x8b, 0x44, 0x24, 4, 0x6a, 0, 0x50, 0x6a, 0,
    0x68, ...le(frame), 0xff, 0x15, ...le(BASE + 0x1910), // RtlUnwind(frame,0,record,0)
    0x64, 0xc7, 0x05, ...le(0), ...le(0xffffffff), // unlink target registration
    0xbc, ...le(stack), 0xb8, ...le(caught), 0xff, 0xe0,
  ]);
  const decline = code([0xff, 0x05, ...le(out + 80), 0xb8, ...le(1), 0xc3]);
  const invalidContinue = code([
    0x8b, 0x44, 0x24, 4, 0x81, 0x38, ...le(0xe06d7363), 0x75, 3,
    0x31, 0xc0, 0xc3, // guest tries ExceptionContinueExecution for the C++ throw
    0x8b, 0x74, 0x24, 4, 0xbf, ...le(out), 0xb9, ...le(8), 0xf3, 0xa5,
    0xb8, ...le(1), 0xc3, // decline the resulting noncontinuable exception
  ]);
  let cases = 0;
  for (const uop of [0, 1]) for (const mode of ['caught', 'unhandled', 'declined', 'rethrow', 'noncontinuable']) {
    for (let k = 0; k < 128; k += 4) put(out + k, 0);
    exits.length = 0; payloads.length = 0;
    e.set_uop(uop); e.set_fs_base(tib); put(tib, 0xffffffff);
    if (mode === 'caught') { put(tib, inner); put(inner, frame); put(inner + 4, cleanup); put(frame, 0xffffffff); put(frame + 4, handler); }
    if (mode === 'declined' || mode === 'noncontinuable') { put(tib, frame); put(frame, 0xffffffff); put(frame + 4, mode === 'declined' ? decline : invalidContinue); }
    const ti = mode === 'rethrow' ? 0 : info, obj = mode === 'rethrow' ? 0 : object;
    const caller = code([0x68, ...le(ti), 0x68, ...le(obj), 0xff, 0x15, ...le(BASE + 0x1900),
      0xc7, 0x05, ...le(out + 76), ...le(1), 0xeb, 0xfe]);
    put(stack, 0x87654321); put(stack + 4, 0xabcdef01);
    e.set_esp(stack); e.set_eip(caller); e.clear_yield();
    for (let n = 0; n < 100 && !exits.length && !get(out + 72); n++) e.run(100);
    assert.equal(get(out + 76), 0, 'throw must never return into its caller');
    assert.equal(payloads.length, 1, 'existing host C++ diagnostic sees exact handoff');
    assert.deepEqual(payloads[0], [0x19930520, obj, ti]);
    assert.equal(get(object), 0x1234abcd, 'object is borrowed, not rewritten');
    assert.equal(get(stack), 0x87654321); assert.equal(get(stack + 4), 0xabcdef01);
    if (mode === 'caught') {
      assert.deepEqual(Array.from({ length: 8 }, (_, i) => get(out + i * 4)),
        [0xe06d7363, 1, 0, get(BASE + 0x1900), 3, 0x19930520, object, info]);
      assert.equal(get(out + 68), 1, 'real inner frame searched');
      assert.equal(get(out + 64), 1, 'real inner frame unwound');
      assert.equal(get(out + 72), 1, 'guest catch reached via RtlUnwind');
      assert.equal(e.get_esp() >>> 0, stack); assert.equal(get(tib), 0xffffffff); assert.deepEqual(exits, []);
    } else {
      if (mode === 'declined') assert.equal(get(out + 80), 1, 'guest handler actually declined');
      if (mode === 'noncontinuable') {
        assert.equal(get(out), 0xc0000025, 'same guest chain sees the new exception');
        assert.equal(get(out + 4), 1, 'new exception is noncontinuable');
        const nested = get(out + 8);
        assert.notEqual(nested, 0, 'new record links the original exception');
        assert.deepEqual(Array.from({ length: 8 }, (_, i) => get(nested + i * 4)),
          [0xe06d7363, 1, 0, get(BASE + 0x1900), 3, 0x19930520, object, info]);
      }
      assert.deepEqual(exits, [(mode === 'noncontinuable' ? 0xc0000025 : 0xe06d7363) | 0xde00].map(v => v >>> 0));
      assert.equal(e.get_eip() >>> 0, 0); assert.equal(e.get_yield_reason(), 2);
      e.run(100); assert.equal(exits.length, 1, 'unhandled does not resume/re-exit');
    }
    cases++;
  }
  console.log(`PASS _CxxThrowException: ${cases} real PE import/SEH cases, caught with guest RtlUnwind, unhandled/declined/null rethrow/noncontinuable, uop 0/1`);
})().catch(error => { console.error(error); process.exitCode = 1; });
