'use strict';
// Browser-global execution with only Web APIs, followed by the maintained
// Node WASNAP reader. No guest, retained recording or scratch dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const format = require('../lib/snapshot/format');
const source = fs.readFileSync(path.join(__dirname, '../lib/snapshot/browser-writer.js'), 'utf8');
const context = vm.createContext({ TextEncoder, Uint8Array, DataView, Blob, CompressionStream, crypto: webcrypto });
vm.runInContext(source, context);
const { writeSnapshot } = context.WineSnapshotBrowserWriter;
assert.equal(vm.runInContext('typeof require + ":" + typeof Buffer + ":" + typeof process', context), 'undefined:undefined:undefined');
const limits = { maxOutputBytes: 1024 * 1024, maxChunkBytes: 128 * 1024, maxChunks: 8 };
function staged(options = {}) {
  const parts = [];
  let closed = 0, aborted = 0, abortReason, calls = 0;
  return {
    async write(bytes) {
      calls++;
      if (options.writeError) throw options.writeError;
      await options.beforeWrite?.(calls);
      parts.push(Buffer.from(bytes));
    },
    async close() { closed++; if (options.closeError) throw options.closeError; },
    async abort(reason) { aborted++; abortReason = reason; parts.length = 0; if (options.abortError) throw options.abortError; },
    state: () => ({ closed, aborted, abortReason, calls }),
    bytes: () => Buffer.concat(parts),
  };
}
async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-browser-writer-'));
  try {
    const file = path.join(dir, 'browser.wasnap');
    const body = Uint8Array.from({ length: 65537 }, (_, i) => (i * 13 + (i >>> 8)) & 255);
    const chunks = [
      { tag: 'META', data: new TextEncoder().encode('{"batch":7}'), compress: false },
      { tag: 'MEMM', id: 'mémory/游戏', data: body, compress: true },
      { tag: 'HOST', id: 'input', data: format.encodeHost({ held: [38], queue: [{ message: 256, wParam: 38 }] }, [Uint8Array.of(0, 255, 7)]), compress: true },
      { tag: 'ZERO', data: new Uint8Array(0), compress: true },
    ];
    const sink = staged();
    const receipt = await writeSnapshot(chunks, sink, limits);
    assert.equal(receipt.bytes, sink.bytes().length);
    assert.equal(receipt.chunks, chunks.length);
    assert.equal(sink.state().closed, 1);
    assert.equal(sink.state().aborted, 0);
    fs.writeFileSync(file, sink.bytes());
    const restored = format.readSnapshot(file);
    assert.deepEqual(restored.map(c => [c.tag, c.id, c.data]), chunks.map(c => [c.tag, c.id || '', Buffer.from(c.data)]));
    assert.deepEqual(format.decodeHost(restored[2].data), { json: { held: [38], queue: [{ message: 256, wParam: 38 }] }, blobs: [Uint8Array.of(0, 255, 7)] });
    // Raw encoding must be byte-identical to the existing writer, not merely
    // decoded by a permissive new reader. Unicode IDs and empty chunks count.
    const rawChunks = chunks.map(c => ({ ...c, compress: false }));
    const rawSink = staged();
    await writeSnapshot(rawChunks, rawSink, limits);
    format.writeSnapshot(file, rawChunks);
    assert.deepEqual(rawSink.bytes(), fs.readFileSync(file));
    const empty = staged();
    await writeSnapshot([], empty, limits);
    format.writeSnapshot(file, []);
    assert.deepEqual(empty.bytes(), fs.readFileSync(file));
    // Exact output allowance succeeds; one byte less must abort, never close.
    const exact = staged();
    await writeSnapshot(rawChunks, exact, { ...limits, maxOutputBytes: rawSink.bytes().length });
    const reject = async (input, config, pattern, options) => {
      const target = staged(options);
      await assert.rejects(writeSnapshot(input, target, config), pattern);
      assert.equal(target.state().aborted, 1);
      assert.equal(target.state().closed, options?.closeError ? 1 : 0);
      assert.equal(target.bytes().length, 0);
      return target;
    };
    await reject(rawChunks, { ...limits, maxOutputBytes: rawSink.bytes().length - 1 }, /output byte limit/);
    await reject(chunks, { ...limits, maxChunkBytes: body.length - 1 }, /raw chunk byte limit/);
    await reject(chunks, { ...limits, maxChunks: chunks.length - 1 }, /chunk count limit/);
    await reject([{ tag: 'DATA', data: body, compress: true }], { ...limits, maxOutputBytes: 105 }, /output byte limit/);
    for (const tag of ['WEND', 'A', 'TOOLONG', 'éABC']) await reject([{ tag, data: body }], limits, /invalid chunk tag/);
    await reject([{ tag: 'DATA', id: 2, data: body }], limits, /invalid chunk id/);
    await reject([{ tag: 'DATA', data: [1, 2] }], limits, /Uint8Array/);
    for (const key of ['maxOutputBytes', 'maxChunkBytes', 'maxChunks']) for (const n of [0, -1, NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const target = staged();
      await assert.rejects(writeSnapshot([], target, { ...limits, [key]: n }), /positive safe integer/);
      assert.equal(target.state().calls, 0);
      assert.equal(target.state().aborted, 0);
    }
    const sentinel = new Error('injected sink failure');
    await reject(chunks, limits, e => e === sentinel, { writeError: sentinel });
    await reject(chunks, limits, e => e === sentinel, { closeError: sentinel });
    const cleanupError = new Error('injected discard failure');
    await reject(chunks, limits, e => e.errors?.[0] === sentinel && e.errors?.[1] === cleanupError, { writeError: sentinel, abortError: cleanupError });
    const controller = new AbortController();
    const cancel = new Error('cancel during write');
    await reject(chunks, { ...limits, signal: controller.signal }, e => e === cancel, { beforeWrite: () => controller.abort(cancel) });
    // A Buffer's .slice() aliases its backing store. The writer must copy the
    // bytes before yielding to the digest, even for this Uint8Array subclass.
    const mutable = Buffer.from([1, 2, 3]);
    const descriptor = { tag: 'DATA', id: 'original', data: mutable, compress: false };
    let iterated = false;
    const input = { *[Symbol.iterator]() { iterated = true; yield descriptor; } };
    const stable = staged();
    const saving = writeSnapshot(input, stable, limits);
    // Header write yields before iteration; wait until the chunk digest starts.
    for (let i = 0; i < 100 && !iterated; i++) await Promise.resolve();
    assert(iterated, 'writer reached the chunk within bounded microtask turns');
    mutable.fill(9);
    descriptor.tag = 'WEND'; descriptor.id = 'changed'; descriptor.compress = true;
    await saving;
    fs.writeFileSync(file, stable.bytes());
    const stableChunk = format.readSnapshot(file)[0];
    assert.deepEqual(stableChunk.data, Buffer.from([1, 2, 3]));
    assert.equal(stableChunk.tag, 'DATA');
    assert.equal(stableChunk.id, 'original');
    const savedCompression = context.CompressionStream;
    context.CompressionStream = undefined;
    await reject(chunks, limits, /CompressionStream deflate is unavailable/);
    context.CompressionStream = savedCompression;
    const savedCrypto = context.crypto;
    context.crypto = undefined;
    await reject([], limits, /WebCrypto SHA-256 is unavailable/);
    context.crypto = savedCrypto;
    // Existing reader still detects corruption, independent of this encoder.
    const corrupt = Buffer.from(rawSink.bytes());
    corrupt[68] ^= 1;
    fs.writeFileSync(file, corrupt);
    assert.throws(() => format.readSnapshot(file), /digest mismatch/);
    console.log('PASS browser WASNAP writer: Web-only realm, Node interoperability, exact raw bytes, deflate/input payload, bounds, cancellation and staged failure cleanup');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
