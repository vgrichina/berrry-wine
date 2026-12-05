'use strict';
// Small authored emulator fixture; no games, audio devices, or timing claims.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { Worker } = require('node:worker_threads');
const { createAudioHost } = require('../lib/host-audio');
const { isEmptyService } = require('../lib/midi-service-write-set');
const Recorder = require('../tools/wasm-replay/record');
const { compile } = require('../tools/watx');
const { gexport } = require('../tools/wasm-replay/gexport');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerAudioPart } = require('../lib/snapshot/audio-part');
const ROOT = path.resolve(__dirname, '..');
const PAGES = 16, BYTES = PAGES * 65536, HDR = 256, DATA = 512;
const offsets = [BYTES / 4 - 3, BYTES / 2 - 3, BYTES * 3 / 4 - 3];
const source = `
(import "host" "memory" (memory 16 16 shared))
(import "host" "midi_stream_service" (func $midi (param i32)))
(import "host" "command" (func $command (param i32)))
(import "host" "nested_write" (func $nested))
(global $g (mut i32) (i32.const 0))
(func (export "run") (param i32) (effects)
 (call $command (local.get 0)) (call $midi (i32.const 0))
 (global.set $g (i32.add (global.get $g) (i32.const 1))))
(func (export "burst") (param i32) (effects)
 (loop $again (call $midi (i32.const 0))
  (local.set 0 (i32.sub (local.get 0) (i32.const 1)))
  (br_if $again (local.get 0))))
(func (export "svc_callback") (effects)
 (if (i32.ne (i32.load (i32.const 272)) (i32.const 3)) (then (unreachable)))
 (if (i32.ne (i32.load8_u (i32.const 1048575)) (i32.const 87)) (then (unreachable)))
 (global.set $g (i32.add (global.get $g) (i32.const 7)))
 (call $nested))`;

function audio(memory, exports = {}, getHost = () => ({})) {
  const ctx = { getMemory: () => memory.buffer, exports };
  const host = createAudioHost(ctx, { getHost, profileNow: () => 0, profileEvent: () => {} }).imports;
  return { ctx, host };
}

async function restoreTransitions() {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const { ctx, host: h } = audio(memory, { memory });
  const registry = createSnapshotRegistry();
  registerAudioPart(registry, ctx, { session: true });
  const empty = registry.save();
  const check = () => isEmptyService(h.midi_stream_service, 'midi_stream_service', memory);
  assert(check());
  const handle = h.midi_stream_open(0, 0, 0, 0);
  assert(!check());
  const opened = registry.save();
  assert.equal(h.midi_stream_control(handle, 0, 0), 0);
  assert(check());
  await registry.restore(opened);
  assert(!check(), 'restoring an open device revokes empty declaration');
  h.midi_stream_service(0);
  await registry.restore(empty);
  assert(check(), 'restoring no devices re-enables declaration');
  // The actual service closes over its original owner, not a ctx lookup.
  ctx._midiOut = { devices: new Map([[99, {}]]) };
  assert(check(), 'replacement ctx alias cannot change service owner');
  assert(!isEmptyService(h.midi_stream_service, 'midi_stream_service',
    new WebAssembly.Memory({ initial: 1 })), 'different memory is unproved');
  assert(!isEmptyService(h.midi_stream_service, 'other', memory));
  assert(!isEmptyService(h.midi_stream_service.bind(null), 'midi_stream_service', memory));
  assert(!isEmptyService(new Proxy(h.midi_stream_service, {}), 'midi_stream_service', memory),
    'a forwarding Proxy must not inherit the exact-function declaration');
  let traps = 0;
  const decorated = new Proxy(h.midi_stream_service, {
    get() { traps++; throw Error('unexpected property read'); },
    getOwnPropertyDescriptor() { traps++; throw Error('unexpected property probe'); },
  });
  assert(!isEmptyService(decorated, 'midi_stream_service', memory));
  assert.equal(traps, 0, 'querying an unknown function must not run Proxy effects');
}

