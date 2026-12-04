#!/usr/bin/env node
'use strict';

// ChunkCache sequential prefetch (lib/byte-provider.js): 1MB chunks by
// default; a read that continues the previous one starts fetching the next
// `prefetch` chunks in the background, a random read fetches only what it
// covers (no read-ahead), the LRU stays bounded, and overFetchBytes counts
// fetched chunks no read ever touched.

const assert = require('assert');
const { ChunkCache, DEFAULT_CHUNK_SIZE, DEFAULT_MAX_CHUNKS } = require('../lib/byte-provider');

const CH = 1000;
const SIZE = 20 * CH;
function provider() {
  const calls = [];
  return {
    size: SIZE, name: 't', calls,
    readRange(off, len) {
      calls.push(off / CH);
      return Promise.resolve(Uint8Array.from({ length: len }, (_, i) => (off + i) & 0xff));
    },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));
const deadline = setTimeout(() => { console.error('FAIL ChunkCache test deadline'); process.exit(1); }, 5000);
async function read(cache, off, len) {
  if (!cache.tryRead(off, len)) { await cache.fill(off, len); assert(cache.tryRead(off, len)); }
  await settle();
}

(async () => {
  assert.strictEqual(DEFAULT_CHUNK_SIZE, 1024 * 1024, '1MB range requests by default');
  assert(DEFAULT_CHUNK_SIZE * DEFAULT_MAX_CHUNKS <= 16 * 1024 * 1024, 'resident bytes stay bounded (16MB)');

  // Sequential scan: after the second read the next chunks arrive ahead of
  // the reads, so later reads do not miss.
  let p = provider();
  let c = new ChunkCache(p, { chunkSize: CH, maxChunks: 8, prefetch: 2 });
  for (let off = 0; off < 10 * CH; off += 500) await read(c, off, 500);
  const missesSeq = c.stats.misses;
  assert(missesSeq <= 2, `a forward scan rarely parks (misses ${missesSeq})`);
  assert(c.stats.prefetches > 0, 'prefetches were issued');
  assert(p.calls.every((idx, i) => i === 0 || idx > p.calls[i - 1]), 'chunks fetched once, in order');
  assert(c._chunks.size <= 8, 'the LRU bound holds');
  assert(c.overFetchBytes <= 2 * CH, `over-fetch is at most the prefetch window (${c.overFetchBytes})`);

  // Random access: each read fetches exactly its own chunk, no read-ahead,
  // no prefetch.
  p = provider();
  c = new ChunkCache(p, { chunkSize: CH, maxChunks: 8, prefetch: 2 });
  for (const idx of [7, 2, 15, 9, 0]) await read(c, idx * CH + 10, 20);
  assert.deepStrictEqual(p.calls, [7, 2, 15, 9, 0], 'random reads fetch only what they cover');
  assert.strictEqual(c.stats.prefetches, 0);
  assert.strictEqual(c.overFetchBytes, 0);

  // Legacy shape (the --lazy-cache=legacy arm): read-ahead on every miss.
  p = provider();
  c = new ChunkCache(p, { chunkSize: CH, maxChunks: 8, prefetch: 0, readAhead: 1, sequentialReadAhead: false });
  await read(c, 7 * CH, 10);
  assert.deepStrictEqual(p.calls, [7, 8], 'legacy reads ahead even on a random miss');
  assert.strictEqual(c.overFetchBytes, CH);

  // Prefetch never exceeds half the cache, so it cannot evict what is read.
  c = new ChunkCache(provider(), { chunkSize: CH, maxChunks: 2, prefetch: 5 });
  assert.strictEqual(c.prefetch, 1);

  // A deliberately non-cancellable provider resolves/rejects after close.
  // Test both awaited read-ahead and background prefetch, with a second
  // waiter on the same chunk to check coalesced reads are retired together.
  for (const mode of ['fill', 'prefetch']) {
    for (const lateReject of [false, true]) {
      const requests = [];
      let closes = 0;
      const source = {
        size: 16,
        readRange(off, len) {
          return new Promise((resolve, reject) => requests.push({ off, len, resolve, reject }));
        },
        close() { closes++; },
      };
      const cache = new ChunkCache(source, {
        chunkSize: 4, maxChunks: 4, prefetch: mode === 'prefetch' ? 1 : 0,
        readAhead: mode === 'fill' ? 1 : 0, sequentialReadAhead: false,
      });
      if (mode === 'prefetch') {
        const initial = cache.fill(0, 4);
        requests[0].resolve(Uint8Array.of(1, 2, 3, 4));
        await initial;
        assert.deepStrictEqual([...cache.tryRead(0, 2)], [1, 2]);
        assert.deepStrictEqual([...cache.tryRead(2, 2)], [3, 4]);
        assert.strictEqual(requests.length, 2, 'sequential hit starts background prefetch');
      }
      const read = cache.readRange(4, 1);
      const fill = cache.fill(4, 1);
      const readClosed = assert.rejects(read, /ChunkCache: closed/);
      const fillClosed = assert.rejects(fill, /ChunkCache: closed/);
      assert.strictEqual(requests.length, 2, 'read and fill share the pending chunk');
      cache.close();
      cache.close();
      await Promise.all([readClosed, fillClosed]); // settles without provider cooperation
      assert.strictEqual(closes, 1, 'source close is called exactly once');
      const fetches = cache.stats.fetches;
      for (const request of requests) {
        if (lateReject) request.reject(new Error('late source failure'));
        else request.resolve(new Uint8Array(request.len).fill(9));
      }
      await settle();
      assert.strictEqual(cache._chunks.size, 0, 'late completion cannot repopulate resident chunks');
      assert.strictEqual(cache._inflight.size, 0);
      assert.strictEqual(cache.stats.fetches, fetches, 'retired bytes are not counted as fetched');
      assert.strictEqual(cache.tryRead(4, 1), null);
      await assert.rejects(cache.readRange(4, 1), /closed/);
      await assert.rejects(cache.fill(0, 0), /closed/);
      assert.strictEqual(requests.length, 2, 'closed cache never asks its source again');
    }
  }

  // Successful resident/pinned cache, empty close, and throwing/reentrant
  // close controls: releasing resources must remain idempotent in each case.
  let closed = 0;
  const resident = new ChunkCache({ size: 4,
    readRangeSync: () => Uint8Array.of(1, 2, 3, 4),
    readRange: async () => Uint8Array.of(1, 2, 3, 4), close() { closed++; },
  }, { chunkSize: 4, prefetch: 0 });
  await resident.preload([[0, 4]]);
  assert.deepStrictEqual([...resident.tryRead(0, 1)], [1]);
  resident.close(); resident.close();
  assert.strictEqual(resident._pinned.size, 0);
  assert.strictEqual(resident.stats.pinnedBytes, 0);
  assert.strictEqual(resident.tryRead(0, 1), null, 'sync source cannot revive closed cache');
  await assert.rejects(resident.preload([]), /closed/);
  assert.strictEqual(closed, 1);
  const empty = new ChunkCache({ size: 0 });
  empty.close(); empty.close();
  assert.strictEqual(empty.tryRead(0, 0), null);
  let throws = 0;
  const reentrant = new ChunkCache({ size: 0, close() {
    throws++; reentrant.close(); throw new Error('source close failure');
  } });
  assert.throws(() => reentrant.close(), /source close failure/);
  reentrant.close();
  assert.strictEqual(throws, 1);

  console.log('PASS ChunkCache: 1MB default, sequential prefetch, no random read-ahead, bounded, over-fetch counted');
  console.log('PASS ChunkCache close: pending fill/read-ahead/prefetch, coalesced waiters, late success/failure, pinned/sync/empty/reentrant/double close');
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; })
  .finally(() => clearTimeout(deadline));
