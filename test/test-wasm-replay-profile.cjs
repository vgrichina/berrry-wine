'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const WarpReplay = require('../tools/wasm-replay/replay-core.js');
const WasmSigs = require('../tools/wasm-replay/wasm-sigs.js');
const WarpLog = require('../tools/wasm-replay/log-format.js');
const P = require('../tools/wasm-replay-profile.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warp-profile-'));
try {
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (import "host" "tick" (func $tick))
    (func (export "run") (effects) (call $tick)
      (i32.store (i32.const 0) (i32.add (i32.load (i32.const 0)) (i32.const 1))))
  `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
  const file = path.join(dir, 'test.warp'), memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0, maxPages: 1, from: 2, to: 4 });
  const mod = new WebAssembly.Module(wasm);
  const a = rec.instantiate(mod, { host: { memory, tick() {} } });
  const b = rec.instantiate(mod, { host: { memory, tick() {} } });
  for (let batch = 0; batch <= 4; batch++) { rec.mark(1, batch); if (batch < 4) { a.exports.run(); b.exports.run(); } }
  rec.finish();
  const bytes = fs.readFileSync(file), log = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const opts = { wasm, log, now: () => 0, WasmSigs, WarpLog };
  const marks = [];
  const result = WarpReplay.run({ ...opts, onMark: (kind, value, counts) => marks.push({ kind, value, counts: { ...counts } }) });
  assert.equal(result.ok, true);
  assert.deepEqual(marks.map(m => m.value), [2, 3, 4]);
  assert.equal(marks[0].counts.insts, 2);
  assert.equal(marks[0].counts.xcalls, 0);
  assert.equal(marks.at(-1).counts.xcalls, 4);
  assert.equal(marks.at(-1).counts.icalls, 4);
  assert.throws(() => WarpReplay.run({ ...opts, onMark() { throw Error('boundary observer failed'); } }), /boundary observer failed/);
  const plain = WarpReplay.run(opts); assert.deepEqual(result, plain);
  const libraries = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n => fs.readFileSync(path.join(__dirname, '../tools/wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const generated = P.shellSource({ engine: 'v8', wasm: 'fixture.wasm', log: 'fixture.warp', start: 2, end: 4 }, libraries);
  const output = [];
  vm.runInNewContext(generated, { WebAssembly, Uint8Array, Uint32Array, Float32Array, Float64Array, BigInt, readbuffer: p => p.endsWith('.wasm') ? wasm : bytes, print: x => output.push(x), readline: () => 'continue' });
  assert.equal(output.filter(l => l.startsWith('WARP-PROFILE-MARK ')).length, 2);
  assert.equal(JSON.parse(output.at(-1).slice(12)).ok, true);
  assert.throws(() => vm.runInNewContext(generated, { WebAssembly, Uint8Array, Uint32Array, Float32Array, Float64Array, BigInt, readbuffer: p => p.endsWith('.wasm') ? wasm : bytes, print() {}, readline: () => 'wrong' }), /handshake failed/);
  const map = P.moduleMap(wasm), run = map.functions.find(f => f.names.includes('run'));
  assert.equal(map.functions[0].names[0], 'host.tick');
  assert.ok(run.begin < run.end);
  const samples = `js 17/17 10.001: 100 cpu-clock:u: aabb wasm-function[${run.index}]+0x8 (jit.so)
js 17/18 10.002: 50 cpu-clock:u: aacc [unknown] ([unknown])
js 17/17 10.003: 50 cpu-clock:u: aadd CompileTask (js)
sh 19/19 10.003: 50 cpu-clock:u: aaee helper (libc.so)
`;
  const decoded = P.decodeSamples(samples, map, 17);
  assert.equal(decoded.samples, 3); assert.equal(decoded.foreignSamples, 1);
  assert.equal(decoded.period, 200); assert.equal(decoded.rows.find(r => r.name === 'run').periodShare, 0.5);
  assert.equal(decoded.rows.find(r => r.category === 'unattributed').periodShare, 0.25);
  assert.equal(decoded.rows.find(r => r.category === 'jit').periodShare, 0.25);
  assert.equal(decoded.internalUopShares, null); assert.equal(decoded.guestPcShares, null);
  const namedMap = { ...map, functions: map.functions.map(f => f.index === run.index ? { ...f, names: ['$source_name-with-hyphen'] } : f) };
  const namedSamples = `js 17/17 10.001: 30 cpu-clock:u: aabb JS:source_name-with-hyphen-${run.index}-turbofan (jit.so)
js 17/18 10.002: 20 cpu-clock:u: aacc JS:source_name-with-hyphen-${run.index}-liftoff+0x8 (jit.so)
js 17/17 10.003: 50 cpu-clock:u: aadd [unknown] ([unknown])
`;
  const namedDecoded = P.decodeSamples(namedSamples, namedMap, 17);
  assert.equal(namedDecoded.rows.find(r => r.name === '$source_name-with-hyphen').periodShare, 0.5);
  assert.equal(namedDecoded.rows.find(r => r.category === 'unattributed').periodShare, 0.5);
  assert.equal(namedDecoded.samples, 3); assert.equal(namedDecoded.period, 100);
  for (const symbol of [`JS:wrong_name-${run.index}-turbofan`, `JS:source_name-with-hyphen-999999-turbofan`,
    `source_name-with-hyphen-${run.index}-turbofan`, `JS:source_name-with-hyphen-${run.index}-other-tier`]) {
    assert.notEqual(P.decodeSamples(`js 17/17 10.001: 50 cpu-clock:u: aabb ${symbol} (jit.so)`, namedMap, 17).rows[0].category, 'wasm');
  }
  const unboundMap = { ...namedMap, functions: namedMap.functions.map(f => ({ ...f, names: [] })) };
  assert.equal(P.decodeSamples(namedSamples, unboundMap, 17).rows.some(r => r.category === 'wasm'), false);
  assert.equal(P.decodeSamples(namedSamples, unboundMap, 17).rows.find(r => r.symbol.includes('turbofan')).category, 'native-or-js-residual');
  const importMap = { ...namedMap, functions: namedMap.functions.map(f => ({ ...f, imported: true })) };
  assert.equal(P.decodeSamples(namedSamples, importMap, 17).rows.some(r => r.category === 'wasm'), false);
  assert.throws(() => P.decodeSamples('', map, 17), /no parseable/);
  const multiline = P.decodeSamples(`js 17/18 10.002: 50 cpu-clock:u: \n\t aacc [unknown] ([unknown])\n\t aabb CompileTask (js)\n\n`, map, 17);
  assert.equal(multiline.samples, 1); assert.equal(multiline.rows[0].category, 'unattributed');
  assert.throws(() => P.decodeSamples('broken cpu-clock:u: header', map, 17), /unparsed sample/);
  const nativeMap = P.parsePerfMap(`aacc 10 wasm-function[${run.index}]`);
  assert.equal(P.decodeSamples(`js 17/18 10.002: 50 cpu-clock:u: aacd [unknown] ([unknown])`, map, 17, nativeMap).rows[0].name, 'run');
  assert.equal(P.decodeSamples(`js 17/18 10.002: 50 cpu-clock:u: aacd [unknown] ([unknown])`, map, 17, [...nativeMap, ...nativeMap]).rows[0].category, 'unattributed');
  console.log('PASS profile boundaries, both instances/imports, generated handshake, exact binary map and native sample decoder');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
(async () => {
  const chunks = [Buffer.from('a'), Buffer.from('ck'), Buffer.from('\n\0')];
  await P.readPerfAck((bytes, at) => { const c = chunks.shift(); c.copy(bytes, at); return c.length; });
  await assert.rejects(P.readPerfAck(() => 0), /EOF/);
  await assert.rejects(P.readPerfAck((bytes, at) => { Buffer.from('ack\nX').copy(bytes, at); return 5; }), /missing/);
  await assert.rejects(P.readPerfAck(() => { throw Object.assign(Error('again'), { code: 'EAGAIN' }); }, { deadlineMs: 1 }), /deadline/);
  await assert.rejects(P.readPerfAck(() => 0, { interrupted: () => true }), /deadline/);
  console.log('PASS partial ACK framing, invalid/EOF rejection, interruption and finite missing-ACK deadline');
})().catch(e => { console.error(e); process.exitCode = 1; });
