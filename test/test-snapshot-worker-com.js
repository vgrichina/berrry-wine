#!/usr/bin/env node
'use strict';
// test-snapshot-worker-com.js -- S8: a real guest-thread Worker whose COM
// runtime was initialized by guest code saves it, and a fresh Worker adopts it.
//
//   tl;dr
//   A real guest-worker.js (slot 3) runs one guest slice: x86 calls
//   VariantClear on a VT_UNKNOWN variant whose x86 object counts Release.
//   That is the bridged path: VariantClear parks (yield 23), the Worker's
//   COM runtime initializes (the twelve bridge words, guest-allocated) and
//   runs Release on the guest stack, and the slice ends at `jmp $`.
//   - the Worker's SNAP is not refused and carries js.com.api (12 words);
//   - a fresh Worker in the slot adopts it (through JSON, as WRKR stores it):
//     no refusal, and its own SNAP shows the same bridge words, so adopt
//     rebuilt the runtime from them;
//   - the adopted runtime serves the next guest VariantClear: Release runs
//     on the NEW Worker and the result is S_OK;
//   - adopt allocated nothing: a probe allocation on the adopter lands where
//     one on the saving Worker landed after its save.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { compileSrcWasm } = require('./compile-src');
const { WorkerLink } = require('../lib/guest-thread-host');
const RPC = require('../lib/guest-rpc');
const { createHostImports } = require('../lib/host-imports');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const apiTable = require('../src/api_table.json');

const bytes = prepareModuleBytes(compileSrcWasm(null));
// The COM owner pins the module it runs (guest-worker reads the env).
process.env.WINE_COM_MODULE_SHA256 = crypto.createHash('sha256').update(bytes).digest('hex');
const moduleUnderTest = new WebAssembly.Module(bytes);
const u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
const slot = 3;
const variantClearId = apiTable.find(r => r.name === 'VariantClear').id;

(async () => {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const backend = { audioRpcSlot: null, threadLinks: new Map() };
  const ctx = { getMemory: () => memory.buffer, audioClockMs: () => 100, guestNowMs: () => 100,
    exports: new Proxy({}, { get: () => { throw Error('foreign page VM accessed'); } }) };
  const host = createHostImports(ctx).host;
  const broker = RPC.createMainBroker(memory, host, sigs);
  const newLink = () => {
    const link = new WorkerLink({ slot, memory, module: moduleUnderTest, sigs, broker,
      workerUrl: path.resolve(__dirname, '../lib/guest-worker.js'),
      onRpc: () => {}, onRpcEnd: () => {} });
    backend.threadLinks.set(slot, link);
    return link;
  };
  const a = newLink();
  let b = null;
  try {
    await a.start();
    const call = (n, ...args) => (b || a).callExport(n, ...args);
    const exe = fs.readFileSync(path.join(__dirname, 'binaries/notepad.exe'));
    new Uint8Array(memory.buffer).set(exe, await call('get_staging'));
    assert(await call('load_pe', exe.length));
    const metadata = await Promise.all(['get_image_base', 'get_code_start', 'get_code_end',
      'get_thunk_base', 'get_thunk_end', 'get_num_thunks', 'get_rsrc_rva'].map(n => call(n)));
    await call('init_thread', slot, ...metadata);
    const alloc = async n => (await call('guest_alloc', n)) >>> 0;
    const write = (p, v) => call('guest_write32', p, v);
    const read = p => call('guest_read32', p).then(v => v >>> 0);
    const poke = async (p, code) => new Uint8Array(memory.buffer).set(code, await call('guest_to_wasm', p));

    // An x86 IUnknown whose Release counts itself and returns 0.
    const releases = await alloc(4), obj = await alloc(4), vtbl = await alloc(12), release = await alloc(16);
    await poke(release, [0xff, 0x05, ...u32(releases), 0x31, 0xc0, 0xc2, 4, 0]);
    for (let i = 0; i < 3; i++) await write(vtbl + 4 * i, release);
    await write(obj, vtbl);
    // VariantClear reached through a thunk, as an import call would.
    const table = (await call('com_bridge_vtable', variantClearId, 1)) >>> 0;
    const variant = await alloc(16), result = await alloc(4), code = await alloc(32);
    const stack = (await alloc(16384)) + 8192;
    const runClear = async link => {
      await write(variant, 13); await write(variant + 4, 0); await write(variant + 8, obj); await write(variant + 12, 0);
      await write(result, 0xdeadbeef);
      // push variant; call [table]; mov [result], eax; jmp $
      await poke(code, [0x68, ...u32(variant), 0xff, 0x15, ...u32(table), 0xa3, ...u32(result), 0xeb, 0xfe]);
      await link.callExport('set_esp', stack);
      await link.callExport('set_eip', code);
      for (let i = 0; i < 8 && (await read(result)) === 0xdeadbeef; i++) await link.slice(20000, {});
      return read(result);
    };

    assert.equal(await runClear(a), 0, 'VariantClear returned S_OK');
    assert.equal(await read(releases), 1, 'Release ran through the bridged path');
    const saved = await a.snapshotSave();
    assert.equal(saved.reason, null, 'an initialized, idle, in-process COM runtime is no refusal');
    const api = saved.snap.js.com && saved.snap.js.com.api;
    assert(api && Object.keys(api).length === 12, 'SNAP carries the twelve bridge words');
    for (const v of Object.values(api)) assert(v >>> 0, 'bridge word is a guest vtable');
    const snap = JSON.parse(JSON.stringify(saved.snap));
    // Where the next allocation lands in the saved heap state.
    const probeBefore = await alloc(16); await call('guest_free', probeBefore);
    await a.stop();

    b = newLink();
    await b.start();
    await b.snapshotAdopt(snap);
    const probeAfter = await alloc(16); await call('guest_free', probeAfter);
    assert.equal(probeAfter, probeBefore, 'adopt allocated nothing in the guest heap');
    const again = await b.snapshotSave();
    assert.equal(again.reason, null);
    assert.deepEqual(again.snap.js.com.api, api, 'the adopted runtime holds the saved bridge words');
    // A Worker on a PRIVATE desktop (no WINE_PROCESS_DESKTOP) holding an
    // owner saves that desktop's whole authority namespace in its SNAP, and
    // the adopter restores it into its fresh private authority: the same
    // owner, sessions and COM tables come back out.
    console.log(`worker com: owner=${!!snap.js.com.owner} namespace=${!!snap.js.com.namespace}`);
    if (snap.js.com.owner) {
      assert(snap.js.com.namespace && Array.isArray(snap.js.com.namespace.sessions), 'a private desktop saves its namespace');
      assert.deepEqual(again.snap.js.com.owner, snap.js.com.owner, 'the adopter holds the saved owner');
      const strip = ns => JSON.parse(JSON.stringify({ ...ns, sessions: ns.sessions.map(s => ({ ...s, bound: undefined })) }));
      assert.deepEqual(strip(again.snap.js.com.namespace).com, strip(snap.js.com.namespace).com,
        'the restored private authority holds the saved COM tables');
    }

    assert.equal(await runClear(b), 0, 'VariantClear on the adopting Worker returned S_OK');
    assert.equal(await read(releases), 2, 'Release ran on the adopting Worker');
    console.log('test-snapshot-worker-com: ok');
  } finally { await a.stop(); if (b) await b.stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
