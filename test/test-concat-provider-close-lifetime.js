#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ConcatProvider, BytesProvider, NodeFileProvider, SliceProvider,
  SparseByteProvider, ChunkCache } = require('../lib/byte-provider');

function caught(fn) {
  try { fn(); return { threw: false }; }
  catch (error) { return { threw: true, error }; }
}

function part(id, calls, failure, throws = false) {
  const provider = new BytesProvider(Uint8Array.of(id, id + 1));
  provider.close = function () {
    assert.strictEqual(this, provider);
    calls.push(id);
    if (throws) throw failure;
  };
  return provider;
}

async function main() {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });
  for (const failures of [[], [0], [1], [2], [0, 1], [1, 2], [0, 1, 2]]) {
    test(`cleanup failures at [${failures}]`, async () => {
      const calls = [];
      const errors = [new Error('first'), new Error('middle'), new Error('last')];
      const provider = new ConcatProvider([0, 1, 2].map(i =>
        part(i * 2, calls, errors[i], failures.includes(i))));
      assert.deepStrictEqual([...provider.readRangeSync(1, 4)], [1, 2, 3, 4]);
      assert.deepStrictEqual([...await provider.readRange(1, 4)], [1, 2, 3, 4]);
      const result = caught(() => provider.close());
      assert.deepStrictEqual(calls, [0, 2, 4], 'all owned parts get cleanup');
      assert.strictEqual(result.threw, failures.length !== 0);
      if (failures.length) assert.strictEqual(result.error, errors[failures[0]]);
      assert.doesNotThrow(() => provider.close());
      assert.deepStrictEqual(calls, [0, 2, 4], 'repeat close must not retry parts');
    });
  }
  for (const failure of [undefined, null, false, 0]) {
    test(`preserve thrown ${String(failure)}`, () => {
      const calls = [];
      const provider = new ConcatProvider([part(1, calls, failure, true), part(3, calls)]);
      const result = caught(() => provider.close());
      assert.deepStrictEqual(calls, [1, 3]);
      assert.strictEqual(result.threw, true);
      assert.strictEqual(result.error, failure);
      assert.doesNotThrow(() => provider.close());
      assert.deepStrictEqual(calls, [1, 3]);
    });
  }
  test('optional close and duplicate provider identity', async () => {
    const calls = [];
    const shared = part(1, calls);
    const plain = { size: 1, readRangeSync: () => Uint8Array.of(9),
      readRange: async () => Uint8Array.of(9) };
    // The exported constructor accepts duplicates even though the host opens
    // distinct HTTP parts. Duplicate bytes remain separate logical extents.
    const provider = new ConcatProvider([shared, plain, shared]);
    assert.deepStrictEqual([...provider.readRangeSync(0, 5)], [1, 2, 9, 1, 2]);
    assert.deepStrictEqual([...await provider.readRange(0, 5)], [1, 2, 9, 1, 2]);
    provider.close();
    provider.close();
    assert.deepStrictEqual(calls, [1]);
  });
  test('reentrant close retires before calling parts', () => {
    const calls = [];
    const first = part(1, calls);
    const error = new Error('reentrant cleanup');
    const provider = new ConcatProvider([first, part(3, calls)]);
    first.close = () => { calls.push(1); provider.close(); throw error; };
    const result = caught(() => provider.close());
    assert.deepStrictEqual(calls, [1, 3]);
    assert.strictEqual(result.error, error);
    assert.doesNotThrow(() => provider.close());
  });
  test('borrowed slice and sparse sources stay open', () => {
    const calls = [];
    const base = part(1, calls);
    const sparse = new SparseByteProvider(base);
    const provider = new ConcatProvider([new SliceProvider(base, 0, 2), sparse]);
    provider.close();
    provider.close();
    assert.deepStrictEqual(calls, []);
    assert.deepStrictEqual([...base.readRangeSync(0, 2)], [1, 2]);
  });
  test('cache close propagates original failure after all part attempts', async () => {
    const calls = [];
    const error = new Error('cache part');
    const provider = new ConcatProvider([part(1, calls, error, true), part(3, calls)]);
    const cache = new ChunkCache(provider, { chunkSize: 2, prefetch: 0 });
    await cache.fill(0, 4);
    assert.deepStrictEqual([...cache.tryRead(0, 4)], [1, 2, 3, 4]);
    const result = caught(() => cache.close());
    assert.deepStrictEqual(calls, [1, 3]);
    assert.strictEqual(result.error, error);
    assert.doesNotThrow(() => cache.close());
    assert.doesNotThrow(() => provider.close());
    assert.deepStrictEqual(calls, [1, 3]);
  });
  test('later actual NodeFileProvider descriptor is released', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concat-close-'));
    let node;
    try {
      const file = path.join(dir, 'part');
      fs.writeFileSync(file, Uint8Array.of(3, 4));
      node = new NodeFileProvider(file);
      const fd = node.fd;
      const calls = [];
      const error = new Error('earlier part');
      const provider = new ConcatProvider([part(1, calls, error, true), node]);
      assert.deepStrictEqual([...provider.readRangeSync(0, 4)], [1, 2, 3, 4]);
      const result = caught(() => provider.close());
      assert.strictEqual(result.error, error);
      assert.strictEqual(node.fd, null, 'owned Node provider was closed');
      assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
      assert.doesNotThrow(() => provider.close());
    } finally {
      if (node) node.close();
      fs.rmSync(dir, { recursive: true });
    }
  });

  let failed = 0;
  for (const { name, fn } of tests) {
    try { await fn(); console.log(`PASS ${name}`); }
    catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack || error}`); }
  }
  console.log(`${tests.length - failed}/${tests.length} ConcatProvider close lifetime cases passed`);
  if (failed) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
