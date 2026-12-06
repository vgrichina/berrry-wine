'use strict';
// Authored synthetic identities/capacities only. No engines, allocation, files,
// network, retained runs, or changes to collector/native/endpoint schemas.
const assert = require('node:assert/strict');
const { planProfileStorage, checkStorageWrite, OWNER_FLOOR_BYTES, PACKER_GUARD_BYTES } = require('../tools/wasm-replay-profile-storage.cjs');
const F = OWNER_FLOOR_BYTES, G = PACKER_GUARD_BYTES;
function fixture() {
  return {
    version: 1,
    inputs: [
      { path: '/inputs/module.wasm', bytes: 10000, sha256: 'a'.repeat(64) },
      { path: '/inputs/game.warp', bytes: 20000, sha256: 'b'.repeat(64) },
    ],
    trials: ['lf2-v8', 'lf2-sm', 'sol-v8', 'sol-sm'].map(id => ({ id, inputPaths: ['/inputs/module.wasm', '/inputs/game.warp'] })),
    remote: { destination: 'remote:/capture', availableBytes: 4000000000, floorBytes: F,
      captureMaxBytes: 1000000000, packMaxBytes: 50000000, metadataMaxBytes: 2000000, writeOverheadBytes: 4096 },
    local: { destination: 'local:/results', availableBytes: F + 6000000, floorBytes: F,
      retrievalCapBytes: 4000000, metadataMaxBytes: 1000000, writeOverheadBytes: 4096 },
    archive: { path: 'all-trials.wce', estimateBytes: 10893247 },
  };
}
function verified(c, n) {
  c.packed = { verified: true, path: c.archive.path, bytes: n, sha256: 'c'.repeat(64),
    batchIdentitySha256: planProfileStorage(c).batchIdentitySha256 };
  return c;
}
let cases = 0;
function test(name, fn) { fn(); cases++; console.log('ok ' + name); }

test('remote capture/packing and local compressed retrieval use separate floors and budgets', () => {
  const c = fixture(), before = JSON.stringify(c), p = planProfileStorage(c);
  assert.equal(JSON.stringify(c), before, 'pure: config remains unchanged');
  assert.equal(p.remote.canCaptureAndPack, true);
  assert.equal(p.remote.budget.floorBytes, G, 'unchanged packer default on remote');
  assert.equal(p.remote.budget.requiredAvailableBytes, G + 30000 + 1000000000 + 50000000 + 2000000 + 4096);
  assert.equal(p.local.capBudget.requiredAvailableBytes, F + 4000000 + 1000000 + 4096);
  assert.equal(p.local.canReserveRetrievalCap, true);
  assert.equal(p.local.rawCopyBytes, 0); assert.equal(p.local.stagingCopyBytes, 0);
  c.remote.availableBytes = p.remote.budget.requiredAvailableBytes - 1;
  const refused = planProfileStorage(c);
  assert.equal(refused.remote.canCaptureAndPack, false);
  assert.equal(refused.local.canReserveRetrievalCap, true);
  c.remote.availableBytes++; assert.equal(planProfileStorage(c).remote.canCaptureAndPack, true);
  c.remote.floorBytes = G + 1; assert.equal(planProfileStorage(c).remote.canCaptureAndPack, false);
});

test('one shared batch is not four per-profile archive estimates or four input copies', () => {
  const c = fixture(), p = planProfileStorage(c);
  assert.equal(p.trials.length, 4); assert.equal(p.archive.count, 1);
  assert.equal(p.knownInputBytes, 30000); assert.equal(p.remote.inputTransferBytes, 30000);
  assert.equal(p.archive.estimateBytes, 10893247);
  c.archive.estimateBytes *= 4;
  assert.deepEqual(planProfileStorage(c).local, p.local);
  assert.deepEqual(planProfileStorage(c).remote, p.remote);
  delete c.archive.estimateBytes;
  assert.equal(planProfileStorage(c).archive.estimateBytes, null);
  assert.deepEqual(planProfileStorage(c).local, p.local);
  c.remote.existingInputPaths = ['/inputs/module.wasm'];
  assert.equal(planProfileStorage(c).remote.inputTransferBytes, 20000);
  c.remote.existingInputPaths.push('/unverified-input');
  assert.throws(() => planProfileStorage(c), /existingInputPaths/);
});

test('unknown size stays unknown with explicit hard cap and fail-closed retrieval', () => {
  const c = fixture(), p = planProfileStorage(c);
  assert.equal(p.archive.actualPackedBytes, null); assert.equal(p.archive.packedSha256, null);
  assert.equal(p.archive.estimateIsAdmissionCriterion, false);
  assert.equal(p.local.canRetrieve, false);
  assert.equal(p.local.retrievalReason, 'unknown-actual-packed-size');
  c.archive.estimateBytes = 1;
  assert.equal(planProfileStorage(c).local.canRetrieve, false);
  delete c.local.retrievalCapBytes;
  assert.throws(() => planProfileStorage(c), /retrievalCapBytes/);
});

