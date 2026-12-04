'use strict';
// Finite authored exports and actual CLI closures, manually delivering tags.
// No guest execution or claim that production delivers tags after disarm.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { ValueProbe } = require('../lib/value-probe');
const source = fs.readFileSync(require.resolve('./run.js'), 'utf8');
function span(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a && source.indexOf(start, a + 1) < 0, start);
  return source.slice(a, b);
}
const config = span('const VALUE_PROBE_SPEC =', '\nlet valueProbeImpl');
const arm = span('    if (VALUE_PROBE_ON && batch === 0', '    if (PRESENT_FRAMES)');
const hook = span('  if (VALUE_PROBE_ON) {\n    const priorEip', '  if (serviceClock)');
const summary = span('  if (valueProbeImpl && VALUE_PROBE_RECORDS)', '  // The Delphi helper fold');
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('PASS ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + ': ' + e.stack); }
}
function fixture(consumer, recordLimit) {
  const memory = { buffer: new ArrayBuffer(4096) };
  const regs = { eax: 256, ecx: 7, edx: 0x17, ebx: 0, esp: 512, ebp: 0, esi: 0, edi: 0, eip: 0x40 };
  const reads = { registers: 0, translator: 0, segment: 0, buffer: 0 };
  const exports = {
    set_count: (...args) => writes.push(['count', ...args]),
    set_count_probe_mask: n => writes.push(['mask', n]),
    win16_seg_base: () => { reads.segment++; return 256; },
    win16_seg_limit: () => { reads.segment++; return 16; },
  };
  for (const r of Object.keys(regs)) exports['get_' + r] = () => { reads.registers++; return regs[r]; };
  const writes = [], forwarded = [], logs = [];
  const backing = memory.buffer;
  Object.defineProperty(memory, 'buffer', { get() { reads.buffer++; return backing; } });
  const g2w = n => { reads.translator++; return n; };
  const put = n => new DataView(backing).setUint32(256, n, true);
  let probe, deliver, context;
  if (consumer) {
    context = { VALUE_PROBE_RECORDS: recordLimit, getArg: (n, d) => d,
      hasFlag: n => n === 'value-probe', batch: 0, countAddrs: [1, 2],
      instance: { exports }, memory, g2w, require,
      h: { log_eip: n => forwarded.push(n) }, console: { log: s => logs.push(s) } };
    vm.runInNewContext(config + '\nlet valueProbeImpl = null;\n' + arm + hook, context);
    probe = context.valueProbe;
    deliver = n => context.h.log_eip(n);
  } else {
    probe = new ValueProbe({ exports, memory, g2w, firstSlot: 2, recordLimit });
    deliver = n => probe.onTag(n);
  }
  put(42);
  return { probe, deliver, reads, writes, regs, put, exports, forwarded, logs,
    summary: () => { if (context) vm.runInNewContext(summary, context); } };
}
const spec = '40@[eax]|w[edx:0]|ecx';
for (const consumer of [false, true]) for (const cap of [0, 3]) {
  const label = `${consumer ? 'actual CLI closure' : 'exported API'} cap=${cap}`;
  test(label + ' retains reports and rejects retired tags before any reads', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.arm(spec); f.deliver(-258); p.disarm();
    const retained = p.report(), before = JSON.stringify(retained), reads = { ...f.reads };
    assert.equal(retained.probes[0].hits, 1);
    assert.deepEqual(retained.probes[0].hist, { '2a,2a,7': 1 });
    f.put(99); f.regs.ecx = 8;
    for (const tag of [-258, -258, -259, -256, -271]) f.deliver(tag);
    assert.deepEqual(f.reads, reads, 'retired callbacks must not read registers, segments, translation or memory');
    assert.equal(JSON.stringify(p.report()), before, 'retained observer report and recording budget must stay unchanged');
    assert.equal(JSON.stringify(retained), before, 'previously returned report is a copy');
    f.summary();
    if (consumer && cap) assert.deepEqual(JSON.parse(f.logs[0].slice('[value-probe-records] '.length)), retained.recording);
    assert.deepEqual(f.forwarded, [], 'reserved tags remain consumed');
  });
  test(label + ' disarm is idempotent and retires before parking exports', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.disarm(); assert.deepEqual(f.writes, []);
    p.arm(spec); f.deliver(-258);
    const before = p.report(), reads = { ...f.reads };
    const mask = f.exports.set_count_probe_mask;
    f.exports.set_count_probe_mask = n => { f.deliver(-258); mask(n); };
    p.disarm();
    assert.deepEqual(f.reads, reads, 'a synchronous callback during retirement is also retired');
    assert.deepEqual(p.report(), before);
    assert.deepEqual(f.writes.slice(-2), [['mask', 0], ['count', 2, 0]]);
    const writes = f.writes.length;
    p.disarm(); p.disarm();
    assert.equal(f.writes.length, writes);
    assert.deepEqual(p.report(), before);
  });
  test(label + ' valid rearm samples a new generation without replenishing cap', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.arm(spec); f.deliver(-258); p.disarm();
    const retained = p.report();
    p.arm('80@ecx'); f.regs.eip = 0x80;
    f.deliver(-258); f.deliver(-258); f.deliver(-258);
    assert.equal(p.report().probes[0].hits, 3);
    assert.deepEqual(p.report().probes[0].hist, { '7': 3 });
    assert.equal(retained.probes[0].hits, 1);
    if (cap) {
      const r = p.recording();
      assert.equal(r.generation, 2); assert.equal(r.observed, 4); assert.equal(r.suppressed, 1);
      assert.deepEqual(r.records.map(v => [v.sequence, v.generation, v.addr]), [[1, 1, '0x40'], [2, 2, '0x80'], [3, 2, '0x80']]);
    }
  });
  test(label + ' invalid rearm preserves active or retired state and address validation', () => {
    for (const retired of [false, true]) {
      const f = fixture(consumer, cap), p = f.probe;
      p.arm(spec); f.deliver(-258); if (retired) p.disarm();
      const before = p.report(), writes = f.writes.length, reads = { ...f.reads };
      for (const bad of ['80@ecx;100000040@eax', '40junk@eax', '80@ecx;90@[eax']) {
        assert.throws(() => p.arm(bad), /value-probe/);
        assert.deepEqual(p.report(), before); assert.equal(f.writes.length, writes);
      }
      f.deliver(-258);
      assert.equal(p.report().probes[0].hits, retired ? 1 : 2);
      if (retired) assert.deepEqual(f.reads, reads);
    }
  });
  test(label + ' reset while retired clears histogram without reactivating or clearing recordings', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.arm(spec); f.deliver(-258); p.disarm();
    const recording = p.recording(), writes = f.writes.length, reads = { ...f.reads };
    p.reset(); const reset = p.report(); f.deliver(-258);
    assert.equal(reset.probes[0].hits, 0); assert.deepEqual(reset.probes[0].hist, {});
    assert.deepEqual(p.report(), reset); assert.deepEqual(f.reads, reads); assert.equal(f.writes.length, writes);
    if (cap) {
      assert.equal(reset.recording.generation, 2);
      assert.deepEqual(reset.recording.records, recording.records);
      assert.equal(reset.recording.observed, 1);
    }
    p.arm('80@ecx'); f.deliver(-258);
    if (cap) assert.deepEqual(p.recording().records.map(r => r.generation), [1, 3]);
  });
  test(label + ' normal interleaving, suppression, active reset and tag return contract', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.arm('40@[eax];80@ecx');
    for (const tag of [-258, -259, -258, -259]) f.deliver(tag);
    assert.deepEqual(p.report().probes.map(v => v.hist), [{ '2a': 2 }, { '7': 2 }]);
    assert.equal(f.reads.registers, 36); assert.equal(f.reads.translator, 8);
    if (cap) {
      assert.deepEqual(p.recording().records.map(r => r.slot), [2, 3, 2]);
      assert.equal(p.recording().suppressed, 1);
    }
    p.reset(); f.deliver(-259); assert.deepEqual(p.report().probes.map(v => v.hits), [0, 1]);
    const before = p.report(), reads = { ...f.reads };
    assert.equal(p.onTag(-1), false); assert.equal(p.onTag(-272), false);
    assert.equal(p.onTag(-256), true); assert.deepEqual(p.report(), before); assert.deepEqual(f.reads, reads);
    p.disarm(); assert.equal(p.onTag(-258), true); assert.equal(p.onTag(123), false);
  });
  test(label + ' reused numeric tags carry no old-generation provenance', () => {
    const f = fixture(consumer, cap), p = f.probe;
    p.arm('40@eax'); const savedTag = -258;
    p.disarm(); p.arm('80@ecx'); f.regs.eip = 0x80;
    // Deliberately replay the same number. It is indistinguishable from a new
    // tag and is attributed to the currently armed probe, not filtered as old.
    f.deliver(savedTag);
    assert.deepEqual(p.report().probes[0].hist, { '7': 1 });
    if (cap) assert.equal(p.recording().records[0].generation, 2);
  });
}
console.log(`ValueProbe disarm lifetime checks: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
