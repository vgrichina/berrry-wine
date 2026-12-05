'use strict';

// Registered-app saves, not the keep-everything overlay. Control the first
// asynchronous failure, then reload from disk rather than the optimistic cache.
const assert = require('node:assert/strict');
const { VirtualFS } = require('../lib/filesystem');
const { attach, createIndexedDbStorage } = require('../lib/vfs-persistence');
const turn = () => new Promise(resolve => setImmediate(resolve));

async function exercise(mutation, replacement = false) {
  const disk = new Map(), errors = [], calls = [];
  let rejectFirst;
  const adapter = {
    async getAll() { return [...disk]; },
    put(key, value) {
      calls.push(['put', key]);
      if (calls.length === 1) return new Promise((resolve, reject) => { rejectFirst = reject; });
      disk.set(key, value);
      return Promise.resolve();
    },
    async delete(key) { calls.push(['delete', key]); disk.delete(key); },
  };
  const storage = await createIndexedDbStorage({ adapter, onError: message => errors.push(message) });
  const options = { appId: 'handle_durability', patterns: ['c:\\*.sav'], storage };
  const vfs = new VirtualFS(), owner = attach(vfs, options);
  const source = 'c:\\old.sav', destination = 'c:\\new.sav';
  const h = vfs.createFile(source, 0xc0000000, 2);
  assert(h);
  assert(vfs.writeFile(h, Uint8Array.of(1, 2, 3), 3).ok);
  assert.equal(owner.flush(), 1);
  await turn();
  assert.equal(typeof rejectFirst, 'function');
  assert(vfs.moveFile(source, destination));
  assert.equal(owner.flush(), 2, 'queue rename snapshot behind the failed operation');
  if (replacement) {
    const other = vfs.createFile(source, 0x40000000, 2);
    assert(vfs.writeFile(other, Uint8Array.of(9), 1).ok);
    vfs.closeHandle(other);
    owner.flush();
  }
  if (mutation === 'write') {
    vfs.setFilePointer(h, 0, 0);
    assert(vfs.writeFile(h, Uint8Array.of(4, 5, 6), 3).ok);
  } else if (mutation === 'truncate') {
    vfs.setFilePointer(h, 1, 0);
    assert(vfs.setEndOfFile(h));
  } else {
    assert.equal(vfs.setFileTimes(h, null, null, { lo: 987, hi: 654 }), 0);
  }
  owner.flush();
  rejectFirst(new Error('controlled first write failure'));
  await storage.settled();
  assert.equal(errors.length, 1);
  assert.equal(owner.pendingCount, 0);
  const reload = new VirtualFS();
  const reopened = attach(reload, { ...options, storage: await createIndexedDbStorage({ adapter }) });
  assert.equal(reopened.restored, replacement ? 2 : 1);
  assert.deepEqual([...reload.files.get(destination).data], mutation === 'write' ? [4, 5, 6] :
    mutation === 'truncate' ? [1] : [1, 2, 3], 'reload must retain the newer live-handle save');
  if (mutation === 'times') assert.deepEqual(reload.files.get(destination).lastWriteTime, { lo: 987, hi: 654 });
  if (replacement) assert.deepEqual([...reload.files.get(source).data], [9], 'old path occupant is independent');
  else assert.equal(reload.files.has(source), false);

  // A deleted entry still held by a handle has no durable pathname.
  assert(vfs.deleteFile(destination));
  owner.flush();
  await storage.settled();
  const count = calls.length;
  vfs.setFilePointer(h, 0, 0);
  assert(vfs.writeFile(h, Uint8Array.of(7), 1).ok);
  assert.equal(owner.flush(), 0, 'detached handle must not rewrite a path');
  await storage.settled();
  assert.equal(calls.length, count);
  vfs.closeHandle(h);
  owner.detach();
  reopened.detach();
}

(async () => {
  for (const mutation of ['write', 'truncate', 'times']) {
    for (const replacement of [false, true]) await exercise(mutation, replacement);
  }
  console.log('PASS registered saves: failed async write, queued rename, newer live-handle write/truncate/times, path replacement and deleted-handle controls');
})().catch(error => { console.error(error); process.exitCode = 1; });
