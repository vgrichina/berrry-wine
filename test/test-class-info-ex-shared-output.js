#!/usr/bin/env node
'use strict';
// Emulator game UI compatibility: authored x86 calls public GetClassInfoExA/W.
// Independent 32-bit WNDCLASSEX layout (48 bytes, including cbSize/hIconSm):
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-wndclassexa
// Ordinary A/W registrations use independently created large/small icons.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], registrations = [], icons = [], bitmaps = new Set(), entries = {};
  let dll = 0, gdi = 0, kernel = 0, heap = 0, calls = 0, queries = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const text = (s, wide = false) => {
    const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length);
    put(p, b); return p;
  };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE loaded'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(read(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    }
    const api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : /^(GetObjectA|DeleteObject)$/.test(name) ? gdi : dll, text(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')), [text('kernel32.dll')]); assert(kernel);
      dll = call(e.guest_read32(iat('LoadLibraryA')), [text('user32.dll')]); assert(dll);
      gdi = call(e.guest_read32(iat('LoadLibraryA')), [text('gdi32.dll')]); assert(gdi);
      const instance = call(e.guest_read32(iat('GetModuleHandleA')), [0]); assert.equal(instance, 0x400000);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const sharedAlloc = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      const linear = alloc(112), shared = sharedAlloc(112), decoy = sharedAlloc(73);
      assert(linear < 0x80000000); assert.notEqual(shared, decoy);
      const decoyBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
      put(decoy, decoyBytes);
      // Opaque procedure is an owned, separately executed referent, not a random token.
      const procBytes = Buffer.from('b878563412c21000', 'hex'), proc = alloc(procBytes.length);
      put(proc, procBytes); assert.deepEqual(read(proc, 8), procBytes);
      assert.equal(call(proc, [0, 0, 0, 0]), 0x12345678, 'authored stdcall wndproc referent executes');
      const ownedInputs = [[proc, procBytes]];
      function createIcon(size) {
        const andBits = alloc(size * size / 8), xorBits = alloc(size * size * 4);
        const mask = Buffer.alloc(size * size / 8), pixels = Buffer.alloc(size * size * 4, size);
        put(andBits, mask); put(xorBits, pixels);
        ownedInputs.push([andBits, mask], [xorBits, pixels]);
        const icon = api('CreateIcon', instance, size, size, 1, 32, andBits, xorBits);
        assert(icon, 'CreateIcon creates an owned valid ' + size + 'x' + size + ' icon');
        icons.push(icon); return icon;
      }
      const largeIcon = createIcon(32), smallIcon = createIcon(16);
      assert.notEqual(largeIcon, smallIcon, 'separate CreateIcon calls have distinct identities');
      // Establish identity independently of class registration/query: each live
      // icon owns bitmap copies with the dimensions authored above.
      function inspectIcon(icon, size) {
        const info = alloc(52), expected = Buffer.alloc(52, 0x7b);
        put(info, expected);
        assert.equal(api('GetIconInfo', icon, info + 16), 1);
        const out = read(info + 16, 20);
        const mask = out.readUInt32LE(12), color = out.readUInt32LE(16);
        for (const h of [mask, color]) if (h) bitmaps.add(h);
        assert.equal(out.readUInt32LE(0), 1, 'ICONINFO fIcon');
        assert.equal(out.readUInt32LE(4), size / 2, 'icon center x');
        assert.equal(out.readUInt32LE(8), size / 2, 'icon center y');
        out.copy(expected, 16); assert.deepEqual(read(info, 52), expected, 'ICONINFO guards');
        assert(mask && color); assert.notEqual(mask, color);
        for (const h of [mask, color]) {
          const object = alloc(56), guarded = Buffer.alloc(56, 0x61); put(object, guarded);
          assert.equal(api('GetObjectA', h, 24, object + 16), 24);
          const bitmap = read(object + 16, 24);
          assert.equal(bitmap.readInt32LE(4), size, 'independent bitmap width');
          assert.equal(bitmap.readInt32LE(8), size, 'independent bitmap height');
          bitmap.copy(guarded, 16); assert.deepEqual(read(object, 56), guarded, 'BITMAP guards');
          assert.equal(api('DeleteObject', h), 1); bitmaps.delete(h);
          assert.equal(api('GetObjectA', h, 24, object + 16), 0, 'owned bitmap copy invalid after cleanup');
          assert.deepEqual(read(object, 56), guarded, 'invalid object leaves output unchanged');
        }
      }
      inspectIcon(largeIcon, 32); inspectIcon(smallIcon, 16);
      function query(suffix, key, record, target, label, offset = 32) {
        const inactive = target === linear ? shared : linear;
        const expected = Buffer.from(Array.from({ length: 112 }, (_, i) => 1 + ((i * 17 + queries * 29) % 255)));
        expected.writeUInt32LE(48, offset);
        put(target, expected); const inactiveBefore = read(inactive, 112);
        const result = api('GetClassInfoEx' + suffix, instance, key, target + offset);
        assert.equal(result, 1, suffix + '/' + label + ' BOOL');
        {
          const out = read(target + offset, 48);
          // Validate referents BEFORE comparing any dynamic pointer field.
          const outProc = out.readUInt32LE(8), outName = out.readUInt32LE(40);
          assert.equal(outProc, proc, 'procedure points to independently executed owned code');
          assert.deepEqual(read(outProc, 8), procBytes);
          assert(outName >= 0x10000, 'class pointer names private registered storage');
          assert.notEqual(outName, record.name, 'class name is independent of caller storage');
          assert.deepEqual(read(outName, record.nameBytes.length), record.nameBytes, 'literal registration encoding and NUL');
          assert.equal(out.readUInt32LE(0), 48, 'WNDCLASSEX cbSize at +0');
          assert.equal(out.readUInt32LE(24), largeIcon, 'created large icon identity at +24');
          assert.equal(out.readUInt32LE(44), smallIcon, 'distinct created small icon identity at +44');
          const literal = Buffer.from(record.literal);
          literal.writeUInt32LE(outName, 40); // referent independently validated above
          assert.deepEqual(out, literal, 'literal 48-byte WNDCLASSEX, validated referents and supplied handles');
          literal.copy(expected, offset);
          const identity = record.identity;
          if (identity) assert.deepEqual(out, identity, 'A/W and linear/shared identity');
          else record.identity = out;
        }
        assert.deepEqual(read(target, 112), expected, 'all output bytes and both 32-byte guards');
        assert.deepEqual(read(inactive, 112), inactiveBefore, 'inactive output allocation unchanged');
        assert.deepEqual(read(decoy, 73), decoyBytes, 'unrelated shared allocation unchanged');
        for (const [p, b] of ownedInputs) assert.deepEqual(read(p, b.length), b, 'owned input/referent unchanged');
        queries++; console.log(JSON.stringify({ suffix, label, offset, fullAllocationGuards: true }));
      }
      for (const registration of ['A', 'W']) for (const storage of ['linear', 'shared']) {
        const spelling = 'DistinctEx_' + registration + '_' + storage;
        const names = { A: text(spelling), W: text(spelling, true) };
        const name = names[registration], nameBytes = Buffer.from(spelling + '\0', registration === 'W' ? 'utf16le' : 'latin1');
        ownedInputs.push([names.A, Buffer.from(spelling + '\0', 'latin1')], [names.W, Buffer.from(spelling + '\0', 'utf16le')]);
        // cbSize=48, style=0x23, cbClsExtra=24, cbWndExtra=48,
        // instance=authored PE, distinct icons from ordinary CreateIcon calls;
        // remaining cursor/brush values are opaque metadata; no painting claim.
        const literal = Buffer.from('3000000023000000000000001800000030000000000040004433221188776655ccbbaa99470000000000000044332211', 'hex');
        assert.equal(literal.length, 48);
        literal.writeUInt32LE(proc, 8); literal.writeUInt32LE(name, 40);
        literal.writeUInt32LE(largeIcon, 24); literal.writeUInt32LE(smallIcon, 44);
        const wcBase = storage === 'shared' ? sharedAlloc(112) : alloc(112), wc = wcBase + 32;
        const registrationBytes = Buffer.alloc(112, 0x93); literal.copy(registrationBytes, 32);
        put(wcBase, registrationBytes); ownedInputs.push([wcBase, registrationBytes]);
        const record = { name, nameBytes, literal, registration };
        const atom = api('RegisterClassEx' + registration, wc);
        assert(atom >= 0xc000 && atom <= 0xffff, 'public ordinary class registration');
        registrations.push(record);
        for (const suffix of ['A', 'W']) {
          query(suffix, names[suffix], record, linear, suffix + '/linear');
          query(suffix, names[suffix], record, shared, suffix + '/shared');
        }
        assert.equal(api('UnregisterClass' + registration, name, instance), 1);
        registrations.pop();
        assert.equal(api('GetClassInfoEx' + registration, instance, name, linear + 32), 0, 'unregistered class is absent');
      }
      assert.equal(queries, 16);
      inspectIcon(largeIcon, 32); inspectIcon(smallIcon, 16);
    } finally {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const record of registrations.reverse()) clean(() =>
        assert.equal(api('UnregisterClass' + record.registration, record.name, 0x400000), 1));
      for (const h of bitmaps) clean(() => assert.equal(api('DeleteObject', h), 1));
      for (const icon of icons.reverse()) clean(() => {
        assert.equal(api('DestroyIcon', icon), 1);
        assert.equal(api('DestroyIcon', icon), 0, 'private icon invalid after cleanup');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (gdi) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [gdi]), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      console.log('cleanup PASS classes/shared allocations/heap/DLL/guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true,
      nonvolatiles: true, validatedReferents: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