async function record(dir, wasm, baseline, threads, bounded = false) {
  const file = path.join(dir, `${baseline ? 'baseline' : 'candidate'}-${threads}-${bounded}.warp`);
  const memory = new WebAssembly.Memory({ initial: PAGES, maximum: PAGES, shared: true });
  const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const instances = [], hosts = [], contexts = [];
  let handle = 0, callbacks = 0, writes = 0;
  const rec = Recorder.create({ file, memory, wasmBytes: wasm, maxPages: PAGES,
    from: 1, to: 2, sync: 'heavy', scanThreads: threads, progress: true,
    ...(bounded ? { syncExports: 'ranges', exportScanRanges: [[0, 65536]], scanRanges: [[0, 65536]] } : {}) });
  const guard = new Worker(`
    const {workerData}=require('node:worker_threads');
    const P=require(workerData.reader);
    const state=()=>workerData.progress ? P.read(workerData.progress) : {progressUnavailable:true};
    setTimeout(()=>console.error('MIDI fixture diagnostic',JSON.stringify(state())),10000);
    setTimeout(()=>{console.error('MIDI fixture deadline',JSON.stringify(state()));process.kill(process.pid,'SIGTERM');},20000);
  `, { eval: true, workerData: { progress: rec.progress,
    reader: path.join(ROOT, 'tools/wasm-replay/progress.js') } });
  try {
    for (let i = 0; i < 14; i++) {
      const { ctx, host: h } = audio(memory, {}, () => ({ set_event() {
        callbacks++;
        // Host bytes outside bounded ranges must reach the nested consumer.
        mem[BYTES - 1] = 87;
        instances[1].exports.svc_callback();
        return 1;
      } }));
      hosts.push(h); contexts.push(ctx);
      const fn = h.midi_stream_service;
      instances.push(rec.instantiate(new WebAssembly.Module(wasm), { host: { memory,
        // Same authored workload: only the baseline withholds the declaration.
        midi_stream_service: baseline ? n => fn(n) : fn,
        command(mode) {
          if (mode === 1) handle = h.midi_stream_open(0, 123, 0, 0x50000);
          if (mode === 2) {
            dv.setUint32(HDR + 4, 12, true); dv.setUint32(HDR + 8, 12, true);
            dv.setUint32(DATA + 8, 0x02000000, true); // zero-delta NOP
            assert.equal(h.midi_header(handle, HDR, 0x100100, DATA, 64, 0), 0);
            assert.equal(h.midi_header(handle, HDR, 0x100100, DATA, 64, 2), 0);
            assert.equal(h.midi_stream_control(handle, 2, 0), 0);
          }
          if (mode === 3) assert.equal(h.midi_stream_control(handle, 0, 0), 0);
        },
        nested_write() {
          writes++;
          for (const off of offsets) for (let k = 0; k < 6; k++) mem[off + k] = writes * 20 + k;
        },
      } }));
      ctx.exports = instances[i].exports;
    }
    rec.mark(1, 1);
    for (const inst of instances) inst.exports.burst(23);
    instances[0].exports.run(1); // open, no queued buffer: still FULL
    assert(!isEmptyService(hosts[0].midi_stream_service, 'midi_stream_service', memory));
    instances[0].exports.run(2); // queue/restart/completion + nested instance export/import
    assert.equal(dv.getUint32(HDR + 16, true), 3);
    instances[0].exports.run(3); // close followed by empty service
    instances[0].exports.burst(19);
    assert.equal(callbacks, 1); assert.equal(writes, 1);
    const expected = { sparse: Array.from(mem.entries()).filter(([, v]) => v),
      globals: instances.map(v => v.exports.__wrg0.value) };
    rec.mark(1, 2);
    const report = rec.report();
    assert(!report.error);
    assert.equal(report.emptyMidiCalls, baseline ? 0 : 342);
    return { file, expected, report };
  } finally { rec.finish(); await guard.terminate(); }
}

