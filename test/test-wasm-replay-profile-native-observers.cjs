'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { compile } = require('../tools/watx.js');
const { gexport } = require('../tools/wasm-replay/gexport.js');
const Recorder = require('../tools/wasm-replay/record.js');
const Sigs = require('../tools/wasm-replay/wasm-sigs.js');
const L = require('../tools/wasm-replay/log-format.js');
const P = require('../tools/wasm-replay-profile.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-observers-'));
try {
  const invocation = P.sampledCommand({ ctl: '/control', ack: '/ack', output: '/output', counter: '/cpurun', executable: '/official/js', engineFlags: ['--wasm-compiler=ion'], frequency: 997, engineEnvironment: { IONPERF: 'func', PERF_SPEW_DIR: '/output', LD_LIBRARY_PATH: '/official' } });
  const envAt = invocation.indexOf('env');
  assert(envAt > invocation.indexOf('--init-groups'));
  assert.deepEqual(invocation.slice(envAt), ['env', 'IONPERF=func', 'PERF_SPEW_DIR=/output', 'LD_LIBRARY_PATH=/official', '/cpurun', '/official/js', '--wasm-compiler=ion', '/output/replay.js']);
  assert(!invocation.slice(0,envAt).includes('IONPERF=func'));
  const wasm = gexport(Buffer.from(compile(`
    (import "host" "memory" (memory 1 1 shared))
    (global $counter (mut i32) (i32.const 5))
    (global $wide (mut i64) (i64.const -1))
    (global $negativeZero (mut f64) (f64.const -0))
    (func (export "run") (effects)
      (global.set $counter (i32.add (global.get $counter) (i32.const 1)))
      (i32.store (i32.const 65532) (global.get $counter)))
  `, new Map(), { mode: 'production' }).wasmBinary)).bytes;
  const sigs = Sigs.parse(wasm), file = path.join(dir, 'fixture.warp');
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const rec = Recorder.create({ file, wasmBytes: wasm, memory, sync: 'all', scanThreads: 0, maxPages: 1, from: 2, to: 4 });
  const mod = new WebAssembly.Module(wasm);
  const instances = [rec.instantiate(mod, { host: { memory } }), rec.instantiate(mod, { host: { memory } })];
  const expected = [];
  for (let b = 0; b <= 4; b++) {
    rec.mark(1, b);
    if (b === 2 || b === 4) expected.push({ memory: { bytes: 65536, hash: L.hashWords(new Uint32Array(memory.buffer), 0, 16384) }, globals: instances.map(i => sigs.globals.filter(g => g.mutable).map(g => ({ index: g.index, type: g.type, words: L.valueWords(g.type, i.exports['__wrg' + g.index].value) }))) });
    if (b < 4) instances.forEach(i => i.exports.run());
  }
  rec.finish();
  const log = fs.readFileSync(file);
  const libraries = ['wasm-sigs.js', 'log-format.js', 'replay-core.js'].map(n => fs.readFileSync(path.join(__dirname, '../tools/wasm-replay', n), 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
  const config = { engine: 'v8', wasm: 'fixture.wasm', log: 'fixture.warp', start: 2, end: 4, engineVersion: 'fixture-engine' };
  function run(endpoints, engineVersion = 'fixture-engine') {
    const output = []; let command = 'continue';
    vm.runInNewContext(P.shellSource({ ...config, endpoints }, libraries), {
      WebAssembly, Uint8Array, Uint32Array, Float32Array, Float64Array, BigInt,
      version: () => engineVersion, readbuffer: p => p.endsWith('.wasm') ? wasm : log,
      print: line => { output.push(line); command = line.startsWith('WARP-PROFILE-READY ') ? 'observe' : 'continue'; }, readline: () => command
    });
    return output;
  }
  const marks = run().filter(l => l.startsWith('WARP-PROFILE-MARK ')).map(l => JSON.parse(l.slice(18)));
  expected.forEach((e, i) => { e.counts = marks[i].counts; });
  const output = run(expected);
  assert.equal(output.filter(l => l.startsWith('WARP-PROFILE-READY ')).length, 2);
  const observed = output.filter(l => l.startsWith('WARP-PROFILE-MARK ')).map(l => JSON.parse(l.slice(18)).observer);
  assert.deepEqual(observed, expected);
  assert.equal(JSON.parse(output.at(-1).slice(12)).hashMode, 'full');
  // Each endpoint independently rejects changes, including the final memory
  // word and the last global in the second actual instance.
  for (const endpoint of [0, 1]) {
    for (const mutate of [e => e.memory.hash[0] ^= 1, e => e.memory.bytes -= 4,
      e => e.globals[1].at(-1).words[1] ^= 1, e => e.globals.pop(),
      e => e.globals[1].pop(), e => e.counts.xcalls++]) {
      const bad = structuredClone(expected); mutate(bad[endpoint]);
      assert.throws(() => run(bad), /endpoint:/);
    }
  }
  assert.throws(() => run(expected, 'wrong-engine'), /engine version mismatch/);
  // Exact official-format SM labels require bound ranges; a bare label, wrong
  // module, duplicate range or an out-of-range IP never acquires attribution.
  const namedBytes = Buffer.from(compile('(func $private_probe (result i32) (i32.const 7))', new Map(), { mode: 'production', nameSection: 'exact-name-fixture' }).wasmBinary);
  const namedMap = P.moduleMap(namedBytes);
  assert(namedMap.functions.some(f => f.declaredName === 'private_probe' && f.names.includes('private_probe')));
  assert(!P.moduleMap(wasm).functions.some(f => f.names.includes('private_probe')));
  const map = P.moduleMap(wasm), f = map.functions.find(f => f.names.includes('run'));
  const symbol = `Wasm: /fixture.js line 4 > WebAssembly.Module: Function probe.run [optimized] (WASM:${f.index})`;
  const name = Buffer.from(symbol + '\0'), code = Buffer.from([0x90, 0xc3]);
  const dump = Buffer.alloc(40 + 56 + name.length + code.length);
  dump.writeUInt32LE(0x4a695444); dump.writeUInt32LE(1, 4); dump.writeUInt32LE(40, 8); dump.writeUInt32LE(62, 12); dump.writeUInt32LE(17, 20);
  dump.writeUInt32LE(56 + name.length + code.length, 44); dump.writeUInt32LE(17, 56); dump.writeUInt32LE(17, 60);
  dump.writeBigUInt64LE(0x1000n, 72); dump.writeBigUInt64LE(2n, 80); name.copy(dump, 96); code.copy(dump, 96 + name.length);
  const parsed = P.parseJitdump(dump), elf = 'a'.repeat(64);
  const binding = { engine: 'sm', tier: 'optimized', pid: 17, moduleSha256: map.moduleSha256, executableSha256: elf, observedExecutableSha256: elf, creationSite: '/fixture.js line 4 > WebAssembly.Module' };
  const ranges = P.bindSmRanges(parsed, map, binding, '1000-2000 r-xs 0000 00:00 0');
  assert.equal(ranges.length, 1);
  const sample = ip => `js 17/17 1.0: 40 cpu-clock:u: ${ip} [unknown] ([unknown])`;
  assert.equal(P.decodeSamples(sample('1001'), map, 17, ranges).rows[0].category, 'wasm');
  // perf script separates a parenthesized DSO from symbols which can themselves
  // contain parentheses (SM's exact WASM index, or C++ function arguments).
  const namedSample = (label, dso = '/fixture/jitted-17-1.so') => `js 17/17 1.0: 40 cpu-clock:u: 1001 ${label} (${dso})`;
  for (const dso of ['/fixture/jitted-17-1.so', '/fixture/lib (copy).so (deleted)']) {
    const decoded = P.decodeSamples(namedSample(symbol, dso), map, 17, ranges);
    assert.equal(decoded.rows[0].category, 'wasm');
    assert.equal(decoded.rows[0].symbol, symbol);
    assert.equal(decoded.rows[0].period, 40);
  }
  const cpp = 'js::wasm::Instance::memFillShared_m32(js::wasm::Instance*, unsigned int)';
  assert.equal(P.decodeSamples(namedSample(cpp), map, 17, ranges).rows[0].symbol, cpp);
  // Preserving the label must not admit unbound or contradictory symbols.
  assert.notEqual(P.decodeSamples(namedSample(symbol), map, 17, []).rows[0].category, 'wasm');
  assert.notEqual(P.decodeSamples(namedSample(symbol.replace('(WASM:', '(WASM:9')), map, 17, ranges).rows[0].category, 'wasm');
  for (const bad of [[], [...ranges, ...ranges], [{ ...ranges[0], moduleSha256: 'wrong' }], [{ ...ranges[0], end: 0x1001n }]]) assert.equal(P.decodeSamples(sample('1001'), map, 17, bad).rows[0].category, 'unattributed');
  assert.notEqual(P.decodeSamples(`js 17/17 1.0: 40 cpu-clock:u: 1001 ${symbol} (jit.so)`, map, 17).rows[0].category, 'wasm');
  for (const change of [{ engine: 'v8' }, { tier: 'baseline' }, { moduleSha256: 'wrong' }, { observedExecutableSha256: 'wrong' }, { pid: 99 }]) assert.throws(() => P.bindSmRanges(parsed, map, { ...binding, ...change }, '1000-2000 r-xp 0 00:00 0'), /identity|PID/);
  assert.throws(() => P.bindSmRanges(parsed, map, binding, '2000-3000 r-xp 0 00:00 0'), /range/);
  assert.equal(P.bindSmRanges(parsed, map, { ...binding, creationSite: '/wrong' }, '1000-2000 r-xp 0 00:00 0').length, 0);
  assert.throws(() => P.parseJitdump(dump.subarray(0, -1)), /truncated/);
  assert.equal(P.parseJitdump(dump.subarray(0, -1), { allowPartial: true }).records.length, 0);
  const corrupt = Buffer.from(dump); corrupt.writeUInt32LE(39, 8); assert.throws(() => P.parseJitdump(corrupt), /header size/);
  console.log('PASS both-endpoint actual memory/all-instance raw globals, 12 endpoint negatives, engine identity, exact SM label/range binding, malformed/partial jitdump');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
