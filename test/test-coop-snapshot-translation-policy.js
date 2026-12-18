'use strict';
// Real native globals and maintained save/load, including retired/reused TIDs.
// A changed translation flag must reach every restored cooperative instance.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { compile } = require('../tools/watx');
const { ThreadManager } = require('../lib/thread-manager');
const W = require('../lib/worker-imports');
const { createSnapshotSession, cooperative } = require('../lib/snapshot/session');
const F = require('../lib/snapshot/format');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coop-snapshot-policy-'));
const stock = 0x666ffdb7, enabled = 0x766ffdb7;
const wasm = Buffer.from(compile(`
 (import "host" "memory" (memory 4 4 shared))
 (global $policy (mut i32) (i32.const ${stock}))
 (global $guest (mut i32) (i32.const 7))
 (func (export "get_sync_table") (result i32) (i32.const 131072))
 (func (export "get_uop_opt") (result i32) (global.get $policy))
 (func (export "set_uop_opt") (param $v i32)
   (global.set $policy (local.get $v)) (i32.store (i32.const 0) (local.get $v)))
 (func (export "get_guest") (result i32) (global.get $guest))
 (func (export "set_guest") (param $v i32) (global.set $guest (local.get $v)))
 (func (export "set_api_log") (param $v i32) (global.set $guest (local.get $v)))
 (func (export "xlat_policy_count") (result i32) (i32.const 1))
 (func (export "xlat_policy_get") (param i32) (result i32) (global.get $policy))
 (func (export "xlat_policy_set") (param i32) (param $v i32) (global.set $policy (local.get $v)))
 (func (export "xlat_reset") (nop))
 (func (export "run") (param i32) (nop))
`, new Map(), { mode: 'production' }).wasmBinary);

function setup(args, flag) {
  const session = createSnapshotSession({ getArg: (key, fallback) => args[key] ?? fallback,
    hasFlag: key => args[key] === true, log() {}, fingerprint: { fixture: 'coop-policy' },
    translation: ['--uop-opt=0x' + flag.toString(16)] });
  const memory = new WebAssembly.Memory({ initial: 4, maximum: 4, shared: true });
  session.bindMemory(memory);
  const module = new WebAssembly.Module(session.prepareBytes(wasm));
  const main = new WebAssembly.Instance(module, { host: { memory } });
  main.exports.set_uop_opt(flag);
  session.addInstance(main.exports, 'main', 0);
  let serial = 0;
  const initializationObserved = [];
  const inherited = W.createInheritedWasmGlobals();
  W.recordInheritedWasmGlobal(inherited, 'set_uop_opt', [flag]);
  W.recordInheritedWasmGlobal(inherited, 'set_api_log', [41]);
  const manager = new ThreadManager(module, memory, main, tid => {
    let instance;
    return { host: { memory }, __tid: tid,
      __setInstance: value => { instance = value; },
      __initializeCooperative() {
        initializationObserved.push({ policy: instance.exports.get_uop_opt() >>> 0,
          inheritedGuest: instance.exports.get_guest() });
        instance.exports.set_guest(100 + ++serial);
      } };
  }, { instantiateCooperative: cooperative(session), inheritedWasmGlobals: inherited });
  manager._log = () => {};
  return { session, memory, main, manager, initializationObserved };
}

async function main() {
  const file = path.join(dir, 'source.wasnap');
  const saved = setup({ 'snapshot-save': '1:' + file }, stock);
  saved.manager.snapshotCreateInstances([{ kind: 'coop', tid: 1 },
    { kind: 'coop', tid: 2 }, { kind: 'coop', tid: 1 }]);
  new Uint8Array(saved.memory.buffer)[65539] = 173;
  await saved.session.atLoopTop(1);
  saved.session.finish();
  const original = fs.readFileSync(file), chunks = F.readSnapshot(file);
  const originalMeta = chunks.find(c => c.tag === 'META').data;
  const expectedGuest = saved.session.natives.map(n => n.exports.get_guest());
  for (const [flag, force] of [[stock, false], [stock, true], [enabled, false], [enabled, true]]) {
    const restored = setup({ 'snapshot-load': file, 'snapshot-retranslate': force }, flag);
    assert.equal(await restored.session.restoreAtStart({ beforeMemory(meta) {
      restored.manager.snapshotCreateInstances(meta.instances);
    } }), 1);
    assert.equal(restored.session.natives.length, 4, 'retired/reused-TID native instances remain present');
    assert.deepEqual(restored.session.natives.map(n => n.exports.get_uop_opt() >>> 0),
      [flag, flag, flag, flag], 'every actual instance uses the requested translation policy');
    assert.deepEqual(restored.initializationObserved, Array.from({ length: 3 }, () =>
      ({ policy: flag, inheritedGuest: 41 })),
      'initialization hook observes policy and non-translation inherited values before restore');
    assert.deepEqual(restored.session.natives.map(n => n.exports.get_guest()), expectedGuest,
      'saved semantic globals survive all initialization/setter calls');
    assert(Buffer.from(restored.memory.buffer).equals(Buffer.from(saved.memory.buffer)),
      'EVERY original memory byte restored, including setter writes before restore');
    assert.equal(new Uint32Array(restored.memory.buffer)[0], stock);
    assert(F.readSnapshot(file).find(c => c.tag === 'META').data.equals(originalMeta));
    assert(fs.readFileSync(file).equals(original), 'source snapshot never rewritten');
    restored.session.finish();
  }
  console.log('PASS cooperative snapshot policy: actual native globals/all incarnations; stock and changed flags/forced and inferred retranslation; ALL semantic globals/memory preserved; original source/META bytes unchanged.');
}
main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
