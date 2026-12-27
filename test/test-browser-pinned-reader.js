'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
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

  // The physical source view is only a way to obtain already-pinned bytes.
  // Git fallback still supplies immutable bytes for a dirty or absent path.
  const physical = path.join(root, 'physical-source');
  fs.mkdirSync(physical);
  const sourceFile = path.join(physical, gitPath);
  const oid = crypto.createHash('sha1').update('blob ' + gitBytes.length + '\0')
    .update(gitBytes).digest('hex');
  const sourcePin = {...pin(gitPath, gitBytes), oid};
  const sourceOptions = {root, repository: physical, commit, files: [sourcePin],
    media: [], module: {...pin('build/wine-assembly.wasm', moduleBytes), file: 'prepared.bin'}};
  let sourceControls = 0;
  function sourceControl(name, prepare, check, expectedGitCalls) {
    fs.rmSync(sourceFile, {force: true, recursive: true});
    prepare();
    const nativeGit = cp.execFileSync, calls = [];
    cp.execFileSync = function (file, args, options) {
      assert.equal(file, 'git', name);
      assert.deepEqual(args, ['show', commit + ':' + gitPath], name);
      assert.equal(options.cwd, physical, name);
      calls.push(args);
      return nativeGit.call(this, file, args, {...options, cwd: repository});
    };
    try {check(createPinnedReader(sourceOptions));}
    finally {cp.execFileSync = nativeGit;}
    assert.equal(calls.length, expectedGitCalls, name + ' immutable Git fallback count');
    sourceControls++;
  }
  const putSource = () => fs.writeFileSync(sourceFile, gitBytes);
  const validSource = sourceRead => assert.deepEqual(sourceRead(gitPath), gitBytes);
  sourceControl('exact SHA and OID uses physical bytes', putSource, validSource, 0);
  sourceControl('SHA-only existing pins use physical bytes', putSource, () => {
    const options = {...sourceOptions, files: [pin(gitPath, gitBytes)]};
    assert.deepEqual(createPinnedReader(options)(gitPath), gitBytes);
  }, 0);
  sourceControl('physical Git caller buffers remain isolated', putSource, sourceRead => {
    const first = sourceRead(gitPath), second = sourceRead(gitPath);
    assert.notStrictEqual(first, second);
    first.fill(0); second.fill(1); validSource(sourceRead);
    assert.deepEqual(fs.readFileSync(sourceFile), gitBytes);
  }, 0);
  sourceControl('later physical drift cannot replace cached immutable source', putSource, sourceRead => {
    validSource(sourceRead);
    fs.writeFileSync(sourceFile, Buffer.alloc(gitBytes.length, 88));
    validSource(sourceRead);
  }, 0);
  sourceControl('new reader rejects same-length physical drift', () => {
    fs.writeFileSync(sourceFile, Buffer.alloc(gitBytes.length, 88));
  }, validSource, 1);
  sourceControl('new reader rejects physical length drift', () => {
    fs.writeFileSync(sourceFile, Buffer.concat([gitBytes, Buffer.from([0])]));
  }, sourceRead => {
    const nativeRead = fs.readFileSync;
    fs.readFileSync = function (file, ...args) {
      assert.notEqual(file, sourceFile, 'known size mismatch is never read');
      return nativeRead.call(this, file, ...args);
    };
    try {validSource(sourceRead);} finally {fs.readFileSync = nativeRead;}
  }, 1);
  sourceControl('absent physical source uses Git', () => {}, validSource, 1);
  sourceControl('directory physical source uses Git', () => fs.mkdirSync(sourceFile), validSource, 1);
  const inside = path.join(physical, 'inside');
  fs.writeFileSync(inside, gitBytes);
  sourceControl('inside symlink uses Git', () => fs.symlinkSync(inside, sourceFile), validSource, 1);
  const outside = path.join(root, 'outside');
  fs.writeFileSync(outside, gitBytes);
  sourceControl('outside symlink even with exact bytes uses Git', () => {
    fs.symlinkSync(outside, sourceFile);
  }, validSource, 1);
  sourceControl('dangling symlink uses Git', () => fs.symlinkSync('absent', sourceFile), validSource, 1);
  sourceControl('unauthorized physical file never served', putSource, sourceRead => {
    assert.throws(() => sourceRead('inside'), /unauthorized pinned path/);
    assert.throws(() => sourceRead('../CLAUDE.md'), /noncanonical pinned path/);
  }, 0);
  sourceControl('wrong OID refuses even with exact SHA and Git fallback', putSource, () => {
    const wrong = {...sourceOptions, files: [{...sourcePin, oid: '0'.repeat(40)}]};
    assert.throws(() => createPinnedReader(wrong)(gitPath), /pinned Git OID/);
  }, 1);
  sourceControl('wrong pinned SHA refuses physical and immutable bytes', putSource, () => {
    const wrong = {...sourceOptions, files: [{...sourcePin, sha256: '0'.repeat(64)}]};
    assert.throws(() => createPinnedReader(wrong)(gitPath), /pinned SHA/);
  }, 1);
  sourceControl('wrong pinned length refuses physical and immutable bytes', putSource, () => {
    const wrong = {...sourceOptions, files: [{...sourcePin, bytes: gitBytes.length + 1}]};
    assert.throws(() => createPinnedReader(wrong)(gitPath), /pinned length/);
  }, 1);
  sourceControl('malformed OID refuses before reads', putSource, () => {
    for (const bad of [null, '', 'HEAD', 'z'.repeat(40)])
      assert.throws(() => createPinnedReader({...sourceOptions,
        files: [{...sourcePin, oid: bad}]}), /invalid pinned Git OID/);
  }, 0);
  const largeFile = path.join(physical, 'oversize-source');
  const largeFD = fs.openSync(largeFile, 'wx');
  try {fs.ftruncateSync(largeFD, 24e6 + 1);} finally {fs.closeSync(largeFD);}
  const nativeRead = fs.readFileSync, boundedGit = cp.execFileSync;
  let limitedFallback = 0;
  fs.readFileSync = function (file, ...args) {
    assert.notEqual(file, largeFile, 'oversize physical source is never read');
    return nativeRead.call(this, file, ...args);
  };
  cp.execFileSync = function (file, args, options) {
    assert.equal(file, 'git');
    assert.deepEqual(args, ['show', commit + ':oversize-source']);
    assert.equal(options.maxBuffer, 24e6);
    limitedFallback++;
    throw Object.assign(Error('authored maxBuffer refusal'), {code: 'ENOBUFS'});
  };
  try {
    const largeRead = createPinnedReader({...sourceOptions,
      files: [{path: 'oversize-source', bytes: 24e6 + 1, sha256: '0'.repeat(64)}]});
    assert.throws(() => largeRead('oversize-source'), /maxBuffer refusal/);
    assert.equal(limitedFallback, 1);
    sourceControls++;
  } finally {fs.readFileSync = nativeRead; cp.execFileSync = boundedGit;}
  // A directory symlink is rejected too, even when its target is in the view.
  fs.mkdirSync(path.join(physical, 'real-directory'));
  fs.writeFileSync(path.join(physical, 'real-directory', 'file'), gitBytes);
  fs.symlinkSync('real-directory', path.join(physical, 'linked-directory'));
  const nativeGit = cp.execFileSync;
  let directoryFallback = 0;
  cp.execFileSync = function (file, args, options) {
    assert.equal(file, 'git');
    assert.deepEqual(args, ['show', commit + ':linked-directory/file']);
    directoryFallback++;
    return Buffer.from(gitBytes); // Authored immutable-object response.
  };
  try {
    const linkedRead = createPinnedReader({...sourceOptions,
      files: [{...sourcePin, path: 'linked-directory/file'}]});
    assert.deepEqual(linkedRead('linked-directory/file'), gitBytes);
    assert.equal(directoryFallback, 1);
    sourceControls++;
  } finally {cp.execFileSync = nativeGit;}
  console.log('pinned reader physical source controls PASS ' + sourceControls);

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
