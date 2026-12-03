'use strict';

// Authored synthetic memory only: no emulator, module, guest binary or run files.
const assert = require('node:assert/strict');
const { classifyArenaOwnership } = require('../tools/heap-arena-ownership.cjs');

function fixture(allBins = false) {
  const memory = Buffer.alloc(98304);
  const base = 1000000, table = 4096, record = table + 16;
  const sizes = allBins ? Array.from({ length: 31 }, (_, i) => (i + 2) * 8).concat(280)
    : [16, 24, 32, 280];
  const total = sizes.reduce((a, b) => a + b, 0), other = base + 8192;
  const wa = address => 32768 + address - base;
  const put = (address, value) => memory.writeUInt32LE(value, address);
  const putGuest = (address, value) => put(wa(address), value);
  put(table, 3);
  [base, base + total, base + total, 0].forEach((v, i) => put(record + i * 4, v));
  [other, other + 512, other + 512, 0].forEach((v, i) => put(record + 16 + i * 4, v));
  const state = { heapBase: 0, heapPtr: 0, heapEnd: 0, heapArenaRecord: 0,
    sparsePtr: 0, sparseEnd: 0, sparseRecord: 0, freeList: base + total - 280,
    largeList: other, bins: Array.from({ length: 31 }, () => ({ head: 0, tail: 0 })) };
  let cursor = base;
  sizes.forEach((size, i) => {
    putGuest(cursor, size);
    putGuest(cursor + 4, 0);
    if (i < sizes.length - 1) state.bins[i] = { head: cursor, tail: cursor };
    cursor += size;
  });
  putGuest(other, 512);
  putGuest(other + 4, 0);
  let writes = 0;
  const forbidden = () => { writes++; throw new Error('forbidden writer or flushing census'); };
  const options = {
    selectedBuild: { identity: 'authored-layout-v1', memoryBytes: memory.length,
      arenaTable: table, arenaTableBytes: 16 + 1024 * 16, arenaCapacity: 1024,
      recordsOffset: 16, recordStride: 16, alignment: 8, minBlock: 16,
      binCount: 31, binMax: 256, virtualAllocMin: base, nullSentinel: 240 },
    selectedRecord: record,
    boundary: { kind: 'quiescent', identity: 'fixture-owned synchronous memory' },
    limits: { maxRecords: 1024, maxLinks: 65536, maxHeaders: 65536, maxSteps: 1000000 },
    readers: {
      readWord: address => memory.readUInt32LE(address),
      translate: (address, bytes) => {
        assert.equal(bytes, 4);
        return (address >= base && address + bytes <= base + total) ||
          (address >= other && address + bytes <= other + 512) ? wa(address) : null;
      },
      readInstance: () => state,
      writeWord: forbidden, get_free_list: forbidden, heap_free_census: forbidden,
      flush: forbidden, reclaim: forbidden, zero: forbidden, coalesce: forbidden,
    },
  };
  return { options, memory, state, base, total, table, record, other, wa, put, putGuest,
    writes: () => writes };
}

let cases = 0;
function check(name, change, reason, address, allBins = false) {
  const f = fixture(allBins);
  if (change) change(f);
  const memoryBefore = Buffer.from(f.memory), stateBefore = structuredClone(f.state);
  const result = classifyArenaOwnership(f.options);
  assert.equal(f.writes(), 0, name);
  assert.deepEqual(f.memory, memoryBefore, `${name}: memory untouched`);
  assert.deepEqual(f.state, stateBefore, `${name}: instance untouched`);
  assert.equal(result.peerOwnership, 'UNKNOWN', name);
  assert.equal(result.releasePermitted, false, name);
  assert.equal(result.reason, reason, name);
  assert.equal(result.status, reason === 'exact-local-coverage-only' ? 'LOCAL_COMPLETE' : 'UNKNOWN', name);
  assert.equal(result.localCoverage, result.status === 'LOCAL_COMPLETE' ? 'COMPLETE' : 'UNKNOWN', name);
  if (address !== undefined) assert.equal(result.firstOffendingAddress, address, name);
  assert.ok(JSON.stringify(result).length < 1500, `${name}: bounded output`);
  cases++;
  return result;
}

