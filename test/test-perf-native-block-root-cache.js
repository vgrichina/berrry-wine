'use strict';
// Authored memory only. Count root computations, never elapsed-time claims.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const B = require('../tools/perf-full-state-blocks.cjs');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
if (!WebAssembly.validate(B.scanner(B.BLOCK, false, true))) {
  console.log('SKIP native block-root fixture: WebAssembly multi-memory required (run with Node 24+)');
  process.exit(0);
}
let checks = 0;
for (const shared of [false, true]) {
  const memory = new WebAssembly.Memory({initial: 3, maximum: 4, shared});
  const length = memory.buffer.byteLength;
  const native = vm.runInNewContext(B.nativeSource(length), {
    WebAssembly, SharedArrayBuffer, Uint8Array, Uint32Array, DataView,
  });
  let rootHashes = 0, blockHashes = 0;
  const reader = native.create(memory, {
    fullHex: () => sha(new Uint8Array(memory.buffer)),
    hex: (at, size) => {
      blockHashes++;
      return sha(new Uint8Array(memory.buffer, at, size));
    },
  }, bytes => {
    if (bytes.length !== B.BLOCK) rootHashes++;
    return sha(bytes);
  });
  function eager() {
    const digests = Buffer.alloc(length / B.BLOCK * 32);
    for (let at = 0; at < length; at += B.BLOCK)
      Buffer.from(sha(new Uint8Array(memory.buffer, at, B.BLOCK)), 'hex').copy(digests, at / B.BLOCK * 32);
    return B.root(sha, digests, length);
  }
  function crossing(changed) {
    const before = Buffer.from(memory.buffer), old = reader.statistics();
    const roots = rootHashes, blocks = blockHashes;
    assert.equal(reader.crossHex(), eager());
    assert.deepEqual(Buffer.from(memory.buffer), before, 'reader leaves guest memory untouched');
    assert.equal(reader.statistics().calls, old.calls + 1, 'every crossing performs its full scan');
    assert.equal(reader.statistics().changedBlocks, old.changedBlocks + changed);
    assert.equal(blockHashes, blocks + changed);
    assert.equal(rootHashes, roots + (changed ? 1 : 0), 'only an exact changed-bank scan invalidates the root');
    assert.equal(reader.fullHex(), sha(new Uint8Array(memory.buffer)), 'flat endpoint remains independent');
    checks++;
  }
  crossing(0); crossing(0);
  // Unknown raw aliases, bank boundaries and last byte; no writer hints.
  for (const at of [0, 15, 16, 65535, 65536, 131071, 131072, length - 1]) {
    new Uint8Array(memory.buffer)[at] = 91;
    crossing(1); crossing(0);
    new Uint8Array(memory.buffer)[at] = 0;
    crossing(1); crossing(0);
  }
  new Uint8Array(memory.buffer)[1] = 1;
  new Uint8Array(memory.buffer)[length - 1] = 2;
  crossing(2); crossing(0);
  // A replaced memory.buffer with identical size still requires a real scan.
  memory.grow(0);
  new Uint8Array(memory.buffer)[length - 1] = 3;
  crossing(1); crossing(0);
  memory.grow(1);
  assert.throws(() => reader.crossHex(), /memory size changed/);
  assert.throws(() => reader.fullHex(), /memory size changed/);
  checks++;
}
console.log(JSON.stringify({checks, sharedAndUnshared: true, exactRawAliasScans: true, cpu: null}));
// Keep the complete serialized native-program/eager-proof comparison in the
// discovered unit tier as well as the direct cache invalidation fixture.
require('./test-perf-full-state-blocks.cjs');
