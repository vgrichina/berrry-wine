'use strict';
// Production parser, evaluator and CLI closures; no guest/module/run artifacts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ValueProbe, parseSpec, parseRecordLimit } = require('../lib/value-probe');
const source = fs.readFileSync(require.resolve('./run.js'), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + ': ' + e.stack); }
}
function span(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a && source.indexOf(start, a + 1) < 0, start);
  return source.slice(a, b);
}
function fixture(recordLimit = 0, firstSlot = 0) {
  const memory = { buffer: new ArrayBuffer(4096) };
  const regs = { eax: 256, ecx: 7, edx: 0x17, ebx: 0, esp: 512, ebp: 0, esi: 0, edi: 0, eip: 0x40 };
  let reads = 0;
  const e = { set_count() {}, set_count_probe_mask() {}, win16_seg_base: () => 256, win16_seg_limit: () => 32 };
  for (const r of Object.keys(regs)) e['get_' + r] = () => regs[r];
  const f = { memory, regs, e, g2w: a => { reads++; return a < 4096 ? a : 0xf0; }, reads: () => reads };
  f.probe = new ValueProbe({ exports: e, memory, g2w: f.g2w, recordLimit, firstSlot });
  f.put = n => new DataView(memory.buffer).setUint32(256, n, true);
  return f;
}
const invalidAddresses = ['', ' ', 'junk', 'NaN', 'Infinity', '0x', '0X',
  '40junk', '0x40g', '40 1', '40\n1', '+40', '-40', '-1', '+0x40', '-0',
  '40.5', '0x40.5', '.40', '40e+1', '40_00', '0o100',
  '100000000', '0x100000040', 'fffffffff', '20000000000001', 'f'.repeat(300)];
const validAddresses = [['0', 0], ['0x0', 0], ['000000000000', 0], ['40', 0x40],
  ['0x40', 0x40], ['0XAbCd', 0xabcd], ['ffffffff', 0xffffffff],
  ['0xFFFFFFFF', 0xffffffff], ['00000000040', 0x40], [' \t0x40\n', 0x40],
  ['10', 0x10], ['1e2', 0x1e2], ['0b', 0xb], ['0b100', 0xb100]];