const good = check('separate free list, bins and large list', null, 'exact-local-coverage-only', null);
assert.deepEqual({ ...good.counts, steps: 0 }, {
  records: 3, links: 5, headers: 4, covered: 4, steps: 0, freeList: 1,
  bins: [1, 1, 1, ...Array(28).fill(0)], largeList: 1,
});
assert.equal(good.stableObservations, true);
const everyBin = check('all 31 distinct bins', null, 'exact-local-coverage-only', null, true);
assert.deepEqual(everyBin.counts.bins, Array(31).fill(1));
check('multi-node bin correct tail', f => {
  // Two 16-byte boundaries, one 40-byte boundary, one 280-byte boundary.
  f.putGuest(f.base + 16, 16); f.putGuest(f.base + 32, 40);
  f.state.bins[0].tail = f.base + 16; f.putGuest(f.base + 4, f.base + 16);
  f.state.bins[1] = { head: 0, tail: 0 }; f.state.bins[2] = { head: 0, tail: 0 };
  f.state.bins[3] = { head: f.base + 32, tail: f.base + 32 };
}, 'exact-local-coverage-only');
check('missing peer-owned header', f => { f.state.bins[1] = { head: 0, tail: 0 }; },
  'missing-local-header', 1000016);
check('extra valid-looking interior link', f => {
  f.putGuest(f.state.freeList + 4, f.state.freeList + 8);
  f.putGuest(f.state.freeList + 8, 16); f.putGuest(f.state.freeList + 12, 0);
}, 'extra-interior-link', 1000080);
check('cycle', f => { f.putGuest(f.state.freeList + 4, f.state.freeList); },
  'duplicate-or-cycle', 1000072);
check('duplicate between list and bin', f => { f.state.freeList = f.base; },
  'duplicate-or-cycle', 1000000);
check('bad nonempty tail', f => { f.state.bins[0].tail = f.base + 16; }, 'bad-bin-tail', 1000016);
check('nonzero tail with empty head', f => { f.state.bins[30].tail = f.base; }, 'bad-bin-tail', 1000000);
check('missing tail', f => { f.state.bins[0].tail = 0; }, 'bad-bin-tail', 1000000);
check('wrong exact bin', f => {
  f.state.bins[30] = f.state.bins[0]; f.state.bins[0] = { head: 0, tail: 0 };
}, 'wrong-bin-size', 1000000);
check('large link must be whole arena', f => { f.state.largeList = f.base; }, 'duplicate-or-cycle');
check('large stale interior', f => { f.state.largeList = f.other + 8;
  f.putGuest(f.other + 8, 16); f.putGuest(f.other + 12, 0);
}, 'invalid-large-link', 1008200);
check('large record live', f => { f.put(f.record + 28, 16); }, 'invalid-large-link', 1008192);
check('invalid translation', f => { f.options.readers.translate = () => 240; }, 'invalid-translation', 1000000);
for (const value of [null, undefined, -1, 3, 98304, 0x100000000, Promise.resolve(0)]) {
  check(`invalid translated value ${String(value)}`, f => { f.options.readers.translate = () => value; },
    'invalid-translation', 1000000);
}
check('non-affine word mapping accepted', f => {
  const original = f.options.readers.translate;
  f.put(90000, f.memory.readUInt32LE(f.wa(f.base + 4)));
  f.options.readers.translate = (address, bytes) => address === f.base + 4 ? 90000 : original(address, bytes);
}, 'exact-local-coverage-only');
check('bad next translation', f => {
  const original = f.options.readers.translate;
  f.options.readers.translate = (address, bytes) => address === f.state.freeList + 4 ? null : original(address, bytes);
}, 'invalid-translation', 1000076);
check('unaligned next', f => { f.putGuest(f.state.freeList + 4, f.base + 1); }, 'invalid-header-address', 1000001);
check('unregistered next', f => { f.putGuest(f.state.freeList + 4, f.other + 512); },
  'header-outside-allocated-extents', 1008704);
