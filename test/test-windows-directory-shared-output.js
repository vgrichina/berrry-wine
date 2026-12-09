#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest resource-path compatibility: no game or host filesystem access.
// Actual compiled x86 CALLs resolve public Kernel32 exports; no API overrides.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], sharedAllocations = [], entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = (s, enc = 'latin1') => {
    const b = Buffer.from(s + '\0', enc), p = alloc(b.length); put(p, b); return p;
  };
  const stackBase = alloc(4096), stack = stackBase + 2048;
  let calls = 0, kernel, heap = 0;
  function call(entry, args, unloading = false) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body);
    const expected = Buffer.alloc(4096, 0x6d);
    put(stackBase, expected);
    expected.writeUInt32LE(0, 2048);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 2048 - args.length * 4 - 4);
    e.guest_write32(stack, 0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 32 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert(unloading, 'directory and heap calls are synchronous');
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes all API arguments');
    assert.deepEqual(bytes(stackBase, 4096), expected, 'entire stack, arguments and exact CALL return address');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [kernel, str(name)]);
      assert(entries[name], name);
      if (name.startsWith('GetWindowsDirectory')) {
        const read32 = p => e.guest_read32(p) >>> 0;
        const nt = kernel + read32(kernel + 0x3c);
        assert.equal(read32(nt), 0x4550, 'public PE signature');
        const dir = kernel + read32(nt + 120), count = read32(dir + 24);
        assert(count > 0 && count < 4096);
        let publicEntry = 0;
        for (let i = 0; i < count; i++) {
          const p = kernel + read32(kernel + read32(dir + 32) + i * 4);
          let exportedName = '';
          for (let j = 0; j < 128; j++) {
            const ch = e.guest_read8(p + j); if (!ch) break;
            exportedName += String.fromCharCode(ch);
          }
          if (exportedName === name) {
            const ordinal = kernel + read32(dir + 36) + i * 2;
            const index = e.guest_read8(ordinal) | (e.guest_read8(ordinal + 1) << 8);
            publicEntry = kernel + read32(kernel + read32(dir + 28) + index * 4);
            break;
          }
        }
        assert.equal(entries[name], publicEntry, name + ' actual named PE export');
        const row = require('../src/api_table.json').find(row => row.name === name);
        assert.equal(row.nargs, 2); assert.equal(row.convention, 'stdcall');
        const thunk = e.guest_read8(publicEntry) === 0xe9
          ? (publicEntry + 5 + (read32(publicEntry + 1) | 0)) >>> 0 : publicEntry;
        assert.equal(read32(thunk + 4), row.id, name + ' public thunk ID');
      }
    }
    return call(entries[name], args);
  }
  const rows = [];
  try {
    kernel = call(e.guest_read32(iat('LoadLibraryA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
    assert.equal(e.guest_read32(kernel) & 0xffff, 0x5a4d, 'actual public KERNEL32 PE');
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const outputs = [['linear', alloc(128)], ['shared', shared(128)]];
    const decoy = shared(80), decoyBytes = Buffer.alloc(80, 0x5b);
    put(decoy, decoyBytes);
    assert(outputs[0][1] < 0x80000000, 'independent process-linear control');
    // Literal configured Win98 Windows directory, including A/W NUL.
    // Microsoft documents TCHAR capacities, success excluding NUL, and the
    // short-buffer required count including NUL. Short-buffer contents are
    // unspecified there; no-write below additionally pins existing emulator policy.
    // https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getwindowsdirectoryw
    const literals = {
      A: Buffer.from('433a5c57494e444f575300', 'hex'),
      W: Buffer.from('43003a005c00570049004e0044004f00570053000000', 'hex'),
    };
    for (const [suffix, literal] of Object.entries(literals)) {
      // Exact 11 TCHARs, larger 32 TCHARs, every short count including the
      // tempting 10-character capacity that omits room for the terminator.
      for (const cap of [11, 32, ...Array.from({ length: 11 }, (_, i) => i)]) {
        for (const [label, p] of outputs) {
          const snapshots = outputs.map(([kind, base]) => {
            const b = Buffer.from(Array.from({ length: 128 },
              (_, i) => (i * 17 + (kind === 'linear' ? 0x53 : 0xa7)) & 255));
            put(base, b); return b;
          });
          const expected = Buffer.from(snapshots[label === 'linear' ? 0 : 1]);
          if (cap >= 11) literal.copy(expected, 32);
          const value = api('GetWindowsDirectory' + suffix, p + 32, cap);
          assert.equal(value, cap >= 11 ? 10 : 11, suffix + '/' + label + '/' + cap + ' TCHAR count');
          assert.deepEqual(bytes(p, 128), expected, 'literal path/NUL and complete allocation guards');
          const otherIndex = label === 'linear' ? 1 : 0;
          assert.deepEqual(bytes(outputs[otherIndex][1], 128), snapshots[otherIndex], 'other destination untouched');
          assert.deepEqual(bytes(decoy, 80), decoyBytes, 'unrelated shared allocation untouched');
          rows.push({ suffix, label, cap, value });
        }
      }
    }
  } finally {
    const failures = [];
    const close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    for (const p of sharedAllocations.reverse()) {
      close(() => assert.equal(api('HeapValidate', heap, 0, p), 1));
      close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    }
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (kernel) close(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')) >>> 0, [kernel], true), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => hostCtx.stopAudio?.());
    if (failures.length) { failures.forEach(error => console.error(error.stack || error));
      throw new AggregateError(failures, 'resource cleanup failed'); }
    console.log(JSON.stringify({ resourcesClosed: true, calls,
      sharedAllocationsFreed: sharedAllocations.length, heapDestroyed: !!heap,
      dllReferenceReleased: !!kernel, guestAllocationsFreed: allocations.length }));
  }
  console.log(JSON.stringify({ passed: true, calls, queries: rows.length, rows,
    guards: true, stdcall: true, nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