// 0b100 is itself all hexadecimal digits: it is valid bare hex, not binary.
for (const address of invalidAddresses) test(`reject whole out-of-range/malformed address ${JSON.stringify(address)}`, () => {
  assert.throws(() => parseSpec(address + '@eax'), /value-probe: ADDR/);
  for (const recordLimit of [0, 2]) {
    const f = fixture(recordLimit); const calls = [];
    f.e.set_count = (...a) => calls.push(a); f.e.set_count_probe_mask = n => calls.push(n);
    assert.throws(() => f.probe.arm(address + '@eax'), /value-probe: ADDR/);
    assert.deepEqual(calls, [], 'invalid address never reaches count exports');
    assert.deepEqual(f.probe.report().probes, []);
  }
});
for (const [address, expected] of validAddresses) test(`preserve hexadecimal address ${JSON.stringify(address)}`, () => {
  assert.equal(parseSpec(address + '@eax').addr, expected);
  const f = fixture(2, 3); const counts = [];
  f.e.set_count = (...a) => counts.push(a);
  f.probe.arm(address + '@eax');
  assert.deepEqual(counts, [[3, expected]]);
  assert.equal(f.probe.report().probes[0].addr, '0x' + expected.toString(16));
});
test('invalid later address cannot partially install or replace existing probes', () => {
  for (const recordLimit of [0, 2]) for (const asArray of [false, true]) {
    const f = fixture(recordLimit, 2); const calls = [];
    f.e.set_count = (...a) => calls.push(['count', ...a]);
    f.e.set_count_probe_mask = n => calls.push(['mask', n]);
    const specs = ['40@eax', '100000080@eax'];
    const input = asArray ? specs : specs.join(';');
    assert.throws(() => f.probe.arm(input), /value-probe: ADDR/);
    assert.deepEqual(calls, []);
    f.probe.arm('80@ecx'); f.probe.onTag(-258);
    const before = f.probe.report(); calls.length = 0;
    assert.throws(() => f.probe.arm(input), /value-probe: ADDR/);
    assert.deepEqual(calls, []); assert.deepEqual(f.probe.report(), before);
    f.probe.onTag(-258);
    assert.equal(f.probe.report().probes[0].hits, 2, 'old probe stays usable');
  }
});
test('ordered repeated interleaved tuples retain independent site/EIP identity', () => {
  const f = fixture(5, 2); f.put(42);
  f.probe.arm('40@[eax]|ecx;80@[edx:0]');
  for (const [slot, pc] of [[2, 0x40], [3, 0x80], [2, 0x40]]) {
    f.regs.eip = pc; assert.equal(f.probe.onTag(-256 - slot), true);
  }
  const s = f.probe.recording();
  assert.deepEqual(s.records.map(r => [r.sequence, r.generation, r.probe, r.slot, r.addr, r.eip]),
    [[1, 1, 0, 2, '0x40', 0x40], [2, 1, 1, 3, '0x80', 0x80], [3, 1, 0, 2, '0x40', 0x40]]);
  assert.deepEqual(s.records.map(r => r.values[0]), Array(3).fill({ status: 'ok', value: 42 }));
  assert.deepEqual(f.probe.report().probes.map(p => p.hist), [{ '2a,7': 2 }, { '2a': 1 }]);
  assert.equal(f.reads(), 12, 'exactly the existing three DWORD evaluations');
  f.put(99); f.regs.ecx = 100;
  assert.equal(f.probe.recording().records[0].values[0].value, 42);
  s.records[0].values[0].value = 123; s.records[0].spec = 'mutated'; s.records.length = 0;
  assert.equal(f.probe.recording().records[0].values[0].value, 42);
  assert.equal(f.probe.recording().records[0].spec, '40@[eax]|ecx');
});
test('unknowns and nonfinite f64 values survive JSON explicitly', () => {
  const f = fixture(3); f.probe.arm('40@[0x9000]|[edx:32]|d[256]');
  new DataView(f.memory.buffer).setFloat64(256, Infinity, true); f.probe.onTag(-256);
  assert.deepEqual(JSON.parse(JSON.stringify(f.probe.recording())).records[0].values,
    [{ status: 'unreadable', value: null }, { status: 'unreadable', value: null }, { status: 'non-finite', value: 'Infinity' }]);
  assert.deepEqual(f.probe.report().probes[0].hist, { '?,?,Infinity': 1 });
});
test('cap covers all probes and survives reset/disarm/rearm; histograms reset normally', () => {
  const f = fixture(3); f.probe.arm('40@ecx;80@ecx');
  f.probe.onTag(-256); f.probe.reset(); f.probe.onTag(-257);
  f.probe.disarm(); f.probe.arm('a0@eax'); f.probe.onTag(-256);
  for (let i = 0; i < 7; i++) f.probe.onTag(-256);
  const s = f.probe.recording();
  assert.deepEqual(s.records.map(r => [r.sequence, r.generation, r.addr]), [[1, 1, '0x40'], [2, 2, '0x80'], [3, 3, '0xa0']]);
  assert.equal(s.limit, 3); assert.equal(s.observed, 10); assert.equal(s.suppressed, 7);
  assert.equal(s.generation, 3); assert.equal(f.probe.report().probes[0].hits, 8);
  f.probe.reset(); f.probe.arm('40@ecx'); f.probe.onTag(-256);
  assert.equal(f.probe.recording().records.length, 3); assert.equal(f.probe.recording().suppressed, 8);
  assert.equal(f.probe.onTag(-1), false); assert.equal(f.probe.onTag(-271), true);
  assert.equal(f.probe.recording().observed, 11, 'unowned slots are not observations');
});
test('default report/output and read count match legacy histogram shape exactly', () => {
  const f = fixture(); f.put(42); f.probe.arm('40@[eax]'); f.probe.onTag(-256); f.probe.onTag(-256);
  assert.equal(f.probe.recording ? f.probe.recording() : null, null);
  assert.equal(JSON.stringify(f.probe.report()), '{"probes":[{"spec":"40@[eax]","addr":"0x40","slot":0,"hits":2,"distinct":1,"hist":{"2a":2}}]}');
  assert.equal(f.reads(), 8);
  // Capture production write() without creating a retained-run dependency.
  const write = fs.writeFileSync; let payload;
  try {
    fs.writeFileSync = (file, data) => { assert.equal(file, 'test-output.json'); payload = data; };
    assert.equal(f.probe.write('test-output.json'), 'test-output.json: 40@[eax] hits=2 distinct=1');
  } finally { fs.writeFileSync = write; }
  assert.equal(payload, JSON.stringify(f.probe.report()));
});
test('ordered metadata limits reject excess without truncating accepted expressions', () => {
  const f = fixture(1);
  assert.throws(() => f.probe.arm('40@' + '1|'.repeat(32) + '1'), /value-probe.*32/);
  assert.throws(() => f.probe.arm('40@' + ' '.repeat(4096) + 'eax'), /value-probe.*4096/);
  assert.throws(() => f.probe.arm('40@' + '1+'.repeat(256) + '1'), /value-probe.*512/);
  const long = '40@' + ' '.repeat(4096) + 'eax';
  fixture().probe.arm(long); // opt-in limits do not narrow legacy expressions
  f.probe.arm('40@w[edx:eax-256]|[[esp]+4]|eax+2*3'); f.probe.onTag(-256);
  assert.equal(f.probe.recording().records[0].values[2].value, 774);
});
test('strict cap parser accepts endpoints and rejects missing/fractional/overflow forms', () => {
  for (const [raw, n] of [['1', 1], ['256', 256]]) assert.equal(parseRecordLimit(raw), n);
  for (const raw of [undefined, null, '', '0', '-1', '+1', '257', '99999999999999999999999999', '1.5', '1e2', 'Infinity', 'NaN', ' 2', '2 ', '01', '0x10', '2junk'])
    assert.throws(() => parseRecordLimit(raw), /value-probe-records/);
  for (const n of [-1, 1.5, 257, Infinity, NaN]) assert.throws(() => fixture(n), /value-probe-records/);
});
const early = () => span('const fs = require(', '// This launch-local digest');
function options(args) {
  const context = { require, process: { argv: ['node', 'run.js', ...args], env: {} }, console };
  vm.runInNewContext(early() + '\nglobalThis.cap = VALUE_PROBE_RECORDS;', context);
  return context.cap;
}
test('actual early CLI option parser rejects before any guest bootstrap import', () => {
  assert.equal(options([]), 0); assert.equal(options(['--value-probe-records=1']), 1);
  assert.equal(options(['--value-probe-records=256']), 256);
  for (const arg of ['--value-probe-records', '--value-probe-records=', '--value-probe-records=0', '--value-probe-records=257', '--value-probe-records=1.5', '--value-probe-records=99999999999999999'])
    assert.throws(() => options([arg]), /value-probe-records/);
  assert.throws(() => options(['--value-probe-records=2', '--value-probe-records=3']), /value-probe-records/);
  assert(source.indexOf('const VALUE_PROBE_RECORDS') < source.indexOf('const memoryChild'));
});
test('actual CLI enable/constructor/onTag/summary wiring uses only main and stays quiet by default', () => {
  const config = span('const VALUE_PROBE_SPEC =', '\nlet valueProbeImpl');
  const arm = span('    if (VALUE_PROBE_ON && batch === 0', '    if (PRESENT_FRAMES)');
  const hook = span('  if (VALUE_PROBE_ON) {\n    const priorEip', '  if (serviceClock)');
  const summary = span('  if (valueProbeImpl && VALUE_PROBE_RECORDS)', '  // The Delphi helper fold');
  for (const cap of [0, 2]) {
    const f = fixture(); const logs = [], forwarded = [];
    const c = { VALUE_PROBE_RECORDS: cap, getArg: (n, d) => d, hasFlag: () => false,
      batch: 0, countAddrs: [], instance: { exports: f.e }, memory: f.memory, g2w: f.g2w,
      require, h: { log_eip: n => forwarded.push(n) }, console: { log: s => logs.push(s) } };
    vm.runInNewContext(config + '\nlet valueProbeImpl = null;\n' + arm + hook, c);
    if (cap) { c.valueProbe.arm('40@ecx'); c.h.log_eip(-256); }
    c.h.log_eip(123); assert.deepEqual(forwarded, [123]);
    vm.runInNewContext(summary, c);
    assert.equal(logs.length, cap ? 1 : 0);
    if (cap) {
      const report = JSON.parse(logs[0].slice('[value-probe-records] '.length));
      assert.equal(report.limit, 2); assert.equal(report.records[0].values[0].value, 7);
      assert.equal(c.valueProbe.report().recording.observed, 1);
    }
  }
});
test('actual CLI config/arming closures reject invalid addresses before slot writes', () => {
  const config = span('const VALUE_PROBE_SPEC =', '\nlet valueProbeImpl');
  const arm = span('    if (VALUE_PROBE_ON && batch === 0', '    if (PRESENT_FRAMES)');
  for (const cap of [0, 2]) for (const address of [...invalidAddresses, ...validAddresses.map(([a]) => a)]) {
    const f = fixture(); const calls = [], logs = [];
    f.e.set_count = (...a) => calls.push(['count', ...a]);
    f.e.set_count_probe_mask = n => calls.push(['mask', n]);
    const c = { VALUE_PROBE_RECORDS: cap, getArg: (n, d) => n === 'value-probe' ? address + '@eax' : d,
      hasFlag: () => false, batch: 0, countAddrs: [], instance: { exports: f.e },
      memory: f.memory, g2w: f.g2w, require, console: { log: s => logs.push(s) } };
    const run = () => vm.runInNewContext(config + '\nlet valueProbeImpl = null;\n' + arm, c);
    if (invalidAddresses.includes(address)) {
      assert.throws(run, /value-probe: ADDR/); assert.deepEqual(calls, []); assert.deepEqual(logs, []);
    } else {
      run(); assert.deepEqual(calls, [['count', 0, parseSpec(address + '@eax').addr], ['mask', 1]]);
      assert.equal(logs.length, 1);
    }
  }
});
console.log(`ValueProbe ordered checks: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