for (const size of [0, 8, 17, 0xfffffff8, 360]) {
  check(`bad boundary size ${size}`, f => { f.putGuest(f.base, size); }, 'invalid-block-size', 1000000);
}
check('whole arena excluded', f => { f.putGuest(f.base, f.total); }, 'not-carved-arena', 1000000);
check('live selected arena', f => { f.put(f.record + 12, 16); }, 'not-retired-empty-sparse-arena');
check('current sparse arena', f => { f.state.sparseRecord = f.record; }, 'not-retired-empty-sparse-arena');
check('current low arena', f => { f.state.heapArenaRecord = f.record; }, 'not-retired-empty-sparse-arena');
check('unallocated tail', f => { f.put(f.record + 8, f.base + f.total - 8); }, 'not-retired-empty-sparse-arena');
check('absent selected record', f => { f.options.selectedRecord = f.record + 32; }, 'absent-selected-arena');
check('bad selected record identity', f => { f.options.selectedRecord = null; }, 'absent-selected-arena');
check('overlap', f => { f.put(f.record + 16, f.base + 16); }, 'overlapping-arenas', 1000016);
check('invalid arena high', f => { f.put(f.record + 8, f.base - 8); }, 'invalid-arena-extent');
check('count beyond capacity', f => { f.put(f.table, 1025); }, 'invalid-arena-count');
check('record limit', f => { f.options.limits.maxRecords = 2; }, 'record-limit');
check('link limit', f => { f.options.limits.maxLinks = 4; }, 'link-limit', 1008192);
check('header limit', f => { f.options.limits.maxHeaders = 3; }, 'header-limit', 1000072);
check('post-observation limit', f => { f.options.limits.maxSteps = good.counts.steps - 1; }, 'step-limit');
check('exact step allowance succeeds', f => { f.options.limits.maxSteps = good.counts.steps; }, 'exact-local-coverage-only');
for (const key of ['maxRecords', 'maxLinks', 'maxHeaders', 'maxSteps']) {
  for (const value of [undefined, 0, Infinity, 1000001]) {
    check(`invalid ${key} ${value}`, f => { f.options.limits[key] = value; }, 'invalid-proof-limits');
  }
}
for (const key of Object.keys(fixture().options.selectedBuild)) {
  check(`absent build metadata ${key}`, f => { delete f.options.selectedBuild[key]; },
    'absent-or-unsupported-build-metadata');
}
check('absent build', f => { delete f.options.selectedBuild; }, 'absent-or-unsupported-build-metadata');
check('unsupported bin metadata', f => { f.options.selectedBuild.binCount = 30; }, 'absent-or-unsupported-build-metadata');
check('absent boundary', f => { delete f.options.boundary; }, 'quiescent-boundary-required');
check('equal reads no quiescence assertion', f => { f.options.boundary.kind = 'equal-reads'; }, 'quiescent-boundary-required');
for (const key of ['readWord', 'translate', 'readInstance']) {
  check(`absent reader ${key}`, f => { delete f.options.readers[key]; }, 'unavailable-readers');
  check(`throwing reader ${key}`, f => {
    f.options.readers[key] = () => { throw new Error('private data must not appear in output'); };
  }, 'reader-error');
}
check('absent instance field', f => { delete f.state.sparsePtr; }, 'absent-instance-metadata');
check('absent bin 30', f => { f.state.bins.pop(); }, 'absent-bin-metadata');
check('absent tail metadata', f => { delete f.state.bins[30].tail; }, 'absent-bin-metadata');
check('non-word returned', f => { f.options.readers.readWord = () => undefined; }, 'unavailable-word');
check('reader error cannot spoof proof or dump private details', f => {
  f.options.readers.readWord = () => {
    const error = new Error('private data'.repeat(10000));
    error.reason = 'exact-local-coverage-only'; error.address = f.base;
    throw error;
  };
}, 'reader-error', null);
for (const offset of [0, 4, 8, 12]) {
  check(`changed selected tuple/live word ${offset}`, f => {
    const original = f.options.readers.readWord; let calls = 0;
    f.options.readers.readWord = address => {
      if (address === f.record + offset && ++calls > 1) return original(address) + 8;
      return original(address);
    };
  }, 'changed-word', 4112 + offset);
}
check('changed header', f => {
  const original = f.options.readers.readWord; let calls = 0;
  f.options.readers.readWord = address => address === f.wa(f.base) && ++calls > 1 ? 24 : original(address);
}, 'changed-word', 32768);
check('changed translation', f => {
  const original = f.options.readers.translate; let calls = 0;
  f.options.readers.translate = (address, bytes) => address === f.base && ++calls > 1 ? 90000 : original(address, bytes);
}, 'changed-translation', 1000000);
for (const key of ['sparsePtr', 'freeList', 'heapPtr', 'largeList', 'bins']) {
  check(`changed instance ${key}`, f => {
    let calls = 0;
    f.options.readers.readInstance = () => {
      const state = structuredClone(f.state);
      if (++calls > 1) {
        if (key === 'bins') state.bins[30].head = f.base;
        else state[key] += 8;
      }
      return state;
    };
  }, 'changed-instance-tuple');
}
assert.equal(classifyArenaOwnership().status, 'UNKNOWN');
console.log(`heap-arena-ownership: PASS ${cases} authored synthetic cases; zero diagnostic writes; no live qualification`);
