'use strict';

// Optional native observer, built explicitly into a caller-owned directory.
// Soft-dirty is process-wide. The native library resets it only at a new
// baseline, invalidating EVERY earlier observer BEFORE the reset. A query
// of an invalid epoch falls back to a full comparison before consumption.
// A process-unique abstract socket refuses a second native-library copy.
// Within one epoch retain the union of every dirty chunk, never consuming it.
// A full comparison establishes the baseline BEFORE create() is called.
// Ordinary JS/Buffer/DataView/Atomics/Wasm and same-backing-store Node Worker
// writes use those PTEs. External mappings/DMA/debugger writes are outside this
// mechanism's authority. Shared memories therefore remain full-scan until an
// actual writer/mapping authority is available; no caller writer list opts in.
const fs = require('fs'), path = require('path'), cp = require('child_process');

function build(directory) {
  if (process.platform !== 'linux') throw Error('page observer is Linux only');
  const output = path.join(directory, 'page-observer.node');
  if (fs.existsSync(output)) throw Error('page observer output already exists');
  const headers = [path.resolve(path.dirname(process.execPath), '../include/node'), '/usr/include/node']
    .find(p => fs.existsSync(path.join(p, 'node_api.h')));
  if (!headers) throw Error('Node N-API headers unavailable');
  const r = cp.spawnSync('c++', ['-std=c++17', '-O2', '-shared', '-fPIC', '-pthread',
    '-I' + headers, path.join(__dirname, 'page-observer.cc'), '-o', output],
    { encoding: 'utf8', timeout: 30000 });
  if (r.error || r.status !== 0) throw Error('page observer compile failed: ' + (r.error || r.stderr));
  return output;
}

function create(memory, buffer, library) {
  const report = { status: 'full-fallback', reason: null, queries: 0, candidateChunks: 0,
    totalChunks: buffer.length / 65536, everDirtyChunks: 0 };
  let native, handle, failed = false;
  const getter = Object.getOwnPropertyDescriptor(WebAssembly.Memory.prototype, 'buffer').get;
  const fail = reason => {
    failed = true; report.status = 'full-fallback'; report.reason = String(reason);
    if (handle) { try { native.close(handle); } catch {} handle = null; }
    return null;
  };
  try {
    const actual = getter.call(memory);
    if (actual instanceof SharedArrayBuffer) {
      report.reason = 'shared memory has no complete mapping/writer authority';
      return { report, candidates: () => null, close() { report.closed = true; } };
    }
    if (buffer.buffer !== actual || buffer.byteOffset !== 0 || buffer.length !== actual.byteLength)
      throw Error('actual native Memory buffer binding required');
    if (process.platform !== 'linux') throw Error('Linux only');
    native = require(path.resolve(library));
    handle = native.create(buffer);
    report.status = 'incremental';
  } catch (error) { fail(error.message); }
  const seen = new Uint8Array(report.totalChunks);
  return {
    report,
    candidates() {
      if (failed) return null;
      try {
        if (getter.call(memory) !== buffer.buffer || buffer.length !== report.totalChunks * 65536)
          throw Error('native Memory binding changed');
        const flags = native.sample(handle, buffer);
        if (!(flags instanceof Uint8Array) || flags.length !== seen.length) throw Error('invalid native page flags');
        const out = [];
        for (let i = 0; i < seen.length; i++) {
          if (flags[i] && !seen[i]) { seen[i] = 1; report.everDirtyChunks++; }
          if (seen[i]) out.push(i);
        }
        report.queries++; report.candidateChunks += out.length;
        return out;
      } catch (error) { return fail(error.message); }
    },
    close() {
      if (handle) { native.close(handle); handle = null; }
      failed = true; report.closed = true;
    }
  };
}
module.exports = { build, create };