function replayEveryByteAndGlobal(dir, wasm, recording, engine) {
  const code = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(f =>
    fs.readFileSync(path.join(ROOT, 'tools/wasm-replay', f), 'utf8')).join('\n');
  const b = fs.readFileSync(recording.file);
  const words = Array.from(new Uint32Array(b.buffer, b.byteOffset, b.length / 4));
  const runner = path.join(dir, 'check.js');
  fs.writeFileSync(runner, code + `
var seen = [], mem;
var MI = WebAssembly.Instance, MM = WebAssembly.Memory;
WebAssembly.Memory = new Proxy(MM, {construct:function(t,a){return mem=Reflect.construct(t,a,t);}});
WebAssembly.Instance = new Proxy(MI, {construct:function(t,a){var i=Reflect.construct(t,a,t);seen.push(i);return i;}});
var result = WarpReplay.run({wasm:new Uint8Array(${JSON.stringify(Array.from(wasm))}),
 log:new Uint32Array(${JSON.stringify(words)}),now:function(){return 0;},hash:'full'});
if(!result.ok || !result.hash.ok) throw Error('strict FULL replay failed');
var expected=${JSON.stringify(recording.expected)}, bytes=new Uint8Array(mem.buffer), sparse=Object.fromEntries(expected.sparse);
for(var j=0;j<bytes.length;j++) if(bytes[j] !== (sparse[j] || 0)) throw Error('memory byte '+j);
if(seen.length!==expected.globals.length) throw Error('instance count');
seen.forEach(function(i,n){if(i.exports.__wrg0.value!==expected.globals[n])throw Error('global '+n);});
if(typeof print==='function')print('strict FULL all bytes/all globals PASS');
`);
  const args = engine === process.execPath ? [runner] : [runner];
  const p = cp.spawnSync(engine, args, { encoding: 'utf8', timeout: 30000 });
  assert.equal(p.status, 0, `${engine}: ${p.stdout}\n${p.stderr}`);
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-midi-'));
  try {
    await restoreTransitions();
    const compiled = compile(source, new Map(), { mode: 'production' });
    const wasm = gexport(Buffer.from(compiled.wasmBinary)).bytes;
    const engines = [process.execPath];
    for (const [env, names] of [['WARP_D8', ['v8', 'd8']], ['WARP_SM', ['sm', 'spidermonkey']]]) {
      const engine = process.env[env] || names.map(n => path.join(os.homedir(), '.jsvu/bin', n)).find(f => fs.existsSync(f));
      assert(engine, `${env}: strict V8 and SpiderMonkey are required`); engines.push(engine);
    }
    const summary = [];
    for (const threads of [0, 4]) {
      const baseline = await record(dir, wasm, true, threads);
      const candidate = await record(dir, wasm, false, threads);
      assert.deepEqual(candidate.expected, baseline.expected);
      assert.equal(baseline.report.diffs - candidate.report.diffs, 342);
      assert.equal(baseline.report.absorbs - candidate.report.absorbs, 342);
      assert.deepEqual(baseline.report.importCounts, candidate.report.importCounts);
      for (const rec of [baseline, candidate]) for (const engine of engines)
        replayEveryByteAndGlobal(dir, wasm, rec, engine);
      summary.push({ threads, emptyCalls: 342, comparisonsRemoved: 684,
        baselineScans: baseline.report.diffs + baseline.report.absorbs,
        candidateScans: candidate.report.diffs + candidate.report.absorbs });
    }
    const bounded = await record(dir, wasm, false, 4, true);
    for (const engine of engines) replayEveryByteAndGlobal(dir, wasm, bounded, engine);
    console.log(JSON.stringify({ pass: true, engines, summary, boundedNestedFull: true,
      snapshotRestoreTransitions: true, allMemoryBytes: true, all14Globals: true, cpu: null }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
