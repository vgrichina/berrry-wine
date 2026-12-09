#!/usr/bin/env node
'use strict';
// Emulator game window-class compatibility; authored x86 calls public exports.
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
  const allocations = [], sharedAllocations = [], registrations = [], entries = {};
  let dll = 0, kernel = 0, heap = 0, calls = 0, queries = 0;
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
          [/^Heap/.test(name) ? kernel : dll, text(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')), [text('kernel32.dll')]); assert(kernel);
      dll = call(e.guest_read32(iat('LoadLibraryA')), [text('user32.dll')]); assert(dll);
      const instance = call(e.guest_read32(iat('GetModuleHandleA')), [0]); assert.equal(instance, 0x400000);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const sharedAlloc = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      const linear = alloc(104), shared = sharedAlloc(104), decoy = sharedAlloc(73);
      assert(linear < 0x80000000); assert.notEqual(shared, decoy);
      const decoyBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
      put(decoy, decoyBytes);
      // Opaque procedure is an owned, separately executed referent, not a random token.
      const procBytes = Buffer.from('b878563412c21000', 'hex'), proc = alloc(procBytes.length);
      put(proc, procBytes); assert.deepEqual(read(proc, 8), procBytes);
      assert.equal(call(proc, [0, 0, 0, 0]), 0x12345678, 'authored stdcall wndproc referent executes');
      const missing = { A: text('AbsentSharedInfo_47'), W: text('AbsentSharedInfo_47', true) };
      const literalNames = {
        A: Buffer.from('536861726564496e666f5f34374100', 'hex'),
        W: Buffer.from('53006800610072006500640049006e0066006f005f003400370057000000', 'hex'),
      };
      const ownedInputs = [[proc, procBytes]];
      function query(suffix, key, record, target, label, valid = true, offset = 32) {
        const inactive = target === linear ? shared : linear;
        const expected = Buffer.from(Array.from({ length: 104 }, (_, i) => 1 + ((i * 17 + queries * 29) % 255)));
        put(target, expected); const inactiveBefore = read(inactive, 104);
        const result = api('GetClassInfo' + suffix, instance, key, target + offset);
        assert.equal(result, valid ? 1 : 0, suffix + '/' + label + ' BOOL');
        if (valid) {
          const out = read(target + offset, 40);
          // Validate referents BEFORE comparing any dynamic pointer field.
          const outProc = out.readUInt32LE(4), outName = out.readUInt32LE(36);
          assert.equal(outProc, proc, 'procedure points to independently executed owned code');
          assert.deepEqual(read(outProc, 8), procBytes);
          assert.equal(outName, record.name, 'class pointer names the supplied, owned registration string');
          assert.deepEqual(read(outName, record.nameBytes.length), record.nameBytes, 'literal registration encoding and NUL');
          assert.deepEqual(out, record.literal, 'literal 40-byte WNDCLASS, validated pointers and supplied handles');
          record.literal.copy(expected, offset);
          const identity = record.identity;
          if (identity) assert.deepEqual(out, identity, 'A/W, atom/name and linear/shared identity');
          else record.identity = out;
        }
        assert.deepEqual(read(target, 104), expected, 'all output bytes and both 32-byte guards');
        assert.deepEqual(read(inactive, 104), inactiveBefore, 'inactive output allocation unchanged');
        assert.deepEqual(read(decoy, 73), decoyBytes, 'unrelated shared allocation unchanged');
        for (const [p, b] of ownedInputs) assert.deepEqual(read(p, b.length), b, 'owned input/referent unchanged');
        queries++; console.log(JSON.stringify({ suffix, label, valid, offset, fullAllocationGuards: true }));
      }
      for (const registration of ['A', 'W']) {
        const spelling = 'SharedInfo_47' + registration;
        const names = { A: text(spelling), W: text(spelling, true) };
        const name = names[registration], nameBytes = literalNames[registration];
        assert.deepEqual(read(name, nameBytes.length), nameBytes, 'independent literal name bytes');
        ownedInputs.push([names.A, Buffer.from(spelling + '\0', 'latin1')],
          [names.W, Buffer.from(spelling + '\0', 'utf16le')]);
        // Independent 32-bit WNDCLASS layout: style 0x23, cbClsExtra 24,
        // cbWndExtra 48; supplied icon/cursor/brush tokens and menu resource 71.
        // Tokens are round-tripped metadata; no resource validity is asserted.
        const literal = Buffer.from('23000000000000001800000030000000000040004433221188776655ccbbaa994700000000000000', 'hex');
        literal.writeUInt32LE(proc, 4); literal.writeUInt32LE(name, 36);
        const wc = alloc(40); put(wc, literal); ownedInputs.push([wc, literal]);
        const record = { name, nameBytes, literal, registration };
        const atom = api('RegisterClass' + registration, wc);
        assert(atom >= 0xc000 && atom <= 0xffff, 'registration supplies a class atom');
        registrations.push(record);
        for (let repeat = 0; repeat < 2; repeat++) for (const suffix of ['A', 'W']) {
          for (const [kind, key] of [['name', names[suffix]], ['atom', atom]]) {
            for (const [label, target] of [['linear', linear], ['shared', shared]]) {
              query(suffix, key, record, target, registration + '/' + kind + '/' + label + '/' + repeat);
            }
          }
        }
        for (const suffix of ['A', 'W']) for (const [label, target] of [['linear', linear], ['shared', shared]]) {
          query(suffix, missing[suffix], record, target, registration + '/missing/' + label, false);
        }
        assert.equal(api('UnregisterClass' + registration, name, instance), 1);
        registrations.pop();
        for (const suffix of ['A', 'W']) for (const [label, target] of [['linear', linear], ['shared', shared]]) {
          query(suffix, atom, record, target, registration + '/retired-atom/' + label, false);
        }
      }
      assert.equal(queries, 48);
    } finally {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const record of registrations.reverse()) clean(() =>
        assert.equal(api('UnregisterClass' + record.registration, record.name, 0x400000), 1));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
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
