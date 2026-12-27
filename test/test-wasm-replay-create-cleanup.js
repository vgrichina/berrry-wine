#!/usr/bin/env node
'use strict';
// Real recorder/scanners, tiny shared memory and synthetic Wasm signatures.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { Worker } = require('worker_threads');
const { spawn } = require('child_process');
const filename = require.resolve('../tools/wasm-replay/record');

async function exercise(mode, dir) {
  const held = [], joins = [];
  let ctl, fd, returned, caught, original, readyAtWrite;
  let teardown = false, closeCount = 0, closeAttempts = 0, stopThrows = 0;
  const closeThrows = mode === 'close-throws' || mode === 'both-throw';
  const stopThrowsMode = mode === 'stop-throws' || mode === 'both-throw';
  const file = path.join(dir, mode + '.warp');
  const boundary = path.join(dir, mode + '.globals');
  if (mode !== 'success' && mode !== 'pre-acquisition') fs.mkdirSync(boundary);
  class Scanner extends Worker {
    constructor(entry, options) {
      super(entry, options);
      ctl = new Int32Array(options.workerData.ctlBuf, 0, 4);
      held.push(this);
      joins.push(new Promise((resolve, reject) => {
        this.once('error', reject);
        this.once('exit', code => resolve({ code, teardown }));
      }));
    }
    unref() {} // Keep exits observable even while the test awaits them.
  }
  const io = Object.create(fs);
  io.openSync = (name, ...args) => {
    if (name === file && mode === 'pre-acquisition') {
      original = new Error('injected open failure'); throw original;
    }
    const opened = fs.openSync(name, ...args);
    if (name === file) fd = opened;
    return opened;
  };
  io.closeSync = descriptor => {
    if (descriptor === fd) closeAttempts++;
    const result = fs.closeSync(descriptor);
    if (descriptor === fd) {
      closeCount++;
      if (closeThrows) throw new Error('injected close cleanup failure');
    }
    return result;
  };
  io.writeFileSync = (name, ...args) => {
    if (name !== boundary) return fs.writeFileSync(name, ...args);
    readyAtWrite = ctl ? Atomics.load(ctl, 3) : 0;
    try { return fs.writeFileSync(name, ...args); }
    catch (error) { original = error; throw error; }
  };
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const req = mod.require.bind(mod);
  mod.require = name => name === 'fs' ? io : name === 'worker_threads' ? { Worker: Scanner } :
    name === './wasm-sigs.js' ? { parse: () => ({ imports: [{kind:'memory'}],
      globals: [], funcImports: [], exports: [] }) } : req(name);
  // Module-local fault injection leaves the real workers' Atomics untouched.
  mod.testAtomics = Object.create(Atomics);
  mod.testAtomics.notify = (...args) => {
    const result = Atomics.notify(...args);
    if (stopThrowsMode && args[1] === 0 && Atomics.load(args[0], 0) === -1) {
      stopThrows++; throw new Error('injected STOP cleanup failure');
    }
    return result;
  };
  mod._compile('const Atomics = module.testAtomics;\n' + fs.readFileSync(filename, 'utf8'), filename);
  try {
    try {
      returned = mod.exports.create({ file, memory: { buffer: new SharedArrayBuffer(65536) },
        wasmBytes: Buffer.from([1]), scanThreads: mode === 'serial-error' ? 0 : 2,
        scanStartupTimeoutMs: 1000, boundaryGlobals: boundary });
    } catch (error) { caught = error; }
    if (mode === 'pre-acquisition') {
      assert.equal(caught, original, 'preserve open failure identity');
      assert.equal(returned, undefined);
      assert.equal(fd, undefined, 'no fd acquired');
      assert.equal(held.length, 0, 'no scanner acquired');
      assert.equal(closeAttempts, 0, 'no close without acquisition');
      console.log(JSON.stringify({mode, noResourcesAcquired:true}));
      return;
    }
    assert.equal(readyAtWrite, mode === 'serial-error' ? 0 : 2, 'READY before ledger initialization');
    if (mode === 'success') {
      assert.equal(caught, undefined);
      assert(returned, 'successful construction returns recorder');
      returned.finish();
      assert(returned.report().hash, 'finish completed recording');
      returned.finish(); // Idempotent success must not double close.
    } else {
      assert.equal(returned, undefined, 'caller receives no recorder');
      assert.equal(caught, original, 'preserve exact original I/O error');
      assert.equal(caught.code, 'EISDIR');
    }
    // Capture all cleanup facts before teardown; termination cannot pass them.
    const stopped = !ctl || Atomics.load(ctl, 0) === -1;
    let closed = false;
    try { fs.fstatSync(fd); } catch (error) { if (error.code === 'EBADF') closed = true; else throw error; }
    if (stopped) {
      const exits = await Promise.all(joins);
      assert.deepEqual(exits, held.map(() => ({code:0, teardown:false})));
      assert(held.every(worker => worker.threadId === -1), 'actual scanner exits observed');
    }
    console.log(JSON.stringify({mode, readyAtWrite, stopped, closed, closeCount,
      exitedBeforeTeardown: held.every(worker => worker.threadId === -1)}));
    assert(stopped, 'construction failure must request STOP');
    assert(closed, 'recorder descriptor closed without caller cleanup');
    assert.equal(closeCount, 1, 'descriptor closed once');
    assert.equal(closeAttempts, 1, 'one close attempt');
    assert.equal(stopThrows, stopThrowsMode ? 1 : 0, 'cleanup throw control exercised');
  } finally {
    teardown = true;
    await Promise.all(held.map(worker => worker.threadId === -1 ? undefined : worker.terminate()));
    await Promise.allSettled(joins);
  }
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recorder-create-cleanup-'));
  try {
    for (const mode of ['post-ready-error', 'serial-error', 'success', 'pre-acquisition', 'close-throws', 'stop-throws', 'both-throw']) {
      const child = spawn(process.execPath, [__filename, '--child', mode, dir], {stdio:['ignore','pipe','pipe']});
      let output = '', expired = false;
      child.stdout.on('data', data => output += data);
      child.stderr.on('data', data => output += data);
      const timer = setTimeout(() => { expired = true; child.kill('SIGKILL'); }, 5000);
      const result = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({code, signal}));
      });
      clearTimeout(timer);
      process.stdout.write(output);
      assert.equal(expired, false, mode + ' independent process deadline');
      assert.deepEqual(result, {code:0, signal:null}, mode);
      if (process.platform === 'linux') assert(!fs.existsSync('/proc/' + child.pid), 'child reaped');
    }
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}
(process.argv[2] === '--child' ? exercise(process.argv[3], process.argv[4]) : main())
  .catch(error => { console.error(error); process.exitCode = 1; });
