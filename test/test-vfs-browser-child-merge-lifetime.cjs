'use strict';

const assert = require('assert');
const { VirtualFS } = require('../lib/filesystem');
const file = 'c:\\merge\\file.bin';
const rw = 0xc0000000;
let passed = 0, failed = 0;

function put(vfs, path, bytes) {
  const h = vfs.createFile(path, rw, 2);
  assert(h);
  assert(vfs.writeFile(h, Uint8Array.from(bytes), bytes.length).ok);
  vfs.closeHandle(h);
}
function fixture() {
  const parent = new VirtualFS();
  put(parent, file, []);
  const before = new Map(parent.files);
  const child = new VirtualFS();
  child.files = new Map(before);
  child.dirs = new Set(parent.dirs);
  // Child state transport replaces changed entries; do not mutate a shared
  // inherited entry while preparing the synthetic child's completed state.
  const writer = new VirtualFS();
  put(writer, file, [7, 8, 9]);
  child.files.set(file, writer.files.get(file));
  return { parent, before, child };
}
function watch(vfs, handle, filter, signal) {
  assert(vfs.registerChangeNotification(handle, 'c:\\merge', true, filter,
    { signal, reset: () => true, close: () => true }));
}
function caught(fn, expected) {
  let threw = false;
  try { fn(); } catch (value) { threw = true; assert.strictEqual(value, expected); }
  assert(threw, 'expected exact observer exception');
}
function test(name, fn) {
  const f = fixture();
  try { fn(f); passed++; console.log('PASS ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.stack); }
  finally {
    for (const vfs of [f.parent, f.child]) {
      for (const [h, r] of vfs.handles) if (!r.closed) VirtualFS.prototype.closeHandle.call(vfs, h);
      for (const h of vfs.changeNotifications.keys()) vfs.closeChangeNotification(h);
      assert([...vfs.handles.values()].every(r => r.closed && r.fileOwner.refs === 0 && !r.fileOwner.locks.size));
      assert.strictEqual(vfs.changeNotifications.size, 0);
    }
  }
}
function merge(f, allowed) { return f.parent.mergeChildFrom(f.before, f.child, allowed); }
function noOpen(vfs) { assert([...vfs.handles.values()].every(r => r.closed), 'merge handle must retire'); }

for (const filter of [8, 16]) {
  for (const value of [undefined, null, false, 0, 'write observer', { sentinel: true }]) {
    test(`real ${filter === 8 ? 'SIZE' : 'LAST_WRITE'} observer throws ${String(value)}`, f => {
      const { parent } = f;
      let own;
      watch(parent, 101, filter, () => {
        // LAST_WRITE also observes CREATE_ALWAYS. Rearm it for the write.
        if (!parent.files.get(file).data.length) {
          assert(parent.nextChangeNotification(101));
          return;
        }
        own = [...parent.handles].find(([, r]) => !r.closed)[0];
        assert.strictEqual(parent.lockFile(own, 0, 0, 1, 0), 0);
        throw value;
      });
      caught(() => merge(f), value);
      assert.deepStrictEqual([...parent.files.get(file).data], [7, 8, 9], 'written bytes remain');
      assert.strictEqual(parent.getOpenFile(own), null, 'returned merge handle must retire');
      assert.strictEqual(parent.handles.get(own).fileOwner.locks.size, 0);
      noOpen(parent);
    });
  }
}
test('first write exception survives a secondary cleanup exception', f => {
  const close = f.parent.closeHandle.bind(f.parent);
  f.parent.closeHandle = h => { close(h); throw new Error('secondary close'); };
  watch(f.parent, 101, 8, () => { throw undefined; });
  caught(() => merge(f), undefined);
  noOpen(f.parent);
});
test('successful write propagates its close exception after retiring the handle', f => {
  const close = f.parent.closeHandle.bind(f.parent);
  const value = { close: true };
  f.parent.closeHandle = h => { close(h); throw value; };
  caught(() => merge(f), value);
  noOpen(f.parent);
});
for (const duplicate of [false, true]) test(`reentrant ${duplicate ? 'duplicate' : 'independent open'} and locks survive`, f => {
  const vfs = f.parent;
  let own, peer;
  watch(vfs, 101, 8, () => {
    own = [...vfs.handles].find(([, r]) => !r.closed)[0];
    assert.strictEqual(vfs.lockFile(own, 0, 0, 1, 0), 0);
    peer = duplicate ? vfs.duplicateFileHandle(own, 0, false, 2) : vfs.createFile(file, rw, 3);
    if (!duplicate) assert.strictEqual(vfs.lockFile(peer, 1, 0, 1, 0), 0);
    throw null;
  });
  caught(() => merge(f), null);
  assert.strictEqual(vfs.getOpenFile(own), null);
  const record = vfs.getOpenFile(peer);
  assert(record);
  assert.strictEqual(record.fileOwner.refs, 1);
  assert.strictEqual(record.fileOwner.locks.size, 1);
  const other = vfs.createFile(file, rw, 3);
  assert.strictEqual(vfs.lockFile(other, duplicate ? 0 : 1, 0, 1, 0), 33);
  if (!duplicate) assert.strictEqual(vfs.lockFile(other, 0, 0, 1, 0), 0);
  vfs.closeHandle(peer);
  assert.strictEqual(vfs.lockFile(other, duplicate ? 0 : 1, 0, 1, 0), 0);
});
test('observer closes merge handle, opens peer, then throws', f => {
  let own, peer;
  watch(f.parent, 101, 8, () => {
    own = [...f.parent.handles].find(([, r]) => !r.closed)[0];
    f.parent.closeHandle(own);
    peer = f.parent.createFile(file, rw, 3);
    throw false;
  });
  caught(() => merge(f), false);
  assert.strictEqual(f.parent.handles.get(own).fileOwner.refs, 0);
  assert(f.parent.getOpenFile(peer));
});
test('real lock-conflicted write is not counted; deletion still follows', f => {
  put(f.parent, 'c:\\merge\\gone', [1]);
  f.before.set('c:\\merge\\gone', f.parent.files.get('c:\\merge\\gone'));
  const peer = f.parent.createFile(file, rw, 3);
  assert.strictEqual(f.parent.lockFile(peer, 0, 0, 3, 0), 0);
  assert.deepStrictEqual(merge(f), { written: 0, deleted: 1 });
  assert.strictEqual(f.parent.files.get(file).data.length, 0, 'CREATE_ALWAYS truncation remains');
  assert(f.parent.getOpenFile(peer));
  assert.strictEqual([...f.parent.handles.values()].filter(r => !r.closed).length, 1);
});
test('delegated real partial write is not counted as a complete child write', f => {
  const write = f.parent.writeFile.bind(f.parent);
  f.parent.writeFile = (h, bytes, count) => write(h, bytes, count - 1);
  assert.deepStrictEqual(merge(f), { written: 0, deleted: 0 });
  assert.deepStrictEqual([...f.parent.files.get(file).data], [7, 8]);
  noOpen(f.parent);
});
test('creation observer failure retires the unreturned handle', f => {
  watch(f.parent, 101, 16, () => { throw undefined; });
  caught(() => merge(f), undefined);
  noOpen(f.parent);
  assert.strictEqual(f.parent.files.get(file).data.length, 0);
});
test('ordinary ordering, first error, and later files/deletions untouched', f => {
  const order = [];
  f.child.files.set('c:\\merge\\later', { data: Uint8Array.of(2) });
  put(f.parent, 'c:\\merge\\gone', [3]);
  f.before.set('c:\\merge\\gone', f.parent.files.get('c:\\merge\\gone'));
  watch(f.parent, 101, 8, () => { order.push(101); f.parent.files.get(file).attrs = 0x21; });
  watch(f.parent, 102, 8, () => { order.push(102); throw 0; });
  watch(f.parent, 103, 8, () => order.push(103));
  caught(() => merge(f), 0);
  assert.deepStrictEqual(order, [101, 102]);
  assert.strictEqual(f.parent.files.get(file).attrs, 0x21);
  assert(!f.parent.files.has('c:\\merge\\later'));
  assert(f.parent.files.has('c:\\merge\\gone'));
  assert(f.parent.changeNotifications.get(103).armed);
  noOpen(f.parent);
});
test('observer deletion remains and post-write naming failure retires handle', f => {
  watch(f.parent, 101, 8, () => { assert(f.parent.deleteFile(file)); });
  assert.throws(() => merge(f), TypeError);
  assert(!f.parent.files.has(file));
  noOpen(f.parent);
});
test('post-write name getter preserves exact first error and retires handle', f => {
  Object.defineProperty(f.child.files.get(file), 'name', { get() { throw undefined; } });
  caught(() => merge(f), undefined);
  assert.deepStrictEqual([...f.parent.files.get(file).data], [7, 8, 9]);
  noOpen(f.parent);
});
test('successful observer duplicate retains its own lifetime and shared lock', f => {
  let own, alias;
  watch(f.parent, 101, 8, () => {
    own = [...f.parent.handles].find(([, r]) => !r.closed)[0];
    assert.strictEqual(f.parent.lockFile(own, 0, 0, 1, 0), 0);
    alias = f.parent.duplicateFileHandle(own, 0, false, 2);
  });
  assert.deepStrictEqual(merge(f), { written: 1, deleted: 0 });
  assert.strictEqual(f.parent.getOpenFile(own), null);
  assert.strictEqual(f.parent.getOpenFile(alias).fileOwner.refs, 1);
  assert.strictEqual(f.parent.getOpenFile(alias).fileOwner.locks.size, 1);
});
test('success, empty write, inherited/current/lazy skips, exclusions and deletion', f => {
  const { parent, child, before } = f;
  put(parent, 'c:\\merge\\keep', [1]);
  const keep = parent.files.get('c:\\merge\\keep');
  before.set('c:\\merge\\keep', keep);
  child.files.set('c:\\merge\\keep', keep);
  child.files.set('c:\\merge\\empty', { data: new Uint8Array(0), name: 'Empty' });
  child.files.set('c:\\merge\\current', keep);
  parent.files.set('c:\\merge\\current', keep);
  child.files.set('c:\\merge\\lazy', { _provider: {}, get data() { throw Error('lazy read'); } });
  child.files.set('c:\\merge\\excluded', { get data() { throw Error('excluded read'); } });
  child.dirs.add('c:\\merge\\excluded-dir');
  put(parent, 'c:\\merge\\gone', [1]);
  before.set('c:\\merge\\gone', parent.files.get('c:\\merge\\gone'));
  put(parent, 'c:\\merge\\excluded-delete', [1]);
  before.set('c:\\merge\\excluded-delete', parent.files.get('c:\\merge\\excluded-delete'));
  const order = [];
  for (const h of [101, 102]) watch(parent, h, 8, () => order.push(h));
  assert.deepStrictEqual(merge(f, p => !p.includes('excluded')), { written: 2, deleted: 1 });
  assert.deepStrictEqual(order, [101, 102]);
  assert.strictEqual(parent.files.get('c:\\merge\\keep'), keep);
  assert.strictEqual(parent.files.get('c:\\merge\\empty').name, 'Empty');
  assert(parent.files.has('c:\\merge\\excluded-delete'));
  assert(!parent.dirs.has('c:\\merge\\excluded-dir'));
  noOpen(parent);
});
console.log(`VFS browser child merge lifetime: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
