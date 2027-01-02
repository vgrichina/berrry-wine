'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {compile} = require('../tools/watx');
const {gexport} = require('../tools/wasm-replay/gexport');
const Recorder = require('../tools/wasm-replay/record');
const WasmSigs = require('../tools/wasm-replay/wasm-sigs');
const WarpLog = require('../tools/wasm-replay/log-format');
const Replay = require('../tools/wasm-replay/replay-core');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-scan-threads-'));

async function main() {
  assert.equal(Recorder.parseScanThreads(null), undefined);
  assert.equal(Recorder.parseScanThreads(undefined), undefined);
  for (let n = 0; n <= 4; n++) assert.equal(Recorder.parseScanThreads(String(n)), n);
  for (const value of ['', '-1', '5', '1.5', 'NaN', 'Infinity', '0x1', ' 0', '04']) {
    assert.throws(() => Recorder.parseScanThreads(value), /integer in 0\.\.4/);
    // Exercise the real CLI's early validation, before it tries to open a guest.
    const child = spawnSync(process.execPath, ['test/run.js', '--no-build',
      '--exe=' + path.join(dir, 'never-open.exe'), '--replay-scan-threads=' + value], {
      cwd: path.resolve(__dirname, '..'), encoding: 'utf8', timeout: 10000,
      env: {...process.env, WINE_RUN_EXTRA_ARGS: ''},
    });
    assert.equal(child.status, 1);
    assert.match(child.stderr, /replay scanner threads must be an integer in 0\.\.4/);
    assert(!child.stderr.includes('ENOENT'), 'invalid scanner count must fail before guest I/O');
  }

  // Authored memory writes cross chunk boundaries, use a retained host alias,
  // and reenter wasm. No game binary or retained run is needed by this test.
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 4 4 shared))
    (import "host" "write" (func $write (param i32) (result i32)))
    (global $state (mut i32) (i32.const 5))
    (func (export "touch") (param $v i32) (effects)
      (i32.store8 (i32.const 0x2fff0) (local.get $v))
      (global.set $state (i32.add (global.get $state) (local.get $v))))
    (func (export "run") (param $v i32) (effects)
      (global.set $state (i32.add (global.get $state) (call $write (local.get $v))))
      (i32.store (i32.const 0x30010) (global.get $state)))
  `, new Map(), {mode: 'production'}).wasmBinary)).bytes;
  const mutable = WasmSigs.parse(wasm).globals.filter(g => g.mutable);
  const globals = exports => mutable.map(g => WarpLog.valueWords(g.type, exports['__wrg' + g.index].value));
  const recordings = [];
  for (const option of ['0', '1', '4', undefined]) {
    const file = path.join(dir, String(option) + '.warp');
    const memory = new WebAssembly.Memory({initial: 4, maximum: 4, shared: true});
    const bytes = new Uint8Array(memory.buffer), alias = Buffer.from(memory.buffer);
    const recorder = Recorder.create({file, memory, wasmBytes: wasm, maxPages: 4,
      from: 1, to: 3, sync: 'all', scanThreads: Recorder.parseScanThreads(option)});
    let instance;
    try {
      instance = recorder.instantiate(new WebAssembly.Module(wasm), {host: {memory,
        write(value) {
          bytes[0xffff] = value + 20;
          bytes[0x10000] = value + 21;
          bytes[0x2ffff] = value + 22;
          alias.writeUInt32LE(value + 33, 0x30000);
          instance.exports.touch(value + 1);
          return value * 2;
        },
      }});
      bytes[17] = 77;
      const endpoints = new Map([[1, hash(bytes)]]);
      recorder.mark(1, 1);
      instance.exports.run(3);
      recorder.mark(1, 2);
      alias[0x1ffff] = 119;
      instance.exports.run(7);
      endpoints.set(3, hash(bytes));
      const finalGlobals = globals(instance.exports);
      recorder.mark(1, 3);
      await recorder.close();
      const report = recorder.report();
      assert.ifError(report.error);
      assert.equal(report.finalMark, true);
      assert.equal(report.scannerRows.length, option === '0' ? 0 : option === '1' ? 1 : 4);
      assert(report.scannerRows.every(row => row.joined && row.code === 0));
      assert(report.memBytes > 0);
      const data = fs.readFileSync(file);
      const seen = new Set();
      let completed = false;
      const replay = Replay.run({wasm, WasmSigs, WarpLog,
        log: new Uint32Array(data.buffer, data.byteOffset, data.length / 4),
        hash: 'full', now: () => 0,
        onEndpoint(kind, batch, words) {
          if (kind !== 1 || !endpoints.has(batch)) return;
          assert.equal(hash(Buffer.from(words.buffer, words.byteOffset, words.byteLength)), endpoints.get(batch));
          seen.add(batch);
        },
        onComplete(words, instances) {
          assert.equal(instances.length, 1);
          assert.deepEqual(globals(instances[0]), finalGlobals);
          completed = true;
        },
      });
      assert(replay.ok && replay.hash.ok && completed);
      assert.deepEqual([...seen], [1, 3]);
      assert(replay.counts.xcalls > 0 && replay.counts.icalls > 0);
      recordings.push(data);
    } finally { await recorder.close(); }
  }
  for (const data of recordings.slice(1)) assert.deepEqual(data, recordings[0],
    'serial, one-worker, four-worker and default recordings must be byte-identical');
  console.log('PASS scanner CLI validation, full memory/global replay, worker joins and identical serial/parallel recordings');
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(dir, {recursive: true, force: true}));
