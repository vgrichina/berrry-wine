#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const { readPE } = require('../lib/pe');
const { carrier } = require('./helpers/tls-lifetime-carriers-5564.cjs');
const { loadDlls } = require('../lib/dll-loader');
const { bootRenderHarness } = require('./render-helper');
const { parseNativeTls, fixture } = require('./test-tls-native-fixture');

(async () => {
  const reference = parseNativeTls(fs.readFileSync(fixture, 'utf8'));
  const main = await bootRenderHarness({ fonts: 'none' });
  const peer = await bootRenderHarness({ fonts: 'none', memory: main.memory });
  const a = main.exports, b = peer.exports;
  a.init_thread(1, 0x400000, 0, 0, 0, 0, 0, 0);
  b.init_thread(2, 0x400000, 0, 0, 0, 0, 0, 0);
  const observed = new Map();
  let compared = 0;
  const call = (e, name, args = []) => {
    e.test_call_SetLastError(4660);
    e.set_esp(0x07408000);
    const result = e[`test_call_${name}`](...args) >>> 0;
    assert.strictEqual(e.get_esp() >>> 0, 0x07408000, `${name}: test wrapper restores ESP`);
    return { result, error: e.test_call_GetLastError() >>> 0 };
  };
  const row = (label, e, name, ...args) => {
    const actual = call(e, name, args);
    assert.deepStrictEqual(actual, reference.rows.get(label), label);
    observed.set(label, actual); compared++;
    return actual.result;
  };
  for (const expected of reference.allocations) {
    assert.deepStrictEqual(call(a, 'TlsAlloc'), expected, `allocation ${expected.result}`);
    compared++;
  }
  row('exhausted', a, 'TlsAlloc');
  const index = reference.rows.get('chosen').result;
  row('initial-main', a, 'TlsGetValue', index);
  row('set-main-status', a, 'TlsSetValue', index, 0x11223344);
  assert.strictEqual(call(b, 'TlsSetValue', [index, 0x55667788]).result, 1);
  row('set-main', a, 'TlsGetValue', index);
  row('set-worker', b, 'TlsGetValue', index);
  const mainVector = a.get_tls_slots() >>> 0, peerVector = b.get_tls_slots() >>> 0;
  assert.notStrictEqual(mainVector, peerVector);
  row('free', a, 'TlsFree', index);
  assert.strictEqual(a.guest_read32(mainVector + index * 4), 0, 'raw main TLS vector cleared');
  assert.strictEqual(b.guest_read32(peerVector + index * 4), 0, 'raw worker TLS vector cleared');
  // Spawn snapshots carry a high-water mark, not ownership of freed holes.
  b.set_tls_next_index(80);
  a.set_tls_next_index(20);
  row('freed-main', a, 'TlsGetValue', index);
  row('freed-worker', b, 'TlsGetValue', index);
  row('free-again', a, 'TlsFree', index);
  row('reuse-main', a, 'TlsAlloc');
  row('reused-main', a, 'TlsGetValue', index);
  row('reused-worker', b, 'TlsGetValue', index);
  assert.strictEqual(call(a, 'TlsSetValue', [index, 0x99aabbcc]).result, 1);
  row('free-for-worker', a, 'TlsFree', index);
  row('reuse-by-worker', b, 'TlsAlloc');
  row('worker-reused-main', a, 'TlsGetValue', index);
  row('worker-reused-worker', b, 'TlsGetValue', index);
  row('set-index-64', a, 'TlsSetValue', 64, 0xabcdef01);
  row('get-index-64', a, 'TlsGetValue', 64);
  row('set-index-79', a, 'TlsSetValue', 79, 0x12345678);
  row('get-index-79', a, 'TlsGetValue', 79);
  row('set-index-80', a, 'TlsSetValue', 80, 0x12345678);
  row('get-index-80', a, 'TlsGetValue', 80);
  row('get-index-81', a, 'TlsGetValue', 81);
  row('invalid-get-max', a, 'TlsGetValue', 0xffffffff);
  row('free-index-64', a, 'TlsFree', 64);
  row('freed-index-64', a, 'TlsGetValue', 64);
  row('free-index-80', a, 'TlsFree', 80);
  row('invalid-free-max', a, 'TlsFree', 0xffffffff);
  assert.strictEqual(observed.size, reference.rows.size - 3, 'all API observations replayed (not version/capacity/chosen metadata)');

  // A later-created thread must join clearing too, without changing allocated
  // indices or inheriting values from either existing thread.
  const late = (await bootRenderHarness({ fonts: 'none', memory: main.memory })).exports;
  late.init_thread(3, 0x400000, 0, 0, 0, 0, 0, 0);
  assert.strictEqual(call(late, 'TlsGetValue', [79]).result, 0);
  assert.strictEqual(call(late, 'TlsSetValue', [79, 0x12345678]).result, 1);
  assert.strictEqual(call(b, 'TlsFree', [79]).result, 1);
  assert.strictEqual(late.guest_read32((late.get_tls_slots() >>> 0) + 79 * 4), 0);
  assert.strictEqual(call(a, 'TlsGetValue', [79]).result, 0);

  // AUTHORED EXE carrier (not a Windows binary or native oracle): preserve
  // the loader contract
  // that FS:[0x2c][assigned index] points at template bytes plus zero fill.
  const loader = await bootRenderHarness({ fonts: 'none' });
  const e = loader.exports;
  const image = carrier();
  const pe = readPE(image);
  // Poison future allocations, so omitted zero-fill cannot pass merely
  // because this is fresh WebAssembly memory. The authored image is 0x2000.
  const poisonStart = e.get_guest_base() + 0x2000;
  new Uint8Array(loader.memory.buffer).fill(0xa5, poisonStart, poisonStart + 0x10000);
  new Uint8Array(loader.memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  // Literal independent layout/slot expectations: do not ask a production TLS
  // helper or the generator for the expected index, template or zero-fill.
  const staticIndex = e.guest_read32(0x00401048) >>> 0;
  assert.strictEqual(staticIndex, 0, 'EXE AddressOfIndex receives the first reservation');
  const staticVector = e.guest_read32((e.get_fs_base() >>> 0) + 0x2c) >>> 0;
  assert.strictEqual(staticVector, e.get_tls_slots() >>> 0);
  const template = e.guest_read32(staticVector + staticIndex * 4) >>> 0;
  assert(template);
  assert.strictEqual(e.guest_read32(template) >>> 0, 0x12345678);
  assert.strictEqual(e.guest_read32(template + 4), 0);
  assert.strictEqual(e.guest_read32(template + 8), 0);
  const dynamic = call(e, 'TlsAlloc').result;
  assert.strictEqual(dynamic, 1);
  assert.notStrictEqual(dynamic, staticIndex, 'dynamic allocation cannot take the static PE reservation');
  assert.strictEqual(call(e, 'TlsFree', [dynamic]).result, 1);
  assert.strictEqual(call(e, 'TlsAlloc').result, dynamic);
  assert.strictEqual(e.guest_read32(staticVector + staticIndex * 4) >>> 0, template);
  // A DLL's static TLS gets its own slot too. The loader used to record only
  // that a .tls directory existed, so AddressOfIndex stayed 0 and the DLL read
  // slot 0 -- another module's TlsAlloc data -- as its block (Serious Sam's
  // Engine.dll found MSVCRT's per-thread data where its stream list belongs).
  const dllImage = carrier(true);
  const unused = e.guest_to_wasm(e.get_heap_end()) >>> 0;
  new Uint8Array(loader.memory.buffer).fill(0xa5, unused, unused + 0x10000);
  const [dll] = loadDlls(e, loader.memory.buffer, image,
    [{ name: 'AUTHORED-TLS-5564.dll', bytes: dllImage }]);
  assert(dll, 'DLL loads');
  const base = dll.loadAddr;
  assert.strictEqual(dll.dllMain, base + 0x1060, 'public loader runs authored stdcall DllMain');
  assert.strictEqual(e.guest_read32(base + 0x1020) >>> 0, base + 0x1038, 'DLL TLS template VA relocated');
  assert.strictEqual(e.guest_read32(base + 0x1028) >>> 0, base + 0x1048, 'DLL TLS index VA relocated');
  const dllIndex = e.guest_read32(base + 0x1048) >>> 0;
  assert.strictEqual(dllIndex, 2, 'DLL reservation follows EXE and live dynamic slot');
  assert.notStrictEqual(dllIndex, staticIndex, 'the DLL gets its own static TLS slot, not the EXE\'s');
  const dllBlock = e.guest_read32(staticVector + dllIndex * 4) >>> 0;
  assert(dllBlock, 'FS:[0x2c][DLL index] points at the DLL\'s TLS block');
  assert.strictEqual(e.guest_read32(dllBlock) >>> 0, 0xCAFEBABE, 'DLL template copied');
  assert.strictEqual(e.guest_read32(dllBlock + 4), 0, 'DLL zero fill');
  assert.strictEqual(e.guest_read32(dllBlock + 8), 0, 'DLL zero fill');
  assert.strictEqual(e.guest_read32(staticVector + staticIndex * 4) >>> 0, template, 'EXE block untouched');
  for (const address of [pe.imageBase + 0x1044, base + 0x1044]) {
    assert.strictEqual(e.guest_read32(address) >>> 0, 0x0badf00d, 'index leading guard');
    assert.strictEqual(e.guest_read32(address + 8) >>> 0, 0xdecafbad, 'index trailing guard');
  }
  assert.strictEqual(call(e, 'TlsAlloc').result, 3, 'dynamic allocation skips both static reservations');
  assert.strictEqual(call(e, 'TlsFree', [3]).result, 1);
  assert.strictEqual(call(e, 'TlsAlloc').result, 3, 'dynamic index reuse after DLL load');
  assert.strictEqual(e.guest_read32(staticVector + staticIndex * 4) >>> 0, template);
  assert.strictEqual(e.guest_read32(staticVector + dllIndex * 4) >>> 0, dllBlock);
  console.log(`PASS ${compared} native TLS API observations, raw cross-thread clearing, stale spawn metadata and late-thread registration`);
  console.log('PASS AUTHORED EXE/DLL static PE TLS template, zero fill and reservation survive dynamic index reuse');
})().catch(error => { console.error(error.stack || error); process.exit(1); });
