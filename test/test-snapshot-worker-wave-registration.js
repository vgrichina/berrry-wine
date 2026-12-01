#!/usr/bin/env node
'use strict';
// test-snapshot-worker-wave-registration.js -- S8: a guest-thread Worker's
// live waveOut/MIDI callback registrations are snapshot data.
//
//   tl;dr
//   A real guest-worker.js (slot 3, the snapshot gexport twin) opens a MIDI
//   stream and a waveOut device with CALLBACK_FUNCTION. Its SNAP (the
//   'snapshotSave' reply) must carry both registrations instead of refusing.
//   A second, fresh Worker in the same slot adopts that SNAP (as a restore
//   does) and must (1) hold both registrations, MIDI under ITS endpoint, (2)
//   re-announce them so its main-side link knows them, and (3) actually run
//   the x86 wave callback when the link offers one. The old Worker is gone.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { compileSrcWasm } = require('./compile-src');
const { WorkerLink } = require('../lib/guest-thread-host');
const RPC = require('../lib/guest-rpc');
const { createHostImports } = require('../lib/host-imports');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;

const names = ['midiStreamOpen', 'waveOutOpen'];
const extra = names.map(n => `(export "test_${n}" (func $handle_${n}))`).join('\n') + `
 (func (export "test_wait")
   (global.set $yield_reason (i32.const 1)) (global.set $yield_flag (i32.const 1))
   (global.set $wait_handle (i32.const 123)) (global.set $wait_timeout (i32.const -1))
   (global.set $wait_stack_bytes (i32.const 12)))`;
const bytes = prepareModuleBytes(compileSrcWasm((file, source) => file === '13-exports.wat' ? source + extra : source));
const moduleUnderTest = new WebAssembly.Module(bytes);
const u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
const slot = 3;

(async () => {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  // The host's audio registrations need an owner for a callback route; the
  // offers below go straight to the link, so the owner is a plain token.
  const backend = { audioRpcSlot: null, threadLinks: new Map() };
  const ctx = { getMemory: () => memory.buffer, audioClockMs: () => 100, guestNowMs: () => 100,
    exports: new Proxy({}, { get: () => { throw Error('foreign page VM accessed'); } }),
    get waveCallbackOwner() { return { kind: 'worker', backend, slot: backend.audioRpcSlot, link: null }; },
    offerMidiCallback: () => ({ status: 'busy' }), offerWaveCallback: () => ({ status: 'busy' }), wakeWaveCallback: () => {} };
  const host = createHostImports(ctx).host;
  const broker = RPC.createMainBroker(memory, host, sigs);
  const newLink = () => {
    const link = new WorkerLink({ slot, memory, module: moduleUnderTest, sigs, broker,
      workerUrl: path.resolve(__dirname, '../lib/guest-worker.js'),
      onRpc: s => { backend.audioRpcSlot = s; }, onRpcEnd: () => { backend.audioRpcSlot = null; } });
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
    const stack = (await alloc(8192)) + 4096, out = await alloc(64), cb = await alloc(128), resume = await alloc(16);
    const ph = await alloc(4), dev = await alloc(4), hdr = await alloc(64), fmt = await alloc(32);
    const write = (p, v) => call('guest_write32', p, v);
    const read = p => call('guest_read32', p).then(v => v >>> 0);
    // The callback counts itself and returns (stdcall, 5 args).
    const code = [0xff, 0x05, ...u32(out), 0xc2, 20, 0];
    new Uint8Array(memory.buffer).set(code, await call('guest_to_wasm', cb));
    new Uint8Array(memory.buffer).set([0xeb, 0xfe], await call('guest_to_wasm', resume));
    await call('set_eip', resume);
    const api = async (link, n, ...args) => {
      await link.callExport('set_esp', stack);
      await link.callExport('test_' + n, ...Array.from({ length: 6 }, (_, i) => args[i] || 0));
      return (await link.callExport('get_eax')) >>> 0;
    };
    await write(dev, 0); await write(stack + 24, 3 << 16);
    assert.equal(await api(a, 'midiStreamOpen', ph, dev, 1, cb, 0x98765), 0);
    const midi = await read(ph);
    await write(fmt, 0x00020001); await write(fmt + 4, 22050); await write(fmt + 8, 88200); await write(fmt + 12, 0x00100004);
    await write(stack + 24, 0x30000);
    assert.equal(await api(a, 'waveOutOpen', ph, -1, fmt, cb, 0x98765), 0);
    const wave = await read(ph);
    assert(a.midiRegistrations.get(midi) && a.waveRegistrations.get(wave), 'both registrations published');

    // A callback observation (a diagnostic session with no deadline) is data
    // too: armed here, re-armed by adopt.
    const observe = (link, action) => link._ask({ t: 'callbackObservation', action, limit: 16 });
    const armed = (await observe(a, 'start')).observation;
    assert.equal(armed.closed, false);

    // Saved, not refused.
    const probe = await a.snapshotSave(true);
    assert.equal(probe.reason, null, 'a live wave/MIDI registration is no refusal');
    const saved = await a.snapshotSave();
    assert.equal(saved.reason, null);
    const { js } = saved.snap;
    assert.deepEqual(js.waves.map(r => r.handle), [wave]);
    assert.deepEqual(js.midis.map(r => r.handle), [midi]);
    assert.equal(typeof js.midis[0].root, 'string', 'BigInt roots travel as strings');
    // Through JSON, as the WRKR chunk stores it.
    const snap = JSON.parse(JSON.stringify(saved.snap));
    const oldMidi = a.midiRegistrations.get(midi), token = a._waveToken;
    await a.stop();

    // A restore: a fresh Worker in the slot, the link's descriptor fields,
    // then the SNAP.
    b = newLink();
    await b.start();
    Object.assign(b, { _waveToken: token });
    await b.snapshotAdopt(snap);
    assert.notEqual(b.endpointIdentity, a.endpointIdentity);
    const m = b.midiRegistrations.get(midi), w = b.waveRegistrations.get(wave);
    assert(m && w, 'adopt re-announced both registrations to the new link');
    assert.equal(m.endpointIdentity, b.endpointIdentity, 'MIDI registration is bound to the new endpoint');
    assert.equal(m.slot, slot);
    assert.equal(m.root, oldMidi.root); assert.equal(m.invocation, oldMidi.invocation);
    assert.equal(m.generation, oldMidi.generation);
    assert.equal(w.callback, cb); assert.equal(w.instance, 0x98765);
    const re = (await observe(b, 'status')).observation;
    assert.equal(re.session, armed.session, 'callback observation re-armed on the adopting Worker');
    assert.equal(re.closed, false); assert.equal(re.invalid, null);
    assert.equal(re.endpointIdentity, b.endpointIdentity);

    // The restored registration delivers: the callback runs on the new Worker.
    await b.callExport('set_esp', stack); await b.callExport('test_wait');
    const before = await read(out);
    assert.equal((await b.offerWaveCallback(w, hdr)).status, 'accepted');
    assert.equal(await b.callExport('get_eip'), cb, 'callback entered on the adopting Worker');
    await b.callExport('run', 10000);
    assert.equal(await read(out), before + 1, 'x86 wave callback ran once');
    assert.equal(await b.callExport('get_eip'), resume);
    console.log('test-snapshot-worker-wave-registration: ok');
  } finally { await a.stop(); if (b) await b.stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
