'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { allocatedOutputBytes } = require('../tools/allocated-output.cjs');

const allocation = p => fs.lstatSync(p).blocks * 512;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'allocated-output-'));
const evidence = path.join(root, 'evidence'), workspace = path.join(root, 'workspace');
fs.mkdirSync(evidence); fs.mkdirSync(workspace);

(async () => {
  const file = path.join(evidence, 'retained.bin');
  fs.writeFileSync(file, Buffer.alloc(8192, 1));
  fs.linkSync(file, path.join(workspace, 'same-inode.bin'));
  const outside = path.join(root, 'unselected');
  const outsideFile = path.join(outside, 'must-not-be-followed.bin');
  fs.mkdirSync(outside); fs.writeFileSync(outsideFile, Buffer.alloc(65536, 3));
  fs.symlinkSync(outside, path.join(workspace, 'directory-link'));
  const baseline = allocation(evidence) + allocation(workspace) + allocation(file) +
    allocation(path.join(workspace, 'directory-link'));
  assert.equal(allocatedOutputBytes([evidence, workspace, evidence]), baseline);
  assert.equal(allocatedOutputBytes([root, evidence]), allocation(root) + baseline +
    allocation(outside) + allocation(outsideFile));

  // Actual queue publication between readdir and lstat. The old pathname is
  // gone; the bounded rescan must find the destination, counting its inode once.
  const pending = path.join(evidence, '.100.json.pending');
  const published = path.join(evidence, '100.json');
  fs.writeFileSync(pending, Buffer.alloc(16384, 2));
  const originalLstat = fs.lstatSync;
  let raced = false;
  fs.lstatSync = function(p, ...args) {
    if (p === pending && !raced) { raced = true; fs.renameSync(pending, published); }
    return originalLstat.call(fs, p, ...args);
  };
  let sampled;
  try { sampled = allocatedOutputBytes([evidence, workspace]); }
  finally { fs.lstatSync = originalLstat; }
  assert(raced);
  assert.equal(sampled, baseline + allocation(published));
  assert.equal(allocatedOutputBytes([evidence, workspace]), sampled);

  assert.throws(() => allocatedOutputBytes([path.join(root, 'missing')]), {code: 'ENOENT'});
  for (const code of ['EACCES', 'EIO']) {
    fs.lstatSync = function(p, ...args) {
      if (p === file) throw Object.assign(new Error('authored I/O fault'), {code});
      return originalLstat.call(fs, p, ...args);
    };
    try { assert.throws(() => allocatedOutputBytes([evidence]), {code}); }
    finally { fs.lstatSync = originalLstat; }
  }
  assert.throws(() => allocatedOutputBytes([]), TypeError);

  // A separate real writer repeatedly publishes and removes queue entries.
  // Sampling must stay bounded and continue counting the retained data.
  const worker = new Worker(`
    const fs = require('node:fs'), {parentPort, workerData: d} = require('node:worker_threads');
    parentPort.postMessage('ready');
    for (let i = 0; i < 500; i++) {
      const p = d + '/.live.pending', f = d + '/live.json';
      fs.writeFileSync(p, Buffer.alloc(4096, i % 256));
      fs.renameSync(p, f); fs.unlinkSync(f);
    }
  `, {eval: true, workerData: evidence});
  const joined = new Promise((resolve, reject) => {
    worker.once('error', reject);
    worker.once('exit', code => code === 0 ? resolve() : reject(new Error('writer exit ' + code)));
  });
  await new Promise(resolve => worker.once('message', resolve));
  for (let i = 0; i < 100; i++) {
    assert(allocatedOutputBytes([evidence, workspace]) >= baseline + allocation(published));
    await new Promise(resolve => setImmediate(resolve));
  }
  await joined;
  assert.equal(allocatedOutputBytes([evidence, workspace]), baseline + allocation(published));
  console.log('PASS allocated output: atomic rename, concurrent publication, unique inodes, symlinks, I/O faults');
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(root, {recursive: true, force: true}));
