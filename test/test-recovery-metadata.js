'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const T = require('../tools/recovery-metadata.cjs');

if (process.argv[2] === 'interrupt') {
  T.publish({directory: process.argv[3], generation: 'interrupted',
    files: {'resume.json': T.json({generation: 2}), 'suite.json': T.json({generation: 2})},
    hook: stage => { if (stage === process.argv[4]) process.kill(process.pid, 'SIGKILL'); }});
  throw Error('interruption was not injected');
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-metadata-test-'));
try {
  {
  // An ordinary nested pin keeps its original path/bytes/SHA after deletion.
  // Only the explicit permanent-origin map supplies the reconstructed bytes.
  const deleted = path.join(temp, 'deleted-part.tar');
  fs.writeFileSync(deleted, 'exact recoverable transport');
  const declared = T.pin(deleted), recovered = path.join(temp, 'new-part.tar');
  fs.renameSync(deleted, recovered);
  const receipt = path.join(temp, 'transport.json');
  fs.writeFileSync(receipt, T.json({ordinary: declared}));
  const origins = [{...declared, origin: recovered}];
  const resolved = new T.Closure({resolve: T.originResolver(origins)});
  resolved.add(T.pin(receipt)); resolved.assertUnchanged();
  assert.deepEqual(resolved.files.get(declared.path), {...declared, origin: recovered});
  assert(!fs.existsSync(deleted));
  assert.throws(() => new T.Closure().add(T.pin(receipt)), /ENOENT/);
  assert.throws(() => T.originResolver([...origins, ...origins]), /unique exact/);
  assert.throws(() => T.originResolver(origins)({...declared, bytes: 1}), /conflicting mapped/);
  assert.throws(() => T.originResolver(origins)({...declared, sha256: '0'.repeat(64)}), /conflicting mapped/);
  fs.writeFileSync(recovered, 'corrupt');
  assert.throws(() => new T.Closure({resolve: T.originResolver(origins)}).add(T.pin(receipt)), /artifact drift/);
  }
  const raw = path.join(temp, 'raw.bin'); fs.writeFileSync(raw, Buffer.alloc(1048576, 73));
  const alias = path.join(temp, 'alias.bin'); fs.linkSync(raw, alias);
  const p = T.pin(raw), aliasPin = {...p, path: alias};
  const node = path.join(temp, 'node.json');
  fs.writeFileSync(node, T.json({copies: Array(50).fill(p), alias: aliasPin}));
  const tree = path.join(temp, 'tree.json');
  fs.writeFileSync(tree, T.json({copies: Array(40).fill(T.pin(node))}));
  const closure = new T.Closure(); closure.add(T.pin(tree));
  assert.equal(closure.files.size, 4);
  assert.equal(closure.stats.hashedFiles, 3, 'hardlink identity hashed once');
  assert.equal(closure.stats.jsonFiles, 2, 'repeated JSON expanded once');
  assert.equal(closure.stats.references, 92);
  assert.equal(closure.stats.hashedBytes, p.bytes + fs.statSync(node).size + fs.statSync(tree).size);
  for (const bad of [{...p, sha256: '0'.repeat(64)}, {...p, bytes: p.bytes + 1}]) {
    const conflicting = new T.Closure(); conflicting.add(p);
    assert.throws(() => conflicting.add(bad), /conflicting pin/);
    assert.throws(() => conflicting.add(p), /failed closure/);
  }
  const diagnostic = path.join(temp, 'historical-diagnostic.json');
  fs.writeFileSync(diagnostic, T.json({expected: p, actual: {...p, sha256: '0'.repeat(64)}}));
  const declared = new T.Closure(); declared.add(p);
  assert.throws(() => declared.add(T.pin(diagnostic)), /conflicting pin/,
    'a historical expected/actual comparison cannot be admitted as simultaneous recovery inputs');
  const poison = new T.Closure();
  assert.throws(() => poison.add({...p, sha256: '0'.repeat(64)}), /artifact drift/);
  assert.equal(poison.identities.size, 0, 'bad pin must not enter cache');
  assert.throws(() => poison.add(p), /failed closure/);
  assert.throws(() => poison.assertUnchanged(), /failed closure/);
  const missingBytes = new T.Closure(); missingBytes.add({path: raw, sha256: p.sha256});
  assert.throws(() => missingBytes.add({...p, bytes: 0}), /conflicting pin/);
  assert.throws(() => new T.Closure({maxReferences: 2}).add(T.pin(tree)), /reference bound/);
  assert.throws(() => new T.Closure({maxFiles: 1}).add(T.pin(tree)), /file bound/);
  assert.throws(() => new T.Closure({maxBytes: 2}).add(p), /byte bound/);
  const fd = fs.openSync(raw, 'r+'); fs.writeSync(fd, Buffer.from('changed'), 0, 7, 0); fs.closeSync(fd);
  assert.throws(() => closure.assertUnchanged(), /origin changed after validation/);
  assert.throws(() => new T.Closure().add(p), /artifact drift/);

  for (const stage of ['file', 'validated', 'sealed', 'renamed', 'before-visible']) {
    const dir = path.join(temp, stage);
    T.publish({directory: dir, generation: 'one', files: {
      'resume.json': T.json({generation: 1}), 'suite.json': T.json({generation: 1})}});
    const before = fs.readFileSync(path.join(dir, 'CURRENT.json'));
    const result = cp.spawnSync(process.execPath, [__filename, 'interrupt', dir, stage], {timeout: 10000});
    assert.equal(result.signal, 'SIGKILL');
    assert.deepEqual(fs.readFileSync(path.join(dir, 'CURRENT.json')), before);
    assert.equal(T.readGeneration(dir).manifest.generation, 'one');
    const after = T.publish({directory: dir, generation: 'two', files: {
      'resume.json': T.json({generation: 2}), 'suite.json': T.json({generation: 2})},
      validate: pending => assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pending, 'resume.json'))),
        JSON.parse(fs.readFileSync(path.join(pending, 'suite.json'))))});
    assert.equal(after.manifest.generation, 'two');
    assert.throws(() => T.publish({directory: dir, generation: 'two', files: {}}), /already exists/);
    fs.appendFileSync(path.join(after.directory, 'resume.json'), 'x');
    assert.throws(() => T.readGeneration(dir), /generation file drift/);
  }
  const reject = path.join(temp, 'reject');
  assert.throws(() => T.publish({directory: reject, generation: 'one', files: {'a.json': '{}'},
    validate: () => { throw Error('semantic conflict'); }}), /semantic conflict/);
  assert(!fs.existsSync(path.join(reject, 'CURRENT.json')));
  const altered = path.join(temp, 'altered');
  T.publish({directory: altered, generation: 'one', files: {'resume.json': '{}'}});
  assert.throws(() => T.publish({directory: altered, generation: 'two', files: {'resume.json': '{}'},
    validate: pending => fs.writeFileSync(path.join(pending, 'resume.json'), '{"changed":true}')}), /changed during validation/);
  assert.equal(T.readGeneration(altered).manifest.generation, 'one');
  console.log('PASS recovery metadata: identity validation, deduplicated bounded closure, conflicting pins, SIGKILL atomicity, validation and tamper rejection');
} finally { fs.rmSync(temp, {recursive: true, force: true}); }