test('verified actual size admits only matching batch/path/identity within hard cap', () => {
  const c = verified(fixture(), 3000000), p = planProfileStorage(c);
  assert.equal(p.archive.actualPackedBytes, 3000000);
  assert.equal(p.local.actualBudget.requiredAvailableBytes, F + 3000000 + 1000000 + 4096);
  assert.equal(p.local.canRetrieve, true);
  c.packed.bytes = c.local.retrievalCapBytes; assert.equal(planProfileStorage(c).local.canRetrieve, true);
  c.packed.bytes++; assert.equal(planProfileStorage(c).local.retrievalReason, 'retrieval-cap-exceeded');
  for (const [key, value] of [['verified', false], ['batchIdentitySha256', 'd'.repeat(64)], ['sha256', 'bad'], ['path', 'other.wce']]) {
    const bad = structuredClone(c); bad.packed[key] = value;
    assert.throws(() => planProfileStorage(bad), /verified packed batch identity/);
  }
  c.inputs[0].bytes++;
  assert.throws(() => planProfileStorage(c), /verified packed batch identity/);
});

test('actual-size floor test is independent of larger cap reservation and remote future work', () => {
  const c = verified(fixture(), 3000000);
  c.local.retrievalCapBytes = 9000000; c.remote.availableBytes = F;
  const p = planProfileStorage(c);
  assert.equal(p.local.canReserveRetrievalCap, false);
  assert.equal(p.remote.canCaptureAndPack, false);
  assert.equal(p.local.canRetrieve, true, 'closed archive needs only verified actual bytes');
  c.local.availableBytes = p.local.actualBudget.requiredAvailableBytes - 1;
  assert.equal(planProfileStorage(c).local.retrievalReason, 'local-floor-refusal');
  c.local.availableBytes++; assert.equal(planProfileStorage(c).local.canRetrieve, true);
});

test('write overhead, metadata and owner floor cannot be omitted from admission', () => {
  const c = fixture(); c.local.availableBytes = F + c.local.retrievalCapBytes;
  assert.equal(planProfileStorage(c).local.canReserveRetrievalCap, false);
  c.local.availableBytes += c.local.metadataMaxBytes + c.local.writeOverheadBytes;
  assert.equal(planProfileStorage(c).local.canReserveRetrievalCap, true);
  for (const side of ['remote', 'local']) {
    for (const [key, value] of [['floorBytes', F - 1], ['writeOverheadBytes', 4095], ['metadataMaxBytes', undefined], ['availableBytes', -1]]) {
      const bad = fixture(); bad[side][key] = value;
      assert.throws(() => planProfileStorage(bad), /invalid/);
    }
  }
  const request = { availableBytes: F + 4196, floorBytes: F, bytes: 100, writeOverheadBytes: 4096 };
  assert.equal(checkStorageWrite(request).allowed, true);
  request.availableBytes--; assert.equal(checkStorageWrite(request).allowed, false);
  request.availableBytes = F - 1; request.bytes = 0;
  assert.equal(checkStorageWrite(request).allowed, false);
});

test('safe integer overflow and nonfinite/negative/fractional bounds fail closed', () => {
  for (const invalid of [NaN, Infinity, -1, 0.1, Number.MAX_SAFE_INTEGER + 1, '100']) {
    const c = fixture(); c.local.retrievalCapBytes = invalid;
    assert.throws(() => planProfileStorage(c), /invalid/);
  }
  for (const change of [
    c => { c.inputs[0].bytes = Number.MAX_SAFE_INTEGER; },
    c => { c.remote.captureMaxBytes = Number.MAX_SAFE_INTEGER; },
    c => { c.local.retrievalCapBytes = Number.MAX_SAFE_INTEGER; },
    c => { c.local.floorBytes = Number.MAX_SAFE_INTEGER; },
    c => { c.local.writeOverheadBytes = Number.MAX_SAFE_INTEGER; },
  ]) { const c = fixture(); change(c); assert.throws(() => planProfileStorage(c), /overflow/); }
  const c = fixture(); c.remote.packMaxBytes = 100000001;
  assert.throws(() => planProfileStorage(c), /packer limit/);
  const big = verified(fixture(), 3000000); big.packed.bytes = 50000001;
  assert.throws(() => planProfileStorage(big), /remote pack cap/);
});

test('explicit paths/identities and deterministic trial binding prevent accidental omissions', () => {
  const c = fixture(), p = planProfileStorage(c);
  c.trials.reverse(); c.inputs.reverse(); c.trials.forEach(t => t.inputPaths.reverse());
  assert.deepEqual(planProfileStorage(c), p);
  for (const change of [
    c => { c.inputs.push(c.inputs[0]); },
    c => { c.inputs[0].path = '/inputs/../alias'; },
    c => { c.inputs[0].sha256 = 'bad'; },
    c => { c.trials[0].inputPaths.push('/unknown'); },
    c => { c.trials.forEach(t => { t.inputPaths = ['/inputs/module.wasm']; }); },
    c => { c.trials[1].id = c.trials[0].id; },
    c => { c.local.destination = c.remote.destination; },
  ]) { const c = fixture(); change(c); assert.throws(() => planProfileStorage(c)); }
});

console.log(JSON.stringify({ ok: true, cases, syntheticOnly: true, engineRuns: 0, remoteAllocations: 0 }));
