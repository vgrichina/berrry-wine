#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { exportStore } = require('../lib/storage');

// Win98 emulator API compatibility: one authored key, two children and two short values.
// Four literal count/name-length outputs only; all optional outputs NULL.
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
  let calls = 0, kernel, advapi, heap = 0;
  function call(entry, args) {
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
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'DLL unload serviced');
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
      entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [name.startsWith('Reg') ? advapi : kernel, str(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const subkeyText = 'Software\\WineAssemblyInfoShared_' + process.pid + '_' + Date.now();
  const subkey = str(subkeyText), keyCell = alloc(4), disposition = alloc(4);
  const children = ['Oak', 'Juniper'], valueNames = ['Map', 'PlayerName'];
  const childNames = children.map(s => str(s)), names = valueNames.map(s => str(s));
  const data = [str('Bay'), str('Ada')];
  const storeBefore = exportStore(), ioBefore = new Map(hostCtx.vfs._threadIo);
  const immutable = [[subkey, Buffer.from(subkeyText + '\0')],
    ...childNames.map((p, i) => [p, Buffer.from(children[i] + '\0')]),
    ...names.map((p, i) => [p, Buffer.from(valueNames[i] + '\0')]),
    ...data.map((p, i) => [p, Buffer.from(['Bay', 'Ada'][i] + '\0')])];
  const rows = [], openKeys = [], madeChildren = [], madeValues = [];
  let key = 0, created = false, dllLoaded = false;
  try {
    kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
    advapi = call(e.guest_read32(iat('LoadLibraryA')) >>> 0, [str('advapi32.dll')]); assert(advapi); dllLoaded = true;
    // Resolve both exports before authoring any registry state.
    for (const suffix of ['A', 'W']) {
      const name = 'RegQueryInfoKey' + suffix;
      entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [advapi, str(name)]);
      assert(entries[name], name + ' public export prerequisite');
    }
    assert.equal(api('RegCreateKeyExA', 0x80000001, subkey, 0, 0, 0, 0x2001f, 0, keyCell, disposition), 0);
    key = e.guest_read32(keyCell) >>> 0; assert(key); openKeys.push(key); created = true;
    assert.equal(e.guest_read32(disposition), 1, 'unique authored key');
    for (let i = 0; i < childNames.length; i++) {
      assert.equal(api('RegCreateKeyExA', key, childNames[i], 0, 0, 0, 0x2001f, 0, keyCell, disposition), 0);
      const child = e.guest_read32(keyCell) >>> 0; assert(child); openKeys.push(child); madeChildren.push(i);
      assert.equal(e.guest_read32(disposition), 1);
    }
    for (let i = 0; i < names.length; i++) {
      assert.equal(api('RegSetValueExA', key, names[i], 0, 1, data[i], 4), 0); madeValues.push(i);
    }
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const linear = alloc(80), shared = api('HeapAlloc', heap, 8, 80); assert(shared); sharedAllocations.push(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED');
    assert.equal(api('HeapSize', heap, 0, shared), 80);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const decoy = alloc(73), decoyBytes = Buffer.alloc(73, 0x93); put(decoy, decoyBytes);
    const suffixes = process.env.REGISTRY_INFO_SUFFIX ? [process.env.REGISTRY_INFO_SUFFIX] : ['A', 'W'];
    assert(suffixes.every(s => s === 'A' || s === 'W'));
    for (const [kind, cells, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      for (const suffix of suffixes) {
        const label = suffix + '/' + kind;
        const before = Buffer.alloc(80, 0x5b), inactiveBytes = Buffer.alloc(80, 0xc7);
        put(cells, before); put(inactive, inactiveBytes);
        const expected = Buffer.from(before);
        // Independent authored facts: two children, longest Juniper=7;
        // two values, longest PlayerName=10. Excludes terminating NUL.
        for (const [offset, literal] of [[16, 2], [32, 7], [48, 2], [64, 10]]) expected.writeUInt32LE(literal, offset);
        assert.equal(api('RegQueryInfoKey' + suffix, key, 0, 0, 0,
          cells + 16, cells + 32, 0, cells + 48, cells + 64, 0, 0, 0), 0, label + ' ERROR_SUCCESS');
        assert.deepEqual(bytes(cells, 80), expected, label + ' four exact DWORDs and full allocation guards');
        assert.deepEqual(bytes(inactive, 80), inactiveBytes, label + ' inactive allocation unchanged');
        assert.deepEqual(bytes(decoy, 73), decoyBytes, label + ' decoy unchanged');
        for (const [p, b] of immutable) assert.deepEqual(bytes(p, b.length), b, 'authored input unchanged');
        rows.push({ label, subkeys: 2, maxSubkeyName: 7, values: 2, maxValueName: 10 });
        console.log('PASS', label);
      }
    }
  } catch (error) {
    console.error('query scope failure:', error.stack || error); throw error;
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(String(error.stack || error)); } };
    for (const i of madeValues.reverse()) clean(() => assert.equal(api('RegDeleteValueA', key, names[i]), 0));
    for (const h of openKeys.reverse()) clean(() => assert.equal(api('RegCloseKey', h), 0));
    for (const i of madeChildren.reverse()) clean(() => {
      const path = str(subkeyText + '\\' + children[i]);
      assert.equal(api('RegDeleteKeyA', 0x80000001, path), 0);
    });
    if (created) clean(() => assert.equal(api('RegDeleteKeyA', 0x80000001, subkey), 0));
    clean(() => assert.deepEqual(exportStore(), storeBefore, 'authored keys and values removed; store restored'));
    for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dllLoaded) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')) >>> 0, [advapi]), 1));
    clean(() => {
      for (const [id] of hostCtx.vfs._threadIo) if (!ioBefore.has(id)) hostCtx.vfs.releaseIoState(id);
      assert.deepEqual(new Map(hostCtx.vfs._threadIo), ioBefore);
    });
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    clean(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    if (hostCtx.stopAudio) clean(() => hostCtx.stopAudio());
    console.log(JSON.stringify({ cleanup: errors.length === 0, errors, calls, rows,
      registryRestored: errors.length === 0, heapDLLGuestResourcesClosed: errors.length === 0 }));
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
  }
  console.log(JSON.stringify({ passed: true, calls, rows, guards: true, stdcall: true,
    nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
