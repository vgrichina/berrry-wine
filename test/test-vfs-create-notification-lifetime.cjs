'use strict';

const assert = require('assert');
const { VirtualFS } = require('../lib/filesystem');
const path = 'c:\\notify\\file.bin';
const rw = 0xc0000000;
let passed = 0, failed = 0;
function state(vfs) {
  return [...vfs.handles].map(([handle, r]) => ({ handle, closed: !!r.closed,
    entryIsCurrent: r.entry === vfs.files.get(r.path), refs: r.fileOwner.refs,
    locks: r.fileOwner.locks.size, open: vfs.getOpenFile(handle) === r }));
}
function test(name, fn) {
  const vfs = new VirtualFS();
  vfs.ensureParentDirs(path);
  try { fn(vfs); passed++; console.log('PASS ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.stack); }
  finally {
    for (const [h, r] of vfs.handles) if (!r.closed) vfs.closeHandle(h);
    for (const h of vfs.changeNotifications.keys()) vfs.closeChangeNotification(h);
    assert([...vfs.handles.values()].every(r => r.closed && r.fileOwner.refs === 0));
    assert.strictEqual(vfs.changeNotifications.size, 0);
  }
}
function watch(vfs, h, signal) {
  assert(vfs.registerChangeNotification(h, 'c:\\notify', false, 0x19,
    { signal, reset: () => true, close: () => true }));
}
function seed(vfs) {
  const h = vfs.createFile(path, rw, 1);
  assert(vfs.writeFile(h, Uint8Array.of(1, 2, 3), 3).ok);
  vfs.closeHandle(h);
  return vfs.files.get(path);
}
function caught(fn, expected) {
  let didThrow = false;
  try { fn(); } catch (value) { didThrow = true; assert.strictEqual(value, expected); }
  assert(didThrow, 'observer must throw before the caller receives a result');
}
for (const api of ['createFile', 'createFileResult']) {
  for (const [label, exists, creation] of [
    ['new CREATE_NEW', false, 1], ['new CREATE_ALWAYS', false, 2],
    ['new OPEN_ALWAYS', false, 4], ['existing CREATE_ALWAYS', true, 2],
    ['existing TRUNCATE_EXISTING', true, 5],
  ]) test(`${api}: ${label} throwing observer`, vfs => {
    const entry = exists ? seed(vfs) : null;
    const thrown = { sentinel: label };
    let acquired, record, during;
    const before = state(vfs);
    watch(vfs, 101, () => {
      [acquired, record] = [...vfs.handles].find(([, r]) => !r.closed);
      assert.strictEqual(record.fileOwner.refs, 1);
      assert.strictEqual(vfs.lockFile(acquired, 0, 0, 1, 0), 0);
      during = state(vfs);
      throw thrown;
    });
    caught(() => vfs[api](path, rw, creation), thrown);
    console.log(JSON.stringify({ label, api, firstThrownIdentity: true, thrown, before, during,
      after: state(vfs), size: vfs.files.get(path).data.length }));
    assert(record.closed, 'unreturned handle must be retired');
    assert.strictEqual(record.fileOwner.refs, 0);
    assert.strictEqual(record.fileOwner.locks.size, 0);
    assert.strictEqual(vfs.getOpenFile(acquired), null);
    assert.strictEqual(vfs.files.get(path).data.length, 0, 'mutation remains');
    if (entry) assert.strictEqual(vfs.files.get(path), entry);
    vfs.closeChangeNotification(101);
    const reopened = vfs.createFile(path, rw, 3);
    assert(reopened);
    assert.strictEqual(vfs.lockFile(reopened, 0, 0, 1, 0), 0, 'no orphan lock');
    assert(vfs.writeFile(reopened, Uint8Array.of(9), 1).ok);
  });
}
test('successful observers preserve order and return an open handle', vfs => {
  const order = [];
  for (const h of [101, 102, 103]) watch(vfs, h, () => order.push(h));
  const result = vfs.createFileResult(path, rw, 1);
  assert.deepStrictEqual(order, [101, 102, 103]);
  assert.strictEqual(result.error, 0);
  assert(vfs.getOpenFile(result.handle));
  assert.strictEqual(vfs.handles.get(result.handle).fileOwner.refs, 1);
});
test('first thrown value stops later observers without rolling back earlier ones', vfs => {
  const order = [];
  watch(vfs, 101, () => { order.push(101); vfs.files.get(path).attrs = 0x21; });
  watch(vfs, 102, () => { order.push(102); throw undefined; });
  watch(vfs, 103, () => order.push(103));
  caught(() => vfs.createFile(path, rw, 1), undefined);
  assert.deepStrictEqual(order, [101, 102]);
  assert.strictEqual(vfs.files.get(path).attrs, 0x21);
  assert.strictEqual(vfs.changeNotifications.get(101).armed, false);
  assert.strictEqual(vfs.changeNotifications.get(102).armed, false);
  assert.strictEqual(vfs.changeNotifications.get(103).armed, true);
  assert([...vfs.handles.values()].every(r => r.closed));
});
for (const creation of [3, 4]) test(`existing open ${creation} does not notify`, vfs => {
  const entry = seed(vfs);
  watch(vfs, 101, () => { throw new Error('ordinary open must not notify'); });
  const result = vfs.createFileResult(path, rw, creation);
  assert(result.handle);
  assert.strictEqual(result.error, creation === 4 ? 183 : 0);
  assert.strictEqual(vfs.files.get(path), entry);
  assert.strictEqual(entry.data.length, 3);
  assert(vfs.changeNotifications.get(101).armed);
});
test('reentrant independent open and its lock survive failed creation', vfs => {
  const thrown = new Error('outer notification');
  let own, peer;
  watch(vfs, 101, () => {
    own = [...vfs.handles.keys()][0];
    assert.strictEqual(vfs.lockFile(own, 0, 0, 1, 0), 0);
    peer = vfs.createFile(path, rw, 3);
    assert.strictEqual(vfs.lockFile(peer, 1, 0, 1, 0), 0);
    throw thrown;
  });
  caught(() => vfs.createFile(path, rw, 1), thrown);
  assert.strictEqual(vfs.getOpenFile(own), null);
  assert(vfs.getOpenFile(peer));
  assert.strictEqual(vfs.handles.get(peer).fileOwner.refs, 1);
  assert.strictEqual(vfs.handles.get(peer).fileOwner.locks.size, 1);
  vfs.closeChangeNotification(101);
  const third = vfs.createFile(path, rw, 3);
  assert.strictEqual(vfs.lockFile(third, 0, 0, 1, 0), 0);
  assert.strictEqual(vfs.lockFile(third, 1, 0, 1, 0), 33);
});
test('reentrant duplicate retains shared ownership and locks until its own close', vfs => {
  let own, alias;
  watch(vfs, 101, () => {
    own = [...vfs.handles.keys()][0];
    assert.strictEqual(vfs.lockFile(own, 0, 0, 1, 0), 0);
    alias = vfs.duplicateFileHandle(own, 0, false, 2);
    throw null;
  });
  caught(() => vfs.createFile(path, rw, 1), null);
  assert.strictEqual(vfs.getOpenFile(own), null);
  const record = vfs.getOpenFile(alias);
  assert(record);
  assert.strictEqual(record.fileOwner.refs, 1);
  assert.strictEqual(record.fileOwner.locks.size, 1);
  vfs.closeChangeNotification(101);
  const other = vfs.createFile(path, rw, 3);
  assert.strictEqual(vfs.lockFile(other, 0, 0, 1, 0), 33);
  vfs.closeHandle(alias);
  assert.strictEqual(vfs.lockFile(other, 0, 0, 1, 0), 0);
});
test('observer can close outer handle and create another before throwing', vfs => {
  let own, peer;
  watch(vfs, 101, () => {
    own = [...vfs.handles.keys()][0];
    vfs.closeHandle(own);
    peer = vfs.createFile(path, rw, 3);
    throw 0;
  });
  caught(() => vfs.createFile(path, rw, 1), 0);
  assert.strictEqual(vfs.handles.get(own).fileOwner.refs, 0);
  assert(vfs.getOpenFile(peer));
  assert.strictEqual(vfs.handles.get(peer).fileOwner.refs, 1);
});
test('reentrant creation keeps its handle and ordinary pending notification', vfs => {
  let nested;
  const signals = [];
  watch(vfs, 101, () => {
    signals.push(101);
    nested = vfs.createFile('c:\\notify\\nested.bin', rw, 1);
    throw false;
  });
  watch(vfs, 102, () => signals.push(102));
  caught(() => vfs.createFile(path, rw, 1), false);
  assert.deepStrictEqual(signals, [101, 102], 'second watch observes nested creation first');
  assert(vfs.getOpenFile(nested));
  assert.strictEqual([...vfs.handles.values()].filter(r => !r.closed).length, 1);
  assert(vfs.files.has(path));
  assert(vfs.files.has('c:\\notify\\nested.bin'));
  assert(vfs.changeNotifications.get(101).pending);
  assert.strictEqual(vfs.changeNotifications.get(102).pending, false,
    'outer delivery stopped at the first throwing watch');
});
console.log(`VFS creation notification lifetime: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
