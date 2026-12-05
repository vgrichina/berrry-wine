'use strict';
// Small authored TREE/TFIL fixtures; no guest, Worker or child process runs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createProcessTree, encodeFiles } = require('../lib/snapshot/process-tree');

const desc = { tag: '21', kind: 'vfs' };
const data = Buffer.from('tiny child snapshot');
const files = encodeFiles([['first.txt', Buffer.from('first')], ['nested/second.txt', Buffer.from('second')]]);
const chunks = fil => [{ tag: 'TREE', id: desc.tag, data },
  ...(fil === null ? [] : [{ tag: 'TFIL', id: desc.tag, data: fil }])];

// Redirect only this synchronous fixture's temp creation, and always retire
// its files/listener even when running against a defective implementation.
function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-tree-cleanup-'));
  const oldTmpdir = os.tmpdir, listeners = new Set(process.listeners('exit'));
  const original = { writeFileSync: fs.writeFileSync, mkdtempSync: fs.mkdtempSync, rmSync: fs.rmSync };
  os.tmpdir = () => root;
  const foreign = path.join(root, 'wa-child-foreign');
  fs.mkdirSync(foreign); fs.writeFileSync(path.join(foreign, 'sentinel'), 'foreign');
  const tree = createProcessTree({ active: true, getArg: () => null, log: () => {} });
  const retained = () => fs.readdirSync(root).flatMap(name => name === 'wa-child-foreign' ? [] :
    name.startsWith('wa-tree-') ? fs.readdirSync(path.join(root, name)).map(file => name + '/' + file) : [name]);
  const cleanup = () => {
    Object.assign(fs, original); os.tmpdir = oldTmpdir;
    assert.equal(fs.readFileSync(path.join(foreign, 'sentinel'), 'utf8'), 'foreign');
    for (const listener of process.listeners('exit')) if (!listeners.has(listener)) {
      listener(); process.removeListener('exit', listener);
    }
    fs.rmSync(root, { recursive: true, force: true });
  };
  let result;
  try { result = fn({ root, tree, retained, original }); }
  catch (error) { cleanup(); throw error; }
  if (result && typeof result.then === 'function') return result.finally(cleanup);
  cleanup();
  return result;
}

test('every truncated TFIL prefix refuses without leaving restore staging', () => {
  for (let length = 0; length < files.length; length++) fixture(({ tree, retained }) => {
    let calls = 0;
    tree.setRespawn(() => { calls++; });
    assert.throws(() => tree.restore([desc], chunks(files.subarray(0, length))), /snapshot: truncated HOST /);
    assert.equal(calls, 0, `prefix ${length} never reaches respawn`);
    assert.deepEqual(retained(), [], `prefix ${length} leaves no payload or child files`);
  });
});

for (const stage of ['load write', 'child directory', 'second child file', 'respawn with files', 'respawn without files']) {
  test(`failed ${stage} retires owned staging and preserves the exact error`, () => fixture(({ tree, retained, original }) => {
    const error = Object.assign(new Error('authored ' + stage + ' refusal'), { code: 'EIO' });
    let calls = 0;
    tree.setRespawn(() => { calls++; throw error; });
    if (stage === 'load write' || stage === 'second child file') fs.writeFileSync = (file, bytes, ...rest) => {
      if (stage === 'load write' && file.endsWith('.wasnap') || stage === 'second child file' && file.endsWith('second.txt')) {
        original.writeFileSync(file, bytes.subarray(0, 1), ...rest);
        throw error;
      }
      return original.writeFileSync(file, bytes, ...rest);
    };
    if (stage === 'child directory') fs.mkdtempSync = prefix => {
      if (path.basename(prefix) === 'wa-child-') throw error;
      return original.mkdtempSync(prefix);
    };
    assert.throws(() => tree.restore([desc], chunks(stage === 'respawn without files' ? null : files)), e => e === error);
    assert.equal(calls, stage.startsWith('respawn') ? 1 : 0);
    assert.deepEqual(retained(), []);
  }));
}

for (const refused of ['files', 'load']) test(`cleanup refusal for ${refused} preserves respawn error and attempts both resources`, () => fixture(({ tree, retained, original }) => {
  const error = new Error('original respawn failure');
  let loadFile, filesDir, cleanupCalls = [];
  tree.setRespawn((d, load, dir) => { loadFile = load; filesDir = dir; throw error; });
  fs.rmSync = (file, ...rest) => {
    cleanupCalls.push(file);
    if (file === (refused === 'files' ? filesDir : loadFile)) throw new Error('authored cleanup refusal');
    return original.rmSync(file, ...rest);
  };
  assert.throws(() => tree.restore([desc], chunks(files)), e => e === error);
  assert.ok(cleanupCalls.includes(loadFile));
  assert.ok(cleanupCalls.includes(filesDir));
  assert.equal(fs.existsSync(loadFile), refused === 'load');
  assert.equal(fs.existsSync(filesDir), refused === 'files');
  assert.equal(retained().length, 1, 'only the unremovable resource remains observable');
}));

test('successful handoff keeps load file until hello and transfers private files', async () => {
  await fixture(async ({ tree, retained }) => {
    const child = new EventEmitter(); child.connected = true;
    child.send = message => {
      if (message.t === 'tree-step') child.emit('message', { t: 'tree-done' });
    };
    let loadFile, filesDir;
    tree.setRespawn((d, load, dir) => {
      loadFile = load; filesDir = dir;
      assert.deepEqual(fs.readFileSync(load), data);
      assert.equal(fs.readFileSync(path.join(dir, 'first.txt'), 'utf8'), 'first');
      assert.equal(fs.readFileSync(path.join(dir, 'nested/second.txt'), 'utf8'), 'second');
      tree.adopt(child, d.tag, () => ({ desc: d }), load);
    });
    tree.restore([desc], chunks(files));
    assert.equal(retained().length, 2);
    assert.ok(fs.existsSync(loadFile));
    child.emit('message', { t: 'tree-hello' });
    await tree.step();
    assert.equal(fs.existsSync(loadFile), false);
    assert.ok(fs.existsSync(filesDir), 'successful respawn owns the private directory');
    tree.release();
  });
});

test('optional TFIL and empty tree still succeed without allocating child files', () => fixture(({ tree, retained }) => {
  tree.restore([], []);
  assert.deepEqual(retained(), []);
  let calls = 0;
  tree.setRespawn((d, load, dir) => {
    calls++;
    assert.equal(dir, null);
    assert.deepEqual(fs.readFileSync(load), data);
  });
  tree.restore([desc], chunks(null));
  assert.equal(calls, 1);
  assert.equal(retained().length, 1, 'successful handoff retains the load file');
}));
