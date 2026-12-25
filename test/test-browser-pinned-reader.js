'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {hash, createPinnedReader, createPinnedHandler} = require('../tools/browser-pinned-media.cjs');

const repository = path.resolve(__dirname, '..');
const commit = cp.execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repository, encoding: 'utf8'}).trim();
const gitPath = 'CLAUDE.md';
const gitBytes = cp.execFileSync('git', ['show', commit + ':' + gitPath], {cwd: repository});
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pinned-reader-test-'));
const pin = (p, bytes) => ({path: p, bytes: bytes.length, sha256: hash(bytes)});
const payload = Buffer.from('authored media payload');
const moduleBytes = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const diskPaths = [
  {request: 'binaries/demo/data.bin', file: 'test/binaries/demo/data.bin', bytes: payload},
  {request: 'build/wine-assembly.wasm', file: 'prepared.bin', bytes: moduleBytes},
];

try {
  for (const row of diskPaths) {
    fs.mkdirSync(path.dirname(path.join(root, row.file)), {recursive: true});
    fs.writeFileSync(path.join(root, row.file), row.bytes);
  }
  fs.writeFileSync(path.join(root, 'empty.bin'), Buffer.alloc(0));
  const read = createPinnedReader({root, repository, commit,
    files: [pin(gitPath, gitBytes)],
    media: [pin(diskPaths[0].file, payload), pin('empty.bin', Buffer.alloc(0))],
    module: {...pin(diskPaths[1].request, moduleBytes), file: diskPaths[1].file}});

  // Cached Git bytes must survive mutations of any previously returned buffer.
  const firstGit = read(gitPath), secondGit = read(gitPath);
  firstGit.fill(0);
  assert.deepEqual(secondGit, gitBytes);
  secondGit.fill(1);
  assert.deepEqual(read(gitPath), gitBytes);

  for (const row of diskPaths) {
    const file = path.join(root, row.file);
    const nativeRead = fs.readFileSync;
    let first, second, diskBuffer;
    fs.readFileSync = function (p, ...args) {
      const bytes = nativeRead.call(this, p, ...args);
      if (p === file) diskBuffer = bytes;
      return bytes;
    };
    try {
      first = read(row.request);
      assert.strictEqual(first, diskBuffer, row.request + ' returns fresh disk buffer directly');
      second = read(row.request);
      assert.strictEqual(second, diskBuffer, row.request + ' returns next fresh disk buffer directly');
      assert.notStrictEqual(first, second, row.request + ' rereads every request');
    } finally {
      fs.readFileSync = nativeRead;
    }
    first.fill(0xff);
    assert.deepEqual(second, row.bytes, row.request + ' independent returned bytes');
    second.fill(0);
    assert.deepEqual(fs.readFileSync(file), row.bytes, row.request + ' disk unaffected');
    assert.deepEqual(read(row.request), row.bytes, row.request + ' fresh read after caller mutation');

    // Both media and the separately mapped module must be revalidated each time.
    fs.writeFileSync(file, Buffer.alloc(row.bytes.length, 0x55));
    assert.throws(() => read(row.request), /pinned SHA/);
    fs.writeFileSync(file, Buffer.concat([row.bytes, Buffer.from([0])]));
    assert.throws(() => read(row.request), /pinned length/);
    fs.unlinkSync(file);
    assert.throws(() => read(row.request), /ENOENT/);
    fs.writeFileSync(file, row.bytes);
    assert.deepEqual(read(row.request), row.bytes, row.request + ' restored valid bytes');
  }
  assert.deepEqual(read('empty.bin'), Buffer.alloc(0));

  // A bad member must not hide valid members or contribute bytes to WAB1.
  const memberPaths = [diskPaths[0].request, diskPaths[1].request, 'empty.bin', gitPath];
  fs.writeFileSync(path.join(root, diskPaths[1].file), Buffer.alloc(moduleBytes.length));
  let bundle;
  createPinnedHandler(read)({url: '/__bundle?' + new URLSearchParams(memberPaths.map(p => ['f', p]))}, {
    writeHead(status) {assert.equal(status, 200);},
    end(bytes) {bundle = bytes;},
  });
  assert.equal(bundle.subarray(0, 4).toString(), 'WAB1');
  const payloadOffset = 8 + bundle.readUInt32LE(4);
  assert.deepEqual(JSON.parse(bundle.subarray(8, payloadOffset)), [
    {f: memberPaths[0], size: payload.length}, {f: memberPaths[1], status: 404},
    {f: 'empty.bin', size: 0}, {f: gitPath, size: gitBytes.length},
  ]);
  assert.deepEqual(bundle.subarray(payloadOffset), Buffer.concat([payload, gitBytes]));

  fs.writeFileSync(path.join(root, 'empty.bin'), Buffer.from([0]));
  assert.throws(() => read('empty.bin'), /pinned length/);
  console.log('pinned reader: Git/media/module caller isolation and fresh revalidation PASS');
} finally {
  fs.rmSync(root, {recursive: true, force: true});
}

// Discover the existing HTTP/WAB1/fail-closed coverage through the unit tier too.
require('./test-browser-pinned-media.cjs');
