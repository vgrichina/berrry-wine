'use strict';

const assert = require('assert');
const { ChunkCache, HttpByteRangeProvider } = require('../lib/byte-provider');

const bytes = Uint8Array.from({ length: 60 * 257 + 103 }, (_, i) =>
  ((i * 73) ^ (i >>> 8) ^ (i >>> 3)) & 255);
const settle = () => new Promise(resolve => setImmediate(resolve));
const deadline = setTimeout(() => { throw Error('large read deadline'); }, 5000);

function makeCache(maxChunks = 3) {
  const calls = [];
  const provider = new HttpByteRangeProvider('http://fixture.invalid/data.zip', bytes.length, {
    fetch: async (_url, init) => {
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range);
      calls.push([Number(a), Number(b)]);
      await settle();
      return new Response(bytes.slice(Number(a), Number(b) + 1), {
        status: 206, headers: { 'Content-Range': `bytes ${a}-${b}/${bytes.length}` },
      });
    },
  });
  const cache = new ChunkCache(provider, { chunkSize: 257, maxChunks });
  let peak = 0;
  const touch = cache._touch.bind(cache);
  cache._touch = (idx, data) => {
    touch(idx, data);
    peak = Math.max(peak, cache._chunks.size);
    assert(cache._chunks.size <= maxChunks);
  };
  return { cache, provider, calls, peak: () => peak };
}

(async () => {
  for (const capacity of [1, 3, 16]) {
    const { cache, provider, peak } = makeCache(capacity);
    // The catalog request must precede data: the HTTP provider retains its
    // first partial response as a sync fast path, which could hide eviction.
    await provider.readRange(bytes.length - 200, 200);
    const off = 79, len = bytes.length - 233;
    assert.deepStrictEqual(await cache.readRange(off, len), bytes.slice(off, off + len));
    assert(peak() <= capacity);
    assert.strictEqual(cache._pinned.size, 0, 'large reads never pin chunks');
    assert.deepStrictEqual(await cache.readRange(bytes.length - 97, 500), bytes.slice(-97));
    assert.deepStrictEqual(await cache.readRange(bytes.length, 20), new Uint8Array());
    cache.close();
  }

  const { cache, provider, calls } = makeCache();
  await provider.readRange(bytes.length - 200, 200);
  const ranges = [[31, 11000], [31, 11000], [650, 14000], [12000, 3000]];
  const results = await Promise.all(ranges.map(([off, len]) => cache.readRange(off, len)));
  results.forEach((result, i) => assert.deepStrictEqual(result,
    bytes.slice(ranges[i][0], ranges[i][0] + ranges[i][1])));
  assert(calls.filter(([start]) => start === 0).length === 1,
    'overlapping initial misses share the same in-flight chunk');
  cache.close();

  // Exercise the real ZIP consumer with generated deflated data. Level zero
  // keeps the compressed member larger than both the LRU and catalog probe.
  const zip = require('../lib/zip-mount');
  const { VirtualFS } = require('../lib/filesystem');
  const { makeRawZip, crc32 } = require('./fixtures/make-test-zip');
  const payload = Buffer.alloc(100003);
  for (let i = 0; i < payload.length; i++) payload[i] = bytes[i % bytes.length];
  const compressed = require('zlib').deflateRawSync(payload, { level: 0 });
  const archive = makeRawZip([{ name: 'large.dat', method: 8, data: compressed,
    uncompressedSize: payload.length, crc: crc32(payload) }]);
  const zipCache = new ChunkCache({ size: archive.length,
    readRange: async (off, len) => { await settle(); return archive.slice(off, off + len); },
  }, { chunkSize: 1024, maxChunks: 3 });
  const vfs = new VirtualFS();
  await zip.mountZip(vfs, zipCache, { root: 'c:\\fixture' });
  assert.deepStrictEqual(Buffer.from(vfs.files.get('c:\\fixture\\large.dat').data), payload);
  assert(zipCache._chunks.size <= 3);
  zipCache.close();

  let resolve;
  const closing = new ChunkCache({ size: bytes.length,
    readRange: () => new Promise(r => { resolve = r; }),
  }, { chunkSize: 257, maxChunks: 2 });
  const pending = closing.readRange(17, 10000);
  const rejected = assert.rejects(pending, /ChunkCache: closed/);
  closing.close();
  await rejected;
  resolve(bytes.slice(0, 257));
  await settle();
  assert.strictEqual(closing._chunks.size, 0);
  assert.strictEqual(closing._inflight.size, 0);

  const short = new ChunkCache({ size: bytes.length,
    readRange: async () => bytes.slice(0, 256),
  }, { chunkSize: 257, maxChunks: 2 });
  await assert.rejects(short.readRange(0, 10000), /provider returned 256 bytes/);
  short.close();
  console.log('PASS large async reads: catalog primer, >capacity, exact/clamped bytes, concurrent overlap, bounded LRU, close and short read');
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => clearTimeout(deadline));
