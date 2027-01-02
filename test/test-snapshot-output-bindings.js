'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createSnapshotSession, runFingerprint} = require('../lib/snapshot/session');

const execution = ['--app=authored', '--batch-size=10000', '--audio-out-max=2097152',
  '--save-vfs-suffix=.cty', '--save-vfs-prefix=c:\\city'];
const bindings = name => ['--audio-out=' + name + '/effects.wav',
  '--native-exit-receipt=' + name + '/exit.json', '--native-invocation-token=' + name, '--save-vfs=' + name + '/exports'];
const changes = ['--batch-size=20000', '--audio-out-max=1024', '--repaint-every=10',
  '--cpu-blocks-per-second=500000', '--native-exit-receipt-mode=other',
  '--native-invocation-token-policy=other', '--audio-output=other',
  '--save-vfs-suffix=.dat', '--save-vfs-prefix=c:\\other',
  '--vfs-mount=original.cty=c:earned.cty', '--save-vfs-mode=other'];
const changed = flag => [...execution.filter(a => a.split('=')[0] !== flag.split('=')[0]), flag];

test('only exact output bindings are excluded; execution settings and look-alikes remain', () => {
  assert.deepEqual(runFingerprint([...execution, ...bindings('old')]), execution.slice().sort());
  assert.deepEqual(runFingerprint([...execution, ...bindings('fresh')]), runFingerprint(execution));
  for (const flag of changes) assert.notDeepEqual(runFingerprint(changed(flag)), runFingerprint(execution), flag);
});

test('legacy immutable capsule restores with fresh output bindings, rejects changed execution before mutation', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-output-bindings-'));
  const file = path.join(dir, 'seed.wasnap');
  const bytes = Buffer.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,
    6,6,1,127,1,65,0,11,7,7,1,3,114,117,110,0,0,10,4,1,2,0,11]);
  const listeners = new Set(process.listeners('exit'));
  function make(fingerprint, loading) {
    const memory = new WebAssembly.Memory({initial:1});
    const state = {value:0};
    const session = createSnapshotSession({fingerprint, log:()=>{}, hasFlag:()=>false,
      getArg:name=>name === (loading ? 'snapshot-load' : 'snapshot-save') ? (loading ? file : '9:'+file) : null});
    session.prepareBytes(bytes);
    session.bindMemory(memory);
    session.registry.register({id:'authored-state', version:1, quiesce:()=>null,
      save:()=>({json:{value:state.value},blobs:[]}), restore:({json})=>{state.value=json.value;}});
    return {session,state,memory:new Uint8Array(memory.buffer)};
  }
  try {
    // Supply the historical fingerprint directly, as old serializers did.
    const saved = make([...execution, ...bindings('old')].sort(), false);
    await saved.session.restoreAtStart();
    saved.memory[123]=91; saved.state.value=37;
    await saved.session.atLoopTop(9); saved.session.finish();
    const original = fs.readFileSync(file);
    for (const fingerprint of [runFingerprint([...execution,...bindings('fresh')]),
      [...execution,...bindings('another')].sort()]) {
      const restored=make(fingerprint,true);
      assert.equal(await restored.session.restoreAtStart(),9);
      assert.equal(restored.memory[123],91); assert.equal(restored.state.value,37);
      restored.session.finish();
    }
    for (const flag of changes) {
      const refused=make(runFingerprint([...changed(flag),...bindings('fresh')]),true);
      await assert.rejects(refused.session.restoreAtStart(),/run-config fingerprint differs/);
      assert.equal(refused.memory[123],0); assert.equal(refused.state.value,0);
      refused.session.finish();
    }
    assert.deepEqual(fs.readFileSync(file),original,'saved capsule remains byte exact');
    assert(!fs.existsSync(path.join(dir,'effects.wav')));
  } finally {
    for(const listener of process.listeners('exit')) if(!listeners.has(listener)) process.removeListener('exit',listener);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
