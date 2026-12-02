'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createSnapshotSession, runFingerprint } = require('../lib/snapshot/session');
// Authored Wasm: (module (global (mut i32) (i32.const 0)) (func (export "run"))).
const moduleBytes = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,6,6,1,127,1,65,0,11,7,7,1,3,114,117,110,0,0,10,4,1,2,0,11]);

test('host control endpoints are independent of guest execution identity', () => {
  const guest = ['--app=authored', '--batch-size=100000', '--tick-ms-per-batch=5'];
  for (const flags of [['--control=18402'], ['--control=18406', '--control-host=127.0.0.1'], ['--control'], ['--control-stdin'], []])
    assert.deepEqual(runFingerprint([...guest, ...flags]), runFingerprint(guest));
  for (const flag of ['--control-execution-mode=changed', '--controller=changed', '--tick-ms-per-batch=20', '--batch-size=1', '--unknown-setting=1'])
    assert.notDeepEqual(runFingerprint([...guest, flag]), runFingerprint(guest));
});

test('legacy controlled snapshot restores memory and host state on a new transport', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-control-config-'));
  const file = path.join(dir, 'saved.wasnap');
  const guest = ['--app=authored', '--batch-size=100000', '--tick-ms-per-batch=5'];
  // Production creates one session per process; this fixture creates many.
  const exitListeners = new Set(process.listeners('exit')), listenerLimit = process.getMaxListeners();
  process.setMaxListeners(listenerLimit + 20);
  function make(fingerprint, loading = false, bytes = moduleBytes) {
    const memory = new WebAssembly.Memory({ initial: 1 }), state = { value: 0 };
    const session = createSnapshotSession({ fingerprint, log: () => {}, hasFlag: () => false,
      getArg: n => n === (loading ? 'snapshot-load' : 'snapshot-save') ? (loading ? file : '1:' + file) : null });
    session.prepareBytes(bytes); session.bindMemory(memory);
    session.registry.register({ id: 'authored-state', version: 1, quiesce: () => null,
      save: () => ({ json: { value: state.value }, blobs: [] }), restore: ({ json }) => { state.value = json.value; } });
    return { session, memory, state };
  }
  try {
    // Deliberately retain the old fingerprint shape written before the fix.
    const saved = make([...guest, '--control=18402', '--control-host=127.0.0.1'].sort());
    await saved.session.restoreAtStart();
    new Uint8Array(saved.memory.buffer)[123] = 91; saved.state.value = 37;
    await saved.session.atLoopTop(1);
    for (const flags of [['--control=18406'], ['--control-stdin'], []]) {
      const restored = make(runFingerprint([...guest, ...flags]), true);
      assert.equal(await restored.session.restoreAtStart(), 1);
      assert.equal(new Uint8Array(restored.memory.buffer)[123], 91);
      assert.equal(restored.state.value, 37);
    }
    for (const changed of [guest.map(x => x === '--app=authored' ? '--app=other' : x),
      guest.map(x => x === '--tick-ms-per-batch=5' ? '--tick-ms-per-batch=20' : x),
      guest.map(x => x === '--batch-size=100000' ? '--batch-size=1' : x), [...guest, '--control-execution-mode=changed']]) {
      const refused = make(runFingerprint(changed), true);
      await assert.rejects(refused.session.restoreAtStart(), /run-config fingerprint differs/);
      assert.equal(new Uint8Array(refused.memory.buffer)[123], 0, 'refuse before restoring memory');
    }
    const changedModule = make(runFingerprint(guest), true, Buffer.concat([moduleBytes, Buffer.from([0,2,1,120])]));
    await assert.rejects(changedModule.session.restoreAtStart(), /module sha256/);
    const custom = make({ app: 'authored', control: 'opaque-custom-setting' });
    await custom.session.restoreAtStart(); await custom.session.atLoopTop(1);
    assert.equal(await make({ app: 'authored', control: 'opaque-custom-setting' }, true).session.restoreAtStart(), 1);
    await assert.rejects(make({ app: 'authored', control: 'changed' }, true).session.restoreAtStart(), /run-config fingerprint differs/);
  } finally {
    for (const listener of process.listeners('exit')) if (!exitListeners.has(listener)) process.removeListener('exit', listener);
    process.setMaxListeners(listenerLimit);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
