'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSnapshotSession, runFingerprint, translationArgs } = require('../lib/snapshot/session');

const execution = ['--app=authored', '--batch-size=10000', '--tick-ms-per-batch=5', '--entropy-seed=42'];
const transports = [[], ['--input=9:keydown:65,10:keyup:65'],
  ['--input-file=/literal path/$(input); schedule.txt'], ['--input-file=other/location.txt']];
const changes = ['--app=other', '--batch-size=20000', '--tick-ms-per-batch=10',
  '--entropy-seed=43', '--threads', '--aggressive-stack', '--unknown-setting=1',
  '--input-file-mode=changed', '--input-files=changed', '--input-execution=changed'];
const changedExecution = flag => [...execution.filter(a => a.split('=')[0] !== flag.split('=')[0]), flag];

test('inline and file input transports preserve execution fingerprint, including path changes', () => {
  for (const transport of transports) {
    assert.deepEqual(runFingerprint([...execution, ...transport]), [...execution].sort());
    for (const flag of changes)
      assert.notDeepEqual(runFingerprint([...changedExecution(flag), ...transport]), runFingerprint(execution), flag);
  }
});

test('value probes are diagnostics, like --count: a snapshot loads under them', () => {
  const probes = ['--value-probe=0x42a4cf@[0x93c33c]|edi', '--value-probe-from=61501',
    '--value-probe-out=/tmp/vp.json', '--value-probe-records=8', '--value-probe'];
  assert.deepEqual(runFingerprint([...execution, ...probes]), [...execution].sort());
});

test('µop translation flags are not execution: out of the fingerprint, into META.translation', () => {
  const xl = ['--no-uop-sse', '--uop-retry-ladder=7', '--uop-opt=0x1ff', '--uop-hot-age=512', '--uop-census',
    '--block-exec-walk-k=64', '--no-uop'];
  assert.deepEqual(runFingerprint([...execution, ...xl]), [...execution].sort());
  assert.deepEqual(translationArgs([...execution, ...xl]), [...xl].sort());
  // a look-alike outside the list stays execution
  assert.notDeepEqual(runFingerprint([...execution, '--uop-jit']), runFingerprint(execution));
});

test('saved synthetic state admits either input transport and refuses changed execution before restore', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-input-transport-'));
  const file = path.join(dir, 'saved.wasnap');
  // Authored module with one mutable global and an empty exported run function:
  // preparation only, never instantiated.
  const bytes = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,
    6,6,1,127,1,65,0,11,7,7,1,3,114,117,110,0,0,10,4,1,2,0,11]);
  const listeners = new Set(process.listeners('exit'));
  const limit = process.getMaxListeners();
  process.setMaxListeners(limit + 100);
  function make(argv, loading) {
    const memory = new WebAssembly.Memory({ initial: 1 });
    const state = { value: 0 };
    const session = createSnapshotSession({ fingerprint: runFingerprint(argv), log: () => {},
      hasFlag: () => false,
      getArg: name => name === (loading ? 'snapshot-load' : 'snapshot-save') ? (loading ? file : '9:' + file) : null });
    session.prepareBytes(bytes);
    session.bindMemory(memory);
    session.registry.register({ id: 'authored-state', version: 1, quiesce: () => null,
      save: () => ({ json: { value: state.value }, blobs: [] }),
      restore: ({ json }) => { state.value = json.value; } });
    return { session, memory: new Uint8Array(memory.buffer), state };
  }
  try {
    for (const savingTransport of transports) {
      const saved = make([...execution, ...savingTransport], false);
      await saved.session.restoreAtStart();
      saved.memory[123] = 91;
      saved.state.value = 37;
      await saved.session.atLoopTop(9);
      saved.session.finish();
      for (const loadingTransport of transports) {
        const restored = make([...execution, ...loadingTransport], true);
        assert.equal(await restored.session.restoreAtStart(), 9);
        assert.equal(restored.memory[123], 91);
        assert.equal(restored.state.value, 37);
        restored.session.finish();
      }
      for (const flag of changes) {
        const refused = make([...changedExecution(flag), ...transports[2]], true);
        await assert.rejects(refused.session.restoreAtStart(), /run-config fingerprint differs/, flag);
        assert.equal(refused.memory[123], 0, 'memory untouched on refusal');
        assert.equal(refused.state.value, 0, 'host state untouched on refusal');
        refused.session.finish();
      }
    }
  } finally {
    for (const listener of process.listeners('exit')) if (!listeners.has(listener)) process.removeListener('exit', listener);
    process.setMaxListeners(limit);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
