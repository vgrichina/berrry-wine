'use strict';
// Authored JS memory and exports drive the ACTUAL maintained producer.
// No guest, module, game, retained run dependency or fabricated producer schema.
const assert = require('node:assert/strict');
const { ValueProbe } = require('../lib/value-probe');
const { consumeReadinessRecords } = require('../tools/ut-readiness-records.cjs');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
const clone = x => JSON.parse(JSON.stringify(x));
function fixture(limit = 256, prefix = '', firstSlot = 0) {
  const memory = { buffer: new ArrayBuffer(16384) };
  const regs = { eax: 0x900, edx: 0xa00, esi: 0x400, ebx: 0x700, edi: 0x608,
    esp: 0x300, ebp: 0, ecx: 0, eip: 0x40 };
  const e = { set_count() {}, set_count_probe_mask() {} };
  for (const r of Object.keys(regs)) e['get_' + r] = () => regs[r];
  const unreadable = new Set();
  const probe = new ValueProbe({ exports: e, memory, g2w: a => unreadable.has(a) ? 0xf0 : a, recordLimit: limit, firstSlot });
  const specs = [
    '40@eax|edx|esi',
    '80@esi|[esi+4]|[esi+8]|ebx|[ebx+0x48]|[ebx+0x5c]|edi|[edi]|[esp+0x14]',
    'c0@esi|[esi+4]|[esi+8]|ebx|[ebx+0x48]|[ebx+0x5c]|edi|[edi]',
  ].map(spec => prefix + spec);
  probe.arm(specs);
  const config = { generation: 1, expected: { function: 0x900, state: 0xa00, object: 0x600, property: 0x700 },
    roles: Object.fromEntries(['selection', 'before', 'after'].map((role, i) => [role, { spec: specs[i], slot: firstSlot + i, probe: i }])) };
  const put = (address, value) => new DataView(memory.buffer).setUint32(address, value, true);
  put(0x404, 0x900); put(0x408, 0x600); put(0x748, 8); put(0x75c, 0x80000000);
  put(0x608, 0x105); put(0x314, 1);
  const hit = (role, frame = 0x400) => {
    const i = ['selection', 'before', 'after'].indexOf(role);
    regs.eip = [0x40, 0x80, 0xc0][i];
    regs.esi = role === 'selection' ? 0x600 : frame;
    probe.onTag(-256 - firstSlot - i);
  };
  const sequence = (after = 0x80000105) => { hit('selection'); hit('before'); put(0x608, after); hit('after'); };
  return { probe, config, regs, put, hit, sequence, unreadable,
    consume: () => consumeReadinessRecords(probe.report(), config) };
}
const candidate = f => f.consume().candidates[0];
test('positive candidate copies full producer tuples with unsigned high-bit mask and preserves unknown proof', () => {
  const f = fixture(); f.sequence(); const r = f.consume();
  assert.equal(r.candidates.length, 1); assert.equal(r.candidates[0].status, 'paired-candidate');
  assert.deepEqual(r.candidates[0].selectionIndices, [0]);
  assert.deepEqual(r.candidates[0].checks, { expectedAfter: 0x80000105, trueBitAfter: true,
    neighborsPreserved: true, matchesTrueAssignment: true, unchanged: false });
  assert(r.observations.every(o => o.status === 'paired-candidate'));
  for (const key of ['status', 'invocationPairing', 'storeExecuted', 'timer', 'countdown', 'guestExecutionQualification']) assert.equal(r[key], 'UNKNOWN');
  assert.match(r.missingPremises.join(' '), /invocation pairing cannot be justified/);
  assert.deepEqual(consumeReadinessRecords(f.probe.recording(), f.config), r);
  const snapshot = clone(r); f.put(0x608, 0); f.regs.eax = 0;
  assert.deepEqual(r, snapshot); r.observations[0].record.values[0].value = 1;
  assert.equal(f.probe.recording().records[0].values[0].value, 0x900);
});
test('unchanged already-true bit remains only a candidate, no particular-store proof', () => {
  const f = fixture(); f.put(0x608, 0x80000105); f.sequence();
  assert.equal(candidate(f).status, 'paired-candidate'); assert.equal(candidate(f).checks.unchanged, true);
  assert.equal(candidate(f).storeExecuted, 'UNKNOWN');
});
test('changed neighboring bit and missing true bit fail independent arithmetic checks', () => {
  const f = fixture(); f.sequence(0x80000107);
  assert.equal(candidate(f).status, 'UNKNOWN'); assert.equal(candidate(f).checks.trueBitAfter, true);
  assert.equal(candidate(f).checks.neighborsPreserved, false);
  const g = fixture(); g.sequence(0x105); assert.equal(candidate(g).checks.trueBitAfter, false);
  assert.equal(candidate(g).checks.neighborsPreserved, true); assert.equal(candidate(g).status, 'UNKNOWN');
});
test('overflow and missing before/after/selection stay explicit with retained prefix', () => {
  const f = fixture(2); f.sequence(); const r = f.consume();
  assert.equal(r.observations.length, 2); assert.equal(candidate(f).afterIndex, null);
  assert.match(r.issues.join(' '), /suppressed/);
  const g = fixture(3); g.sequence(); g.hit('after');
  assert.equal(candidate(g).status, 'UNKNOWN'); assert.equal(candidate(g).checks.matchesTrueAssignment, true);
  const h = fixture(); h.hit('before'); h.put(0x608, 0x80000105); h.hit('after');
  assert.match(candidate(h).reasons.join(' '), /no prior validated selected/);
  const j = fixture(); j.hit('selection'); j.hit('after');
  assert.equal(j.consume().candidates.length, 0); assert(j.consume().observations.every(o => o.errors.includes('unmatched observation')));
});
test('actual reset and rearm generations never bridge observations or replenish cap', () => {
  for (const operation of ['reset', 'arm']) {
    const f = fixture(); f.hit('selection'); f.hit('before');
    if (operation === 'reset') f.probe.reset(); else f.probe.arm(Object.values(f.config.roles).map(r => r.spec));
    f.put(0x608, 0x80000105); f.hit('after');
    assert.equal(candidate(f).status, 'UNKNOWN'); assert.equal(candidate(f).afterIndex, null);
    assert.match(f.consume().issues.join(' '), /reset\/rearm/);
  }
  const f = fixture(); f.sequence(); f.probe.reset(); assert.equal(candidate(f).status, 'UNKNOWN');
});
test('diagnostics retain distinct suppression counts and final reset/rearm generations', () => {
  const f = fixture(3); f.sequence(); f.hit('after');
  const one = f.consume();
  for (let i = 0; i < 6; i++) f.hit('after');
  const seven = f.consume();
  assert.deepEqual(one.observations, seven.observations);
  assert.deepEqual(one.issues, seven.issues);
  assert.deepEqual(one.recordingMetadata, { limit: 3, observed: 4, suppressed: 1, generation: 1, retained: 3 });
  assert.deepEqual(seven.recordingMetadata, { limit: 3, observed: 10, suppressed: 7, generation: 1, retained: 3 });
  f.probe.reset(); const reset = f.consume();
  f.probe.arm(Object.values(f.config.roles).map(r => r.spec)); const rearmed = f.consume();
  assert.equal(reset.recordingMetadata.generation, 2);
  assert.equal(rearmed.recordingMetadata.generation, 3);
  for (const r of [one, seven, reset, rearmed]) {
    assert.equal(r.candidates[0].status, 'UNKNOWN');
    assert.equal(r.storeExecuted, 'UNKNOWN'); assert.equal(r.guestExecutionQualification, 'UNKNOWN');
  }
});
test('invalid counter evidence is preserved as reported rather than normalized', () => {
  const f = fixture(); f.sequence(); const r = f.probe.recording();
  r.observed = 1; r.suppressed = -2; r.generation = null;
  const out = consumeReadinessRecords(r, f.config);
  assert.deepEqual(out.recordingMetadata, { limit: 256, observed: 1, suppressed: -2, generation: null, retained: 3 });
  assert.equal(out.candidates[0].status, 'UNKNOWN');
  assert.match(out.issues.join(' '), /inconsistent recording/);
  assert.equal(consumeReadinessRecords(null, f.config).recordingMetadata.retained, null);
});
test('producer unreadable source, full DWORD and nested-frame identity loss remain explicit', () => {
  for (const addr of [0x404, 0x408, 0x748, 0x75c, 0x608, 0x314]) {
    const f = fixture(); f.unreadable.add(addr); f.sequence(); const r = f.consume();
    assert.equal(r.candidates[0].status, 'UNKNOWN');
    assert(r.observations.some(o => o.errors.some(e => e.includes('unreadable'))));
    assert(r.observations.some(o => o.record.values.some(v => v.status === 'unreadable')));
  }
});
test('each selected and tuple identity mismatch is rejected from actual evaluated observations', () => {
  for (const field of ['function', 'state', 'object', 'property']) {
    const f = fixture(); f.config.expected[field] += 4; f.sequence();
    assert.equal(candidate(f).status, 'UNKNOWN');
  }
  for (const [addr, value] of [[0x404, 0x904], [0x408, 0x604], [0x748, 12], [0x75c, 0], [0x75c, 3], [0x314, 0]]) {
    const f = fixture(); f.put(addr, value); f.sequence(); assert.equal(candidate(f).status, 'UNKNOWN');
  }
  const f = fixture(); f.hit('selection'); f.hit('before'); f.regs.edi += 4; f.hit('after');
  assert.equal(candidate(f).afterIndex, null);
});
test('destination addition cannot wrap even though flat producer expression arithmetic can', () => {
  const f = fixture(); f.config.expected.object = 0xfffffff8; f.put(0x408, 0xfffffff8);
  f.put(0x748, 0x100); f.regs.edi = 0xf8; f.sequence();
  assert.match(candidate(f).reasons.join(' '), /range wraps/);
});
test('repeated or nested before identities and duplicate selection are ambiguous without fabricated stack tokens', () => {
  for (const nested of [false, true]) {
    const f = fixture(); f.hit('selection'); f.hit('before');
    if (nested) { f.regs.ebx = 0x720; f.put(0x768, 8); f.put(0x77c, 0x80000000); }
    f.hit('before'); f.regs.ebx = 0x700; f.put(0x608, 0x80000105); f.hit('after');
    assert.equal(candidate(f).status, nested ? 'UNKNOWN' : 'ambiguous');
    assert.match(candidate(f).reasons.join(' '), /nested\/interleaved/);
  }
  const f = fixture(); f.hit('selection'); f.sequence(); assert.equal(candidate(f).status, 'ambiguous');
  const g = fixture(); g.sequence(); g.hit('after');
  assert.equal(g.consume().candidates.length, 1);
  assert.equal(g.consume().candidates[0].alternatives.length, 2);
  assert(g.consume().candidates.every(c => c.status === 'ambiguous'));
});
test('distinct nested frames are not stack-paired; unmatched frame remains UNKNOWN', () => {
  const f = fixture(); f.hit('selection'); f.hit('before');
  f.put(0x504, 0x900); f.put(0x508, 0x600); f.hit('before', 0x500);
  f.put(0x608, 0x80000105); f.hit('after');
  assert.equal(candidate(f).status, 'ambiguous');
  assert.equal(f.consume().observations[2].status, 'UNKNOWN');
  assert.match(f.consume().candidates[1].reasons.join(' '), /no later readable/);
});
test('intervening unmatched return or fresh selection cannot silently close an invocation', () => {
  for (const role of ['after', 'selection']) {
    const f = fixture(); f.hit('selection'); f.hit('before');
    f.put(0x504, 0x900); f.put(0x508, 0x600); f.hit(role, 0x500);
    f.put(0x608, 0x80000105); f.hit('after');
    assert.equal(candidate(f).status, 'ambiguous');
    assert.match(candidate(f).reasons.join(' '), /intervening return\/selection/);
    if (role === 'after') assert.equal(f.consume().observations[2].status, 'UNKNOWN');
  }
});
test('transport deletion, duplicates, reorder and altered role metadata cannot produce a qualified candidate', () => {
  const mutations = [
    r => r.records.splice(1, 1), r => r.records.push(clone(r.records[2])),
    r => r.records.reverse(), r => { r.records[2].sequence = 2; },
    r => { r.records[1].slot = 9; }, r => { r.records[1].probe = 9; },
    r => { r.records[1].addr = '0x81'; }, r => { r.records[1].eip++; },
    r => { r.records[1].spec += '|0'; }, r => { r.records[1].values.pop(); },
    r => { r.records[1].values[5] = { status: 'ok', value: -1 }; },
    r => { r.records[2].values[7] = { status: 'non-finite', value: 'Infinity' }; },
    r => { r.records[2].values[7] = { status: 'ok', value: 0x100000000 }; },
  ];
  for (const mutate of mutations) {
    const f = fixture(); f.sequence(); const recording = clone(f.probe.recording()); mutate(recording);
    const r = consumeReadinessRecords(recording, f.config);
    assert(!r.candidates.some(c => c.status === 'paired-candidate'));
    assert(r.issues.length || r.observations.some(o => o.errors.length));
  }
});
test('exact roles validate parser grammar and full destination DWORD rather than partial or masked values', () => {
  const f = fixture(); f.sequence();
  for (const [from, to] of [['[edi]', 'w[edi]'], ['[edi]', '[edi]&1'], ['[ebx+0x48]', '8'], ['[esi+4]', '[esi+8]']]) {
    const c = clone(f.config); c.roles.before.spec = c.roles.before.spec.replace(from, to);
    assert.throws(() => consumeReadinessRecords(f.probe.report(), c), /must observe/);
  }
  const c = clone(f.config); c.roles.after.slot = c.roles.before.slot;
  assert.throws(() => consumeReadinessRecords(f.probe.report(), c), /distinct slots/);
});
test('bounded empty/default/malformed recordings refuse explicitly without silent truncation', () => {
  const f = fixture(); assert.match(f.consume().issues.join(' '), /no retained/);
  for (const r of [null, {}, { records: Array(257).fill(null) }]) {
    const o = consumeReadinessRecords(r, f.config); assert.equal(o.status, 'UNKNOWN'); assert(o.issues.length);
  }
  f.sequence(); const r = f.probe.recording(); r.limit = 257;
  assert.match(consumeReadinessRecords(r, f.config).issues.join(' '), /counters\/budget/);
  const g = fixture(); for (let i = 0; i < 256; i++) g.hit('selection');
  assert.equal(g.consume().observations.length, 256);
});
test('ordinary low-bit mask and changed after identities use actual production reads', () => {
  const f = fixture(); f.put(0x75c, 2); f.sequence(0x107);
  assert.equal(candidate(f).status, 'paired-candidate');
  for (const [address, value] of [[0x404, 0x904], [0x408, 0x604], [0x748, 12], [0x75c, 2]]) {
    const g = fixture(); g.hit('selection'); g.hit('before'); g.put(address, value); g.hit('after');
    assert.equal(candidate(g).afterIndex, null); assert.equal(candidate(g).status, 'UNKNOWN');
  }
});
test('production hex-prefixed site grammar is accepted without weakening exact spec identity', () => {
  for (const prefix of ['0x', '0X']) {
    const f = fixture(256, prefix); f.sequence(); assert.equal(candidate(f).status, 'paired-candidate');
  }
});
test('real producer slots after preceding count slots remain distinct from probe indices', () => {
  const f = fixture(256, '', 5); f.sequence(); assert.equal(candidate(f).status, 'paired-candidate');
  assert.deepEqual(f.consume().observations.map(o => [o.record.slot, o.record.probe]), [[5, 0], [6, 1], [7, 2]]);
});
test('documented after recipe uses a current descriptor and frame-derived destination without preserved EBX/EDI', () => {
  const f = fixture();
  f.config.roles.after.spec = 'c0@esi|[esi+4]|[esi+8]|0x700|[0x700+0x48]|[0x700+0x5c]|[esi+8]+[0x700+0x48]|[[esi+8]+[0x700+0x48]]';
  f.probe.arm(Object.values(f.config.roles).map(r => r.spec)); f.config.generation = 2;
  f.hit('selection'); f.hit('before'); f.put(0x608, 0x80000105);
  f.regs.ebx = 0; f.regs.edi = 0; f.hit('after');
  assert.equal(candidate(f).status, 'paired-candidate');
  assert.equal(f.consume().observations[2].tuple.destination, 0x608);
});
test('CLI consumes a real producer JSON report and config without guest dependencies', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ut-readiness-records-'));
  try {
    const f = fixture(); f.sequence();
    const report = path.join(dir, 'report.json'), config = path.join(dir, 'roles.json');
    fs.writeFileSync(report, JSON.stringify(f.probe.report())); fs.writeFileSync(config, JSON.stringify(f.config));
    const child = spawnSync(process.execPath, [require.resolve('../tools/ut-readiness-records.cjs'), report, config],
      { encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024 });
    assert.equal(child.status, 0, child.stderr); assert.deepEqual(JSON.parse(child.stdout), f.consume());
    const bad = spawnSync(process.execPath, [require.resolve('../tools/ut-readiness-records.cjs')], { encoding: 'utf8', timeout: 5000 });
    assert.equal(bad.status, 1); assert.match(bad.stderr, /usage:/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
console.log(`UT readiness consumer: ${passed} groups passed`);
