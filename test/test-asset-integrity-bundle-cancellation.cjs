'use strict';

// Original-game asset loader regressions with tiny authored bytes only.
// Cancellation is eventual after these abort-ignoring deferred facilities settle;
// this does not assert physical transport termination or shell teardown.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { VirtualFS } = require('../lib/filesystem');
const byteProvider = require('../lib/byte-provider');
const hostPath = path.join(__dirname, '../host.js');
const hostSource = fs.readFileSync(hostPath, 'utf8');
const hashingSource = fs.readFileSync(path.join(__dirname, '../lib/watx-launcher.js'), 'utf8');
const bytes = Uint8Array.of(1, 2, 3);
const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const turn = () => new Promise(resolve => setImmediate(resolve));
const response = data => ({ ok: true, status: 200, headers: new Map(),
  arrayBuffer: async () => Uint8Array.from(data).buffer });
const file = (url, data = bytes) => ({ url, size: data.length,
  vfsPaths: ['c:\\' + url, 'd:\\alias-' + url] });

function fixture(fetch, digest = (...args) => crypto.webcrypto.subtle.digest(...args)) {
  const context = vm.createContext({ console, URL, URLSearchParams, Uint8Array,
    ArrayBuffer, DataView, TextEncoder, TextDecoder, AbortController,
    setTimeout, clearTimeout, fetch, window: {}, crypto: { subtle: { digest } } });
  // Capture the real launcher's browser SubtleCrypto branch, then supply the
  // host's real Node dependencies. Neither source is extracted or rewritten.
  vm.runInContext(hashingSource, context, { filename: 'lib/watx-launcher.js' });
  context.require = createRequire(hostPath);
  vm.runInContext(hostSource, context, { filename: 'host.js' });
  context.window.byteProvider = byteProvider;
  const Host = vm.runInContext('WineAssembly', context);
  const host = Object.create(Host.prototype);
  const vfs = new VirtualFS();
  host._helpCtx = { vfs };
  return { Host, host, vfs };
}

function absent(vfs, files) {
  for (const item of files) for (const alias of item.vfsPaths) {
    assert(!vfs.files.has(alias), 'cancelled alias must remain absent: ' + alias);
  }
}

function cancellation(loading) {
  return assert.rejects(loading, error => {
    assert.equal(error.name, 'AbortError');
    assert.equal(error.isDownloadError, undefined);
    assert.equal(error.failedFiles, undefined);
    assert.doesNotMatch(error.message, /failed to load|mismatch/);
    return true;
  });
}

for (const outcome of ['matching', 'mismatching', 'success']) {
  test('SHA digest pending: ' + outcome, { timeout: 30000 }, async () => {
    const entered = deferred(), digestResult = deferred();
    const calls = [], events = [];
    const downloaded = outcome === 'mismatching' ? Uint8Array.of(9, 2, 3) : bytes;
    let digestCalls = 0;
    const { Host, host, vfs } = fixture(async url => {
      calls.push(url);
      return response(url === 'pinned.bin' ? downloaded : [42]);
    }, (algorithm, input) => {
      digestCalls++;
      assert.equal(algorithm, 'SHA-256');
      assert.deepEqual(Array.from(input), Array.from(downloaded));
      entered.resolve({ algorithm, input });
      return digestResult.promise;
    });
    Host._bundleUnsupported = true;
    const controller = new AbortController();
    const files = [{ ...file('pinned.bin'), sha256 }, file('queued.bin', [42])];
    const loading = host.loadFiles(files, { concurrency: 1, required: true,
      transfer: { signal: controller.signal, onTransfer: event => events.push(event) } });
    const finished = outcome === 'success' ? loading : cancellation(loading);
    const { algorithm, input } = await entered.promise;
    assert.equal(digestCalls, 1);
    assert.deepEqual(calls, ['pinned.bin']);
    absent(vfs, files);
    if (outcome !== 'success') controller.abort();
    // Compute the real digest of the actual transport bytes; only its delivery
    // to the production hash helper is deferred.
    const digest = await crypto.webcrypto.subtle.digest(algorithm, input);
    assert.equal(Buffer.from(digest).toString('hex') === sha256, outcome !== 'mismatching');
    digestResult.resolve(digest);
    await finished;
    await turn();
    assert.equal(events.filter(event => event.kind === 'error').length, 0);
    if (outcome === 'success') {
      assert.deepEqual(calls, ['pinned.bin', 'queued.bin']);
      for (const item of files) for (const alias of item.vfsPaths) {
        assert.deepEqual(Array.from(vfs.files.get(alias).data),
          item.url === 'pinned.bin' ? Array.from(bytes) : [42]);
      }
    } else {
      absent(vfs, files);
      assert.deepEqual(calls, ['pinned.bin'], 'no queued download after cancellation');
    }
  });
}

function bundleBody(files) {
  // Authored WAB1 wire input for the production bundle parser.
  const header = Buffer.from(JSON.stringify(files.map(item => ({ f: item.url, size: bytes.length }))));
  const prefix = Buffer.alloc(8);
  prefix.write('WAB1');
  prefix.writeUInt32LE(header.length, 4);
  return Uint8Array.from(Buffer.concat([prefix, header, ...files.map(() => bytes)])).buffer;
}

for (const outcome of ['resolve', 'reject', 'success']) {
  test('bundle arrayBuffer pending: ' + outcome, { timeout: 30000 }, async () => {
    const entered = deferred(), body = deferred();
    const calls = [], events = [];
    const controller = new AbortController();
    const files = [file('one.bin'), file('two.bin')];
    let bodyCalls = 0;
    const { Host, host, vfs } = fixture(async (url, init) => {
      calls.push(url);
      assert.equal(url, '__bundle?f=one.bin&f=two.bin', 'actual bundle selection, no file fallback');
      assert.equal(init.signal, controller.signal);
      return { ok: true, status: 200, arrayBuffer() {
        bodyCalls++;
        entered.resolve();
        return body.promise;
      } };
    });
    const loading = host.loadFiles(files, { concurrency: 1, required: true,
      transfer: { signal: controller.signal, onTransfer: event => events.push(event) } });
    const finished = outcome === 'success' ? loading : cancellation(loading);
    await entered.promise;
    assert.equal(bodyCalls, 1);
    assert.equal(Host._bundleStats[0].asked, 2);
    absent(vfs, files);
    if (outcome !== 'success') controller.abort();
    if (outcome === 'reject') body.reject(new Error('authored body rejection after abort'));
    else body.resolve(bundleBody(files));
    await finished;
    await turn();
    assert.deepEqual(calls, ['__bundle?f=one.bin&f=two.bin']);
    assert.equal(Host._bundleStats[0].requests, 1);
    // Current bundle notifications report a settled body even after abort;
    // a rejected aborted body emits nothing. Neither means VFS publication.
    assert.deepEqual(events.map(event => event.kind), outcome === 'reject' ? [] : ['start', 'done']);
    for (const event of events) {
      assert.equal(event.url, '2 files (bundled)');
      assert.equal(event.reason, null);
    }
    if (outcome === 'success') {
      assert.equal(Host._bundleStats[0].files, 2);
      for (const item of files) for (const alias of item.vfsPaths) {
        assert.deepEqual(Array.from(vfs.files.get(alias).data), Array.from(bytes));
      }
    } else absent(vfs, files);
  });
}
