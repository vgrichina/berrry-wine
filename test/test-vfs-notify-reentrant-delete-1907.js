'use strict';

const assert = require('assert');
const { VirtualFS } = require('../lib/filesystem');

const path = 'c:\\notify-delete\\file.bin';
const rw = 0xc0000000;
let passed = 0;

// Exercise the real synchronous notification boundary, including the nested
// deletion notification. No callback throws: the initiating call must return
// without restoring either the file or the handle that the listener retired.
function exercise(api, creation, writing) {
  const vfs = new VirtualFS();
  vfs.ensureParentDirs(path);
  let handle, record, entry, signals = 0, returned = false;
  try {
    if (writing || creation === 5) {
      handle = vfs.createFile(path, rw, 1);
      if (!writing) assert(vfs.closeHandle(handle));
    }
    assert(vfs.registerChangeNotification(101, 'c:\\notify-delete', false,
      writing ? 0x18 : 0x11, {
        signal() {
          assert.strictEqual(returned, false);
          signals++;
          const live = [...vfs.handles].filter(([, r]) => !r.closed);
          assert.strictEqual(live.length, 1);
          [handle, record] = live[0];
          entry = vfs.files.get(path);
          assert.strictEqual(record.entry, entry);
          assert.deepStrictEqual([...entry.data], writing ? [7, 8, 9] : []);
          assert.strictEqual(record.pos, writing ? 3 : 0);
          assert.strictEqual(vfs.lockFile(handle, 0, 0, 1, 0), 0);
          assert(vfs.closeHandle(handle));
          assert(vfs.deleteFile(path));
          assert.strictEqual(record.fileOwner.refs, 0);
          assert.strictEqual(record.fileOwner.locks.size, 0);
          return true;
        },
        reset: () => true,
        close: () => true,
      }));

    const result = writing
      ? vfs.writeFile(handle, Uint8Array.of(7, 8, 9), 3)
      : vfs[api](path, rw, creation);
    returned = true;
    if (writing) assert.deepStrictEqual(result, { ok: true, bytesWritten: 3 });
    else if (api === 'createFileResult') {
      assert.deepStrictEqual(result, { handle, error: 0 });
    } else assert.strictEqual(result, handle);
    assert.strictEqual(signals, 1);
    assert.strictEqual(vfs.files.has(path), false, 'return must not resurrect the deleted entry');
    assert.strictEqual(vfs.getOpenFile(handle), null);
    assert.strictEqual(vfs.handles.get(handle), record, 'closed tombstone retains identity');
    assert.strictEqual(record.closed, true);
    assert.strictEqual(record.fileOwner.refs, 0);
    assert.strictEqual(record.fileOwner.locks.size, 0);
    assert.deepStrictEqual(vfs.writeFile(handle, Uint8Array.of(4), 1),
      { ok: false, bytesWritten: 0, error: 6 });
    assert.strictEqual(vfs.files.has(path), false, 'a retired handle cannot recreate the path');
    assert.strictEqual(vfs.changeNotifications.get(101).pending, !writing,
      'nested deletion matches the name filter only');
    assert(vfs.closeChangeNotification(101));

    const replacement = vfs.createFile(path, rw, 1);
    assert(replacement && replacement !== handle);
    assert.notStrictEqual(vfs.files.get(path), entry);
    assert.strictEqual(vfs.lockFile(replacement, 0, 0, 1, 0), 0, 'retired lock cannot leak');
    assert.deepStrictEqual(vfs.writeFile(replacement, Uint8Array.of(4), 1),
      { ok: true, bytesWritten: 1 });
    assert.deepStrictEqual([...vfs.files.get(path).data], [4]);
    passed++;
    console.log(`PASS ${writing ? 'writeFile' : `${api} disposition ${creation}`} normal listener close/delete`);
  } finally {
    for (const [h, r] of vfs.handles) if (!r.closed) vfs.closeHandle(h);
    for (const h of vfs.changeNotifications.keys()) vfs.closeChangeNotification(h);
    assert([...vfs.handles.values()].every(r => r.closed && r.fileOwner.refs === 0 &&
      r.fileOwner.locks.size === 0));
    assert.strictEqual(vfs.changeNotifications.size, 0);
  }
}

for (const api of ['createFile', 'createFileResult']) {
  for (const creation of [1, 2, 4, 5]) exercise(api, creation, false);
}
exercise(null, null, true);
console.log(`VFS normal-return notification close/delete: ${passed}/9 passed`);
